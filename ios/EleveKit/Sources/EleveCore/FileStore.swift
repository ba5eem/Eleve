import Foundation

/// A saved file that's there but can't be read, or doesn't hold what it should.
public struct DamagedFile: Error, Equatable, Sendable {
    public let url: URL
}

/// Saves engine data as JSON files in the app's own folder:
///
///     <root>/career.json             the career library
///     <root>/applications/<id>.json  one file per application
///     <root>/import-state            "started" or "complete": importing from the Expo app
///     <root>/pending-change.json     a change to an application and the library, until both are written
///     <root>/unreadable/             files that couldn't be read, set aside when starting over
///
/// Each write replaces its file atomically, so a crash never leaves half a
/// file. Changes that touch two files (an application and the library) are
/// written to a journal first and replayed on the next launch if the app
/// stopped between the two writes.
public actor FileStore {
    public let root: URL
    private var applicationsDir: URL { root.appending(path: "applications", directoryHint: .isDirectory) }
    private var careerFile: URL { root.appending(path: "career.json") }
    private var importStateFile: URL { root.appending(path: "import-state") }
    var journalFile: URL { root.appending(path: "pending-change.json") }
    private var unreadableDir: URL { root.appending(path: "unreadable", directoryHint: .isDirectory) }

    /// How far importing from the Expo app got.
    public enum ImportState: String, Sendable {
        case started, complete
    }

    private struct Journal: Codable {
        var applicationID: String
        var application: String
        var career: String?
    }

    public init(root: URL) {
        self.root = root
    }

    /// True once anything has been saved here.
    public func hasData() -> Bool {
        let fm = FileManager.default
        if fm.fileExists(atPath: careerFile.path) { return true }
        let apps = (try? fm.contentsOfDirectory(atPath: applicationsDir.path)) ?? []
        return apps.contains { $0.hasSuffix(".json") }
    }

    /// The saved library's JSON, or nil when none has been saved. Throws
    /// `DamagedFile` when there is one that can't be read: that's never the same
    /// as an empty library, which the next change would save over it.
    public func readCareer() throws -> String? {
        try readObject(careerFile)
    }

    /// The library's file, to report it as damaged.
    public var careerURL: URL { careerFile }

    /// A file's text, which must be a JSON object's. Nil when there's no file.
    private func readObject(_ url: URL) throws -> String? {
        let data: Data
        do {
            data = try Data(contentsOf: url)
        } catch CocoaError.fileReadNoSuchFile {
            return nil
        } catch {
            throw DamagedFile(url: url)
        }
        guard let text = String(data: data, encoding: .utf8), text.trimmingCharacters(in: .whitespacesAndNewlines).hasPrefix("{") else { throw DamagedFile(url: url) }
        return text
    }

    public func writeCareer(_ text: String) throws {
        try ensureDirectories()
        try Data(text.utf8).write(to: careerFile, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
    }

    /// Every saved application's JSON, in no particular order, and how many files couldn't be read.
    public func readApplications() -> (texts: [String], unreadable: Int) {
        let files = ((try? FileManager.default.contentsOfDirectory(at: applicationsDir, includingPropertiesForKeys: nil)) ?? []).filter { $0.pathExtension == "json" }
        let texts = files.compactMap { (try? readObject($0)) ?? nil }
        return (texts, files.count - texts.count)
    }

    /// Move a damaged file out of the way, so the app can start without it and nothing is lost.
    public func setAside(_ url: URL) throws {
        guard FileManager.default.fileExists(atPath: url.path) else { return }
        try FileManager.default.createDirectory(at: unreadableDir, withIntermediateDirectories: true)
        try FileManager.default.moveItem(at: url, to: unreadableDir.appending(path: "\(UUID().uuidString)-\(url.lastPathComponent)"))
    }

    /// Delete every application, readable or not, and the files that were set aside.
    public func eraseApplications() throws {
        for url in [applicationsDir, unreadableDir] where FileManager.default.fileExists(atPath: url.path) {
            try FileManager.default.removeItem(at: url)
        }
    }

    public func writeApplication(id: String, _ text: String) throws {
        try ensureDirectories()
        try Data(text.utf8).write(to: fileURL(id), options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
    }

    public func importState() -> ImportState? {
        guard let text = try? String(contentsOf: importStateFile, encoding: .utf8) else { return nil }
        return ImportState(rawValue: text.trimmingCharacters(in: .whitespacesAndNewlines))
    }

    public func setImportState(_ state: ImportState) throws {
        try ensureDirectories()
        try Data(state.rawValue.utf8).write(to: importStateFile, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
    }

    /// Write an application and the library as one change: journal first,
    /// then both files, then remove the journal.
    public func writeTogether(applicationID: String, application: String, career: String?) throws {
        try beginChange(applicationID: applicationID, application: application, career: career)
        try writeApplication(id: applicationID, application)
        if let career { try writeCareer(career) }
        try FileManager.default.removeItem(at: journalFile)
    }

    /// Record a two-file change before making it (separate so tests can stop here).
    func beginChange(applicationID: String, application: String, career: String?) throws {
        try ensureDirectories()
        let data = try JSONEncoder().encode(Journal(applicationID: applicationID, application: application, career: career))
        try data.write(to: journalFile, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
    }

    /// Finish a two-file change the app stopped in the middle of. Returns true if there was one.
    @discardableResult
    public func finishInterruptedChange() throws -> Bool {
        let data: Data
        do {
            data = try Data(contentsOf: journalFile)
        } catch CocoaError.fileReadNoSuchFile {
            return false
        }
        guard let journal = try? JSONDecoder().decode(Journal.self, from: data) else { throw DamagedFile(url: journalFile) }
        try writeApplication(id: journal.applicationID, journal.application)
        if let career = journal.career { try writeCareer(career) }
        try FileManager.default.removeItem(at: journalFile)
        return true
    }

    /// Earlier versions kept copies here that nothing could open.
    public func deleteSnapshots() throws {
        let url = root.appending(path: "snapshots.json")
        if FileManager.default.fileExists(atPath: url.path) { try FileManager.default.removeItem(at: url) }
    }

    public func deleteApplication(id: String) throws {
        let url = fileURL(id)
        if FileManager.default.fileExists(atPath: url.path) { try FileManager.default.removeItem(at: url) }
    }

    private func ensureDirectories() throws {
        try FileManager.default.createDirectory(at: applicationsDir, withIntermediateDirectories: true)
    }

    /// Ids come from the engine (and from older data), so only safe characters go in a file name.
    private func fileURL(_ id: String) -> URL {
        let allowed = CharacterSet.alphanumerics.union(CharacterSet(charactersIn: "-_"))
        let safe = id.unicodeScalars.allSatisfy { allowed.contains($0) } && !id.isEmpty && id.count <= 100
        let name = safe ? id : "id-" + id.utf8.map { String(format: "%02x", $0) }.joined().prefix(120)
        return applicationsDir.appending(path: "\(name).json")
    }
}

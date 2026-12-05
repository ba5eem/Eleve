import Foundation

/// Saves engine data as JSON files in the app's own folder:
///
///     <root>/career.json             the career library
///     <root>/applications/<id>.json  one file per application
///
/// Each write replaces its file atomically, so a crash never leaves half a file.
public actor FileStore {
    public let root: URL
    private var applicationsDir: URL { root.appending(path: "applications", directoryHint: .isDirectory) }
    private var careerFile: URL { root.appending(path: "career.json") }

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

    public func readCareer() -> String? {
        try? String(contentsOf: careerFile, encoding: .utf8)
    }

    public func writeCareer(_ text: String) throws {
        try ensureDirectories()
        try Data(text.utf8).write(to: careerFile, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
    }

    /// Every saved application's JSON, in no particular order.
    public func readApplications() -> [String] {
        let files = (try? FileManager.default.contentsOfDirectory(at: applicationsDir, includingPropertiesForKeys: nil)) ?? []
        return files.filter { $0.pathExtension == "json" }.compactMap { try? String(contentsOf: $0, encoding: .utf8) }
    }

    public func writeApplication(id: String, _ text: String) throws {
        try ensureDirectories()
        try Data(text.utf8).write(to: fileURL(id), options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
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

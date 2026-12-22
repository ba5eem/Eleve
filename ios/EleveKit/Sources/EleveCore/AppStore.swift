import Foundation
import Observation
import EleveEngine

/// Everything the app keeps: the career library and the applications, saved on
/// this iPhone and changed only through engine functions, so the iPhone and
/// the web app always agree on what a change means.
///
/// Changes run one at a time in the order they were asked for, so two quick
/// taps can't overwrite each other.
@MainActor
@Observable
public final class AppStore {
    public enum Phase: Equatable, Sendable {
        case loading
        case ready
        case failed(String)
    }

    public private(set) var phase: Phase = .loading
    public private(set) var library: RawJSON = .null
    public private(set) var librarySummary: LibrarySummary = .empty
    /// Most recently changed first.
    public private(set) var applications: [AppRecord] = []
    /// Goes up with every saved change, so screens that derive views from
    /// the data recompute.
    public private(set) var revision = 0
    /// The file that stopped the app from starting, when `phase` is `.failed` because of one.
    public private(set) var damaged: URL?
    /// Saved applications that couldn't be read. Their files are left as they are.
    public private(set) var unreadableApplications = 0
    /// Set after data was brought over from the Expo app.
    public private(set) var importNote: String?

    public let engine: EngineService
    private let files: FileStore
    private let legacy: LegacyStorage?
    @ObservationIgnored private var queue: Task<Void, Never>?

    public init(directory: URL, legacy: LegacyStorage?, engine: EngineService = EngineService()) {
        self.files = FileStore(root: directory)
        self.legacy = legacy
        self.engine = engine
    }

    /// The store the app uses: `Application Support/Eleve`, importing from the Expo app if it was installed.
    public static func live() -> AppStore {
        AppStore(directory: liveDirectory, legacy: .expo())
    }

    public nonisolated static var liveDirectory: URL {
        FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0].appending(path: "Eleve", directoryHint: .isDirectory)
    }

    // MARK: Loading

    public func load() async {
        await serialized { [self] in await read() }
    }

    /// After a load that failed on a damaged file: set the file aside and start
    /// without it. Whatever else could be read stays.
    public func startWithoutDamagedFile() async {
        await serialized { [self] in
            guard case .failed = phase, let damaged else { return }
            do {
                try await files.setAside(damaged)
            } catch {
                phase = .failed("Elevé couldn't move the damaged file. Try again.")
                return
            }
            await read()
        }
    }

    private func read() async {
        do {
            damaged = nil
            await engine.warmUp()
            try await files.finishInterruptedChange()
            try await importLegacyIfNeeded()
            let careerText = try await files.readCareer()
            // The engine reads an empty library first, so an error after that is the file's.
            var lib = try await engine.call("normalizeLibrary", [.raw(.null)])
            if let careerText {
                do {
                    lib = try await engine.call("normalizeLibrary", [.raw(RawJSON(careerText))])
                } catch {
                    throw DamagedFile(url: await files.careerURL)
                }
            }
            var apps: [AppRecord] = []
            let saved = await files.readApplications()
            var unreadable = saved.unreadable
            for text in saved.texts {
                guard let record = try? await migratedRecord(RawJSON(text)) else {
                    unreadable += 1
                    continue
                }
                apps.append(record)
            }
            try? await files.deleteSnapshots()
            unreadableApplications = unreadable
            setLibrary(lib)
            applications = apps.sorted { $0.summary.updatedAt > $1.summary.updatedAt }
            phase = .ready
        } catch let file as DamagedFile {
            damaged = file.url
            phase = .failed("The file with your \(file.url == (await files.careerURL) ? "library" : "last change") is damaged or can't be read. It's still on this device: share it to keep a copy, or start without it. Your other data stays.")
        } catch {
            phase = .failed(String(describing: error))
        }
    }

    // MARK: Reading

    public func application(_ id: String) -> AppRecord? {
        applications.first { $0.id == id }
    }

    // MARK: Changing

    /// Save the career library as given: an edit from the new Library screen, or Undo.
    public func putLibrary(_ raw: RawJSON) async throws {
        try await serializedThrowing { [self] in
            guard raw != library else { return }
            try await saveLibrary(raw)
        }
    }

    /// Save what a restored backup gives (src/app-state/library.ts `restoreFile`):
    /// the merged library and the applications that are new or newer.
    public func applyRestore(library lib: RawJSON, changed: [RawJSON]) async throws {
        try await serializedThrowing { [self] in
            if lib != library { try await saveLibrary(lib) }
            for app in changed { try await saveApplication(app) }
            applications.sort { $0.summary.updatedAt > $1.summary.updatedAt }
        }
    }

    /// Undo `applyRestore`: the library from before, and the applications as
    /// they were (`undoRestoredApps`). One changed since the restore stays.
    public func undoRestore(library lib: RawJSON, before: RawJSON, restored: RawJSON) async throws {
        try await serializedThrowing { [self] in
            let kept = try await elements(of: try await engine.call("undoRestoredApps", [.raw(applicationList), .raw(before), .raw(restored)]))
                .map { try AppRecord(raw: $0) }
            let ids = Set(kept.map(\.id))
            for app in applications where !ids.contains(app.id) {
                try await files.deleteApplication(id: app.id)
                applications.removeAll { $0.id == app.id }
            }
            for app in kept where application(app.id)?.raw != app.raw { try await saveApplication(app.raw) }
            applications.sort { $0.summary.updatedAt > $1.summary.updatedAt }
            if lib != library { try await saveLibrary(lib) }
            revision += 1
        }
    }

    /// Every application as a JSON list, for the engine.
    public var applicationList: RawJSON {
        RawJSON("[" + applications.map(\.raw.text).joined(separator: ",") + "]")
    }

    /// Set one field of a saved application as it is now, leaving every other
    /// change alone (a scan's score, kept while the document was being edited).
    public func setInApplication(_ id: String, path: [String], value: Int) async throws {
        try await serializedThrowing { [self] in
            guard let app = application(id) else { return }
            try await saveApplication(try await engine.call("__setIn", [.raw(app.raw), .value(path), .value(value)]))
            applications.sort { $0.summary.updatedAt > $1.summary.updatedAt }
        }
    }

    /// Save an application as given: an edit from the new screens, or one put back by Undo.
    public func putApplication(_ raw: RawJSON) async throws {
        try await serializedThrowing { [self] in
            try await saveApplication(raw)
            applications.sort { $0.summary.updatedAt > $1.summary.updatedAt }
        }
    }

    /// Start an opportunity from a posting, as the web does: one already saved
    /// with the same link or text is opened instead. Returns its id.
    public func startOpportunity(posting: String, url: String = "", title: String = "", company: String = "") async throws -> String {
        let same = try await engine.call("sameOpportunity", [.raw(applicationList), .value(posting), .value(url)])
        if !same.isNull, let id = try? same.decode(ApplicationSummary.self).id { return id }
        return try await serializedThrowing { [self] in
            var raw = try await engine.call("createApplication", [.value(posting)])
            for (key, value) in [("url", url), ("title", title), ("company", company)] where !value.isEmpty {
                raw = try await engine.call("__setIn", [.raw(raw), .value(["job", key]), .value(value)])
            }
            try await saveApplication(raw)
            return try AppRecord(raw: raw).id
        }
    }

    public func deleteApplication(_ id: String) async throws {
        try await serializedThrowing { [self] in
            try await files.deleteApplication(id: id)
            applications.removeAll { $0.id == id }
            revision += 1
        }
    }

    /// Erase the career library and every application, as on a new install.
    /// An empty library is saved (rather than nothing), so data from the Expo
    /// app is not brought back on the next launch.
    public func startFresh() async throws {
        try await serializedThrowing { [self] in
            try await files.eraseApplications()
            applications = []
            unreadableApplications = 0
            importNote = nil
            try await files.deleteSnapshots()
            try await saveLibrary(try await engine.call("emptyLibrary"))
        }
    }

    // MARK: Private

    private func saveApplication(_ raw: RawJSON) async throws {
        let record = try AppRecord(raw: raw)
        try await files.writeApplication(id: record.id, raw.text)
        applications.removeAll { $0.id == record.id }
        applications.insert(record, at: 0)
        revision += 1
    }

    private func saveLibrary(_ raw: RawJSON) async throws {
        try await files.writeCareer(raw.text)
        setLibrary(raw)
        revision += 1
    }

    private func setLibrary(_ raw: RawJSON) {
        library = raw
        librarySummary = (try? raw.decode(LibrarySummary.self)) ?? .empty
    }

    /// Import from the Expo app once, and finish an import that was
    /// interrupted. A "started" mark is written before the first file and
    /// "complete" after the last, so an import cut short (after the library,
    /// between applications) runs again on the next launch. Re-running only
    /// rewrites the same files, so nothing is duplicated. Installs that
    /// imported before the mark existed have data and no mark: they count as
    /// complete.
    private func importLegacyIfNeeded() async throws {
        let state = await files.importState()
        if state == .complete { return }
        let hasData = await files.hasData()
        guard let legacy, legacy.exists, state == .started || !hasData else {
            if hasData { try await files.setImportState(.complete) }
            return
        }
        try await files.setImportState(.started)
        try await importLegacy(legacy)
        try await files.setImportState(.complete)
    }

    /// Bring over what the Expo app saved: the current stores if present,
    /// otherwise the first version's resumes and snippets.
    private func importLegacy(_ legacy: LegacyStorage) async throws {
        var lib = RawJSON.null
        var apps: [RawJSON] = []
        if let career = legacy.value(forKey: "eleve:career:v2") {
            lib = try await engine.call("__persistedState", [.value(career), "library"])
        }
        if let saved = legacy.value(forKey: "eleve:applications:v2") {
            let list = try await engine.call("__persistedState", [.value(saved), "apps"])
            apps = try await elements(of: list)
        }
        if lib.isNull && apps.isEmpty {
            let resumesRaw = legacy.value(forKey: "eleve:v1")
            let snippetsRaw = legacy.value(forKey: "eleve:library:v1")
            guard resumesRaw != nil || snippetsRaw != nil else { return }
            let resumes = try await engine.call("readPersisted", [.value(resumesRaw), "resumes"])
            let snippets = try await engine.call("readPersisted", [.value(snippetsRaw), "snippets"])
            let result = try await engine.call("migrateLegacy", [.raw(RawJSON(#"{"resumes":\#(resumes.text),"snippets":\#(snippets.text)}"#))])
            lib = try await engine.call("__pick", [.raw(result), "library"])
            apps = try await elements(of: try await engine.call("__pick", [.raw(result), "applications"]))
        }
        if !lib.isNull {
            let normalized = try await engine.call("normalizeLibrary", [.raw(lib)])
            try await files.writeCareer(normalized.text)
        }
        var moved = 0
        for app in apps {
            guard let record = try? AppRecord(raw: app) else { continue }
            try await files.writeApplication(id: record.id, app.text)
            moved += 1
        }
        if !lib.isNull || moved > 0 {
            importNote = "We brought over your career library" + (moved > 0 ? " and \(moved) application\(moved == 1 ? "" : "s")" : "") + " from the previous version of Elevé."
        }
    }

    /// An application file brought up to date: statuses from before version 3
    /// are converted by the engine and the file is saved again.
    private func migratedRecord(_ raw: RawJSON) async throws -> AppRecord {
        guard try await engine.call("needsMigration", [.raw(raw)], as: Bool.self) else { return try AppRecord(raw: raw) }
        let record = try AppRecord(raw: try await engine.call("migrateApplication", [.raw(raw)]))
        try? await files.writeApplication(id: record.id, record.raw.text)
        return record
    }

    /// The elements of a JSON list, each as its own JSON.
    public func elements(of list: RawJSON) async throws -> [RawJSON] {
        let count = try await engine.call("__length", [.raw(list)], as: Int.self)
        var out: [RawJSON] = []
        for i in 0..<count { out.append(try await engine.call("__pick", [.raw(list), .value(i)])) }
        return out
    }

    private func serialized(_ work: @escaping @MainActor () async -> Void) async {
        let previous = queue
        let task = Task { @MainActor in
            await previous?.value
            await work()
        }
        queue = task
        await task.value
    }

    private func serializedThrowing<T: Sendable>(_ work: @escaping @MainActor () async throws -> T) async throws -> T {
        let previous = queue
        let task = Task { @MainActor () async throws -> T in
            await previous?.value
            guard phase == .ready else { throw StoreError.recoveryRequired }
            return try await work()
        }
        queue = Task { _ = try? await task.value }
        return try await task.value
    }
}

public enum StoreError: Error, CustomStringConvertible {
    case recoveryRequired

    public var description: String {
        switch self {
        case .recoveryRequired: "Retry loading saved data before making another change."
        }
    }
}

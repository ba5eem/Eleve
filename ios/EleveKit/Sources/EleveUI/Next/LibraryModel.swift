import SwiftUI
import EleveCore
import EleveEngine

/*
 * The Library screen's state (LibraryScreen in src/app/app/Library.tsx).
 * What it lists, each menu and what a choice does come from
 * src/app-state/library.ts, run in engine.js.
 */

public enum LibStatus: String, Decodable, Sendable, CaseIterable {
    case ready, review, planned
    var label: String {
        switch self {
        case .ready: "Ready"
        case .review: "Needs review"
        case .planned: "Planned"
        }
    }
    var tag: EvTagKind {
        switch self {
        case .ready: .good
        case .review: .warn
        case .planned: .out
        }
    }
}

public struct LibLine: Decodable, Sendable, Hashable, Identifiable {
    public let id: String
    public let kind: String
    public let text: String
    public let status: LibStatus
    public let wordings: Int
    public let part: String?
    public let blanks: Bool
}

public struct LibGroup: Decodable, Sendable, Hashable, Identifiable {
    public let id: String
    public let title: String
    public let org: String
    public let dates: String
    public let lines: [LibLine]
}

/// What the Library lists (`libraryView`).
public struct LibView: Decodable, Sendable, Hashable {
    public struct Profile: Decodable, Sendable, Hashable { public let name: String; public let details: [String] }
    public struct Credential: Decodable, Sendable, Hashable, Identifiable { public let id: String; public let kind: String; public let text: String }
    public struct Skill: Decodable, Sendable, Hashable { public let name: String; public let status: LibStatus }
    public let empty: Bool
    public let profile: Profile
    public let roles: [LibGroup]
    public let projects: [LibGroup]
    public let unassigned: [LibLine]
    public let headlines: [LibLine]
    public let summaries: [LibLine]
    public let letter: [LibLine]
    public let credentials: [Credential]
    public let skills: [Skill]

    static let empty = LibView(empty: true, profile: Profile(name: "", details: []), roles: [], projects: [], unassigned: [], headlines: [], summaries: [], letter: [], credentials: [], skills: [])
}

public struct LibFilter: Decodable, Sendable, Hashable, Identifiable {
    public let id: String
    public let label: String
    public let n: Int
}

/// What a choice leads to (`Outcome`), without the library it may carry.
private struct LibOutcome: Decodable {
    let kind: String
    let message: String?
    let focus: String?
    let id: String?
    let `where`: String?
}

/// The import preview (`ImportPreview` in src/ui/ImportPanel.tsx).
public struct LibImportPreview: Decodable, Sendable, Hashable {
    public struct Count: Decodable, Sendable, Hashable { public let label: String; public let n: Int }
    public let ok: Bool
    public let format: String
    public let counts: [Count]
    public let statuses: [String: Int]
    public let notes: [String]
    public let problem: String?
}

private struct RestoreResult: Decodable { let ok: Bool; let message: String }

@MainActor @Observable
public final class LibraryModel {
    private let store: AppStore
    /// Shows a toast; `undo` offers Undo.
    var onToast: (String, Bool) -> Void = { _, _ in }

    public private(set) var view: LibView = .empty
    public private(set) var filters: [LibFilter] = []
    public var filter = "all"
    /// The item whose menu is open, and the menu.
    public private(set) var menu: String?
    public private(set) var menuSections: [EvMenuSection] = []
    public private(set) var menuQuote = ""
    public var editing: String?
    /// Where a new line is being typed: "role:<id>", "project:<id>", "summary", "headline" or "letter".
    public var adding: String?
    /// The open form: its spec and what it saves (the engine's `Form`, as JSON).
    public private(set) var form: (spec: EvFormSpec, raw: RawJSON)?
    public private(set) var importPreview: LibImportPreview?
    private var importRead: RawJSON?
    /// The import is a resume (PDF or Word), not a career library file.
    public private(set) var importingResume = false
    /// A library to go back to and, after a restore, the opportunities from before it and the ones it brought.
    private struct Past {
        let library: RawJSON
        var apps: (before: RawJSON, restored: RawJSON)?
    }
    private var history: [Past] = []

    init(store: AppStore) { self.store = store }

    public var canUndo: Bool { !history.isEmpty }

    /// Read the library again after it changed.
    public func refresh() async {
        guard let raw = try? await store.engine.call("libraryView", [.raw(store.library)]),
              let v = try? raw.decode(LibView.self) else { return }
        view = v
        filters = (try? await store.engine.call("libraryFilters", [.raw(raw)], as: [LibFilter].self)) ?? []
    }

    public func shows(_ status: LibStatus) -> Bool { filter == "all" || filter == status.rawValue }

    public func emptyNote() -> String {
        filter == "all" ? "Nothing here yet." : "Nothing marked \((LibStatus(rawValue: filter)?.label ?? "").lowercased())."
    }

    // MARK: Menus

    public func openMenu(_ id: String) async {
        guard let raw = try? await store.engine.call("libraryView", [.raw(store.library)]) else { return }
        menuSections = (try? await store.engine.call("libraryMenu", [.raw(raw), .value(id)], as: [EvMenuSection].self)) ?? []
        menuQuote = (try? await store.engine.call("menuLabel", [.raw(raw), .value(id)], as: String.self)) ?? ""
        menu = id
    }

    public func closeMenu() { menu = nil }

    public func act(_ action: String) async {
        guard let id = menu else { return }
        menu = nil
        await apply(try? await store.engine.call("libraryAction", [.raw(store.library), .value(id), .value(action)]))
    }

    public func saveEdit(_ id: String, _ text: String) async {
        editing = nil
        await apply(try? await store.engine.call("editLibraryLine", [.raw(store.library), .value(id), .value(text)]))
    }

    public func saveNew(_ text: String) async {
        guard let where_ = adding else { return }
        adding = nil
        await apply(try? await store.engine.call("addLibraryLine", [.raw(store.library), .value(where_), .value(text)]))
    }

    /// Add skills typed with commas between them. Returns false when there was nothing to add.
    public func addSkills(_ text: String) async -> Bool {
        guard let out = try? await store.engine.call("addLibrarySkills", [.raw(store.library), .value(text)]),
              (try? out.decode(LibOutcome.self))?.kind != "none" else { return false }
        await apply(out)
        return true
    }

    /// Mark everything that needs review as ready, once it's been checked.
    public func markAllReady() async {
        await apply(try? await store.engine.call("markReviewed", [.raw(store.library)]))
    }

    // MARK: Forms

    /// Open a form: `{"kind":"profile"}`, `{"kind":"role"}`, `{"kind":"role","id":"…"}` and so on.
    public func openForm(_ kind: String, id: String? = nil) async {
        var raw = RawJSON("{\"kind\":\"\(kind)\"}")
        if let id, let withID = try? await store.engine.call("__merge", [.raw(raw), .value(["id": id])]) { raw = withID }
        await openForm(raw)
    }

    private func openForm(_ raw: RawJSON) async {
        guard let spec = try? await store.engine.call("libraryForm", [.raw(store.library), .raw(raw)], as: EvFormSpec.self) else { return }
        form = (spec, raw)
    }

    public func closeForm() { form = nil }

    public func submitForm(_ values: [String: String]) async {
        guard let raw = form?.raw else { return }
        form = nil
        await apply(try? await store.engine.call("saveLibraryForm", [.raw(store.library), .raw(raw), .value(values)]))
    }

    // MARK: Changing

    private func apply(_ out: RawJSON?) async {
        guard let out, let o = try? out.decode(LibOutcome.self) else { return onToast(Self.failed, false) }
        switch o.kind {
        case "commit":
            guard let next = try? await store.engine.call("__pick", [.raw(out), "library"]) else { return }
            await commit(next, o.message ?? "Saved.")
        case "note":
            onToast(o.message ?? "", false)
        case "edit":
            editing = o.id
        case "add":
            adding = o.`where`
        case "form":
            if let f = try? await store.engine.call("__pick", [.raw(out), "form"]) { await openForm(f) }
        default:
            break
        }
    }

    private static let failed = "Elevé couldn't save this change. Try again."

    private func commit(_ next: RawJSON, _ message: String) async {
        let current = store.library
        guard next != current else { return }
        do {
            try await store.putLibrary(next)
        } catch {
            onToast(Self.failed, false)
            return
        }
        history = Array((history + [Past(library: current)]).suffix(50))
        await refresh()
        onToast(message, true)
    }

    public func undo() async {
        guard let last = history.last else { return }
        do {
            if let apps = last.apps {
                try await store.undoRestore(library: last.library, before: apps.before, restored: apps.restored)
            } else {
                try await store.putLibrary(last.library)
            }
        } catch {
            return onToast("Elevé couldn't undo this. Try again.", true)
        }
        history.removeLast()
        await refresh()
        onToast("Change undone.", false)
    }

    // MARK: Import, backup, restore, erase

    public func readImport(_ text: String) async {
        importingResume = false
        guard let out = try? await store.engine.call("readLibraryFile", [.value(text)]) else { return onToast("That file couldn't be read.", false) }
        importRead = try? await store.engine.call("__pick", [.raw(out), "library"])
        importPreview = try? await store.engine.call("__pick", [.raw(out), "preview"]).decode(LibImportPreview.self)
    }

    /// Read a resume's text (from a PDF or Word file) for the same preview (`readResumeText`).
    public func readResume(_ text: String) async {
        importingResume = true
        guard let out = try? await store.engine.call("readResumeText", [.value(text)]) else { return resumeProblem("That file couldn't be read.") }
        importRead = try? await store.engine.call("__pick", [.raw(out), "library"])
        importPreview = try? await store.engine.call("__pick", [.raw(out), "preview"]).decode(LibImportPreview.self)
    }

    /// Show why a resume file couldn't be read, in the import sheet.
    public func resumeProblem(_ message: String) {
        importingResume = true
        importRead = nil
        importPreview = LibImportPreview(ok: false, format: "", counts: [], statuses: [:], notes: [], problem: message)
    }

    public func cancelImport() {
        importPreview = nil
        importRead = nil
    }

    public func confirmImport() async {
        guard let incoming = importRead, !incoming.isNull else { return cancelImport() }
        cancelImport()
        await apply(try? await store.engine.call("importLibrary", [.raw(store.library), .raw(incoming)]))
    }

    /// The backup file: its name and text.
    public func backup() async -> (name: String, text: String)? {
        guard let out = try? await store.engine.call("backupFile", [.raw(store.library), .raw(store.applicationList)]),
              let file = try? out.decode([String: String].self),
              let name = file["name"], let text = file["text"] else { return nil }
        return (name, text)
    }

    public func restore(_ text: String) async {
        let appsBefore = store.applicationList
        guard let out = try? await store.engine.call("restoreFile", [.raw(store.library), .raw(appsBefore), .value(text)]),
              let r = try? out.decode(RestoreResult.self) else { return onToast("Elevé couldn't restore this backup. Try again.", false) }
        guard r.ok else { return onToast(r.message, false) }
        do {
            let lib = try await store.engine.call("__pick", [.raw(out), "library"])
            let changed = try await store.engine.call("__pick", [.raw(out), "changed"])
            let apps = try await store.elements(of: changed)
            let before = store.library
            try await store.applyRestore(library: lib, changed: apps)
            let undo = lib != before || !apps.isEmpty
            if undo { history = Array((history + [Past(library: before, apps: (appsBefore, changed))]).suffix(50)) }
            await refresh()
            onToast(r.message, undo)
        } catch {
            onToast("Elevé couldn't restore this backup. Try again.", false)
        }
    }

    /// Runs after Erase everything, to remove what isn't in the store (the sign-in and API key). False when some of it is still there.
    var onErased: () -> Bool = { true }

    public func eraseEverything() async {
        do {
            try await store.startFresh()
        } catch {
            return onToast("Elevé couldn't erase everything, so some of your data may still be on this device. Try again.", false)
        }
        history = []
        SharedFiles.clear()
        let all = onErased()
        await refresh()
        onToast(all ? "Everything on this device is erased." : "Your library and opportunities are erased, but not your sign-in and API key. Try again.", false)
    }
}

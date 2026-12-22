import SwiftUI
import EleveCore
import EleveEngine

/*
 * The Resume and Cover letter screens' state (ResumeEditor and LetterEditor
 * in src/app/app/Packet.tsx, on src/ui/DocEditor.tsx). What a menu offers,
 * what each choice, edit, drop and replace does and says, what is saved, what
 * the scan card says and what a download writes all come from
 * src/app-state/documents.ts and src/ui/doc-menu.ts, run in engine.js.
 */

public enum DocKind: String, Sendable, Codable {
    case resume, letter
}

/// One line that can change: a resume bullet or a letter paragraph (`Bullet` in src/ui/doc.ts).
public struct EvDocLine: Codable, Sendable, Hashable, Identifiable {
    public let id: String
    public let text: String
}

/// A role, a project or the letter's body (`Group`).
public struct EvDocGroup: Codable, Sendable, Hashable, Identifiable {
    public let id: String
    public let kind: String
    public let title: String
    public let org: String
    public let dates: String
    public let location: String?
    public let bullets: [EvDocLine]
}

/// The document the editor works on (`Doc`).
public struct EvDocument: Codable, Sendable, Hashable {
    public let singles: [String: String]
    public let groups: [EvDocGroup]

    public func text(_ id: String) -> String {
        if let s = singles[id] { return s }
        for g in groups { if let b = g.bullets.first(where: { $0.id == id }) { return b.text } }
        return ""
    }

    /// Where a line is: its group's index and its index there.
    public func find(_ id: String) -> (group: Int, index: Int)? {
        for (g, group) in groups.enumerated() {
            if let i = group.bullets.firstIndex(where: { $0.id == id }) { return (g, i) }
        }
        return nil
    }
}

/// Another wording from the library (`Alternative`).
public struct EvDocAlternative: Codable, Sendable, Hashable, Identifiable {
    public let id: String
    public let text: String
    public let source: String
    public let matches: [String]
    public let fit: String
}

/// The page around the lines (`DocPage` in documents.ts).
public struct EvDocPage: Decodable, Sendable, Hashable {
    public struct Education: Decodable, Sendable, Hashable, Identifiable { public let id: String; public let text: String; public let year: String }
    public let kind: DocKind
    public let title: String
    public let noun: String
    public let what: String
    public let currentLabel: String
    public let name: String
    public let headline: String
    public let contact: [String]
    public let education: [Education]
    public let to: [String]
    public let greeting: String
    public let signoff: String
    public let signName: String
    public let noPosting: Bool
    public let alts: [String: [EvDocAlternative]]
}

/// What the scan card says (`ScanCardView`).
public struct EvScanCard: Decodable, Sendable, Hashable {
    public struct Open: Decodable, Sendable, Hashable, Identifiable { public let id: String; public let text: String; public let note: String }
    public struct Check: Decodable, Sendable, Hashable { public let label: String; public let status: String; public let statusLabel: String; public let detail: String }
    public struct Note: Decodable, Sendable, Hashable { public let text: String; public let stale: Bool }
    public let score: Int
    public let grade: String
    public let stale: Bool
    public let heading: String
    public let body: String
    public let open: [Open]
    public let checks: [Check]
    public let notes: [String: Note]
}

/// What a choice leads to (`DocOutcome`).
private struct DocOutcome: Decodable {
    let kind: String
    let doc: EvDocument?
    let message: String?
    let flash: String?
    let id: String?
}

/// What a download writes (`DocExport`), without the resume it carries.
private struct DocExportHead: Decodable {
    let ok: Bool
    let problem: String?
    let text: String?
    let fileBase: String?
}

/// The file formats a document is shared in.
public enum DocFormat: String, Sendable, CaseIterable {
    case pdf, docx, txt
    public var label: String {
        switch self {
        case .pdf: "PDF"
        case .docx: "Word"
        case .txt: "plain text"
        }
    }
}

/// Writes a document's file. The app supplies it, because PDF and Word are
/// made there (WebKit and docx.js): `resume` is the engine's Resume, `letter`
/// the letter's text (nil for the resume), `fileBase` the name without extension.
public struct DocFileMaker: Sendable {
    public let make: @Sendable @MainActor (_ format: DocFormat, _ resume: RawJSON, _ letter: String?, _ fileBase: String) async throws -> URL

    public init(_ make: @escaping @Sendable @MainActor (_ format: DocFormat, _ resume: RawJSON, _ letter: String?, _ fileBase: String) async throws -> URL) {
        self.make = make
    }
}

@MainActor @Observable
public final class DocumentModel {
    public enum Mode: Equatable {
        case idle
        case menu(String)
        case edit(String)
        case replace(String, pick: String?)

        public var id: String? {
            switch self {
            case .idle: nil
            case .menu(let id), .edit(let id), .replace(let id, _): id
            }
        }
    }

    /// The sheet a mode shows: an item's options, or Replace.
    public enum Sheet: Identifiable, Equatable {
        case menu(String)
        case replace(String)
        public var id: String {
            switch self {
            case .menu(let id): "menu:\(id)"
            case .replace(let id): "replace:\(id)"
            }
        }
    }

    public let kind: DocKind
    private let store: AppStore
    /// Shows a toast; `undo` offers Undo.
    var onToast: (String, Bool) -> Void = { _, _ in }
    /// Makes files to share; without it, Share isn't offered.
    var files: DocFileMaker?
    /// The owner's sign-in, for Review with Claude.
    var owner: OwnerModel?

    public private(set) var appID: String?
    /// Goes up whenever another document takes this one's place, so work that waited can tell.
    private var visit = 0
    private var generated: RawJSON?
    public private(set) var doc: EvDocument?
    public private(set) var page: EvDocPage?
    public var mode: Mode = .idle
    public private(set) var menuSections: [EvMenuSection] = []
    public private(set) var scanning = false
    private var scan: RawJSON?
    public private(set) var card: EvScanCard?
    /// The line that just changed, marked for a moment.
    public private(set) var flash: String?
    /// A file ready for the share sheet.
    public var sharing: URL?
    public private(set) var exporting = false
    private var history: [EvDocument] = []
    /// The library's other wordings for each line, with Claude's suggestion first while it still applies.
    public private(set) var alts: [String: [EvDocAlternative]] = [:]
    /// Claude's note under each line it marked, while the line is as Claude read it.
    public private(set) var claudeNotes: [String: String] = [:]
    public private(set) var reviewing = false
    /// The last review (`Reviewed` in review.ts): the document as Claude read it, and its notes.
    private var reviewed: RawJSON?

    init(kind: DocKind, store: AppStore) {
        self.kind = kind
        self.store = store
    }

    public var canUndo: Bool { !history.isEmpty }
    /// The owner is signed in with a key and a model.
    public var canReview: Bool { owner?.canReview == true }

    public var sheet: Sheet? {
        switch mode {
        case .menu(let id): .menu(id)
        case .replace(let id, _): .replace(id)
        default: nil
        }
    }

    /// The wording picked in Replace, previewed on the page.
    public var replacePick: String? {
        if case .replace(_, let pick) = mode { pick } else { nil }
    }

    /// Mark a line for a moment, after jumping to it.
    public func highlight(_ id: String) { mark(id) }
    public var title: String { kind == .resume ? "Resume" : "Cover letter" }

    private var app: AppRecord? { appID.flatMap { store.application($0) } }

    // MARK: Loading

    /// Show the document for an opportunity and the engine's pick for it. A
    /// document the user has changed is saved with the opportunity and is never
    /// replaced by a fresh pick; until then it follows the library, as on the web.
    func load(appID: String?, generated: RawJSON?) async {
        guard let appID, let generated, let app = store.application(appID) else {
            if appID != self.appID || generated == nil { reset(appID: appID, generated: generated) }
            return
        }
        let sameApp = appID == self.appID && doc != nil
        if sameApp, generated == self.generated { return }
        let changed = (try? await store.engine.call("__pick", [.raw(app.raw), .value(kind == .resume ? "draft" : "letter")]))?.isNull == false
        self.generated = generated
        if sameApp, changed {
            await refreshPage()
            return
        }
        reset(appID: appID, generated: generated)
        doc = try? await store.engine.call("startDoc", [.value(kind.rawValue), .raw(app.raw), .raw(generated)], as: EvDocument.self)
        await refreshPage()
    }

    private func reset(appID: String?, generated: RawJSON?) {
        visit += 1
        self.appID = appID
        self.generated = generated
        doc = nil
        page = nil
        mode = .idle
        history = []
        scan = nil
        card = nil
        scanning = false
        flash = nil
        reviewed = nil
        reviewing = false
        alts = [:]
        claudeNotes = [:]
    }

    /// The page around the lines, from the opportunity as saved now.
    private func refreshPage() async {
        guard let app, let generated else { return }
        page = try? await store.engine.call("docPage", [.value(kind.rawValue), .raw(app.raw), .raw(generated), .raw(store.library)], as: EvDocPage.self)
        await refreshReview()
        await refreshCard()
    }

    private func refreshReview() async {
        let library = page?.alts ?? [:]
        guard let reviewed, let doc else {
            alts = library
            claudeNotes = [:]
            return
        }
        alts = (try? await store.engine.call("reviewAlts", [.value(library), .raw(reviewed), .value(doc)], as: [String: [EvDocAlternative]].self)) ?? library
        claudeNotes = (try? await store.engine.call("reviewLineNotes", [.raw(reviewed), .value(doc)], as: [String: String].self)) ?? [:]
    }

    private func refreshCard() async {
        guard let scan, let doc, let page else { card = nil; return }
        card = try? await store.engine.call("scanCard", [.value(page.noun), .raw(scan), .value(doc)], as: EvScanCard.self)
    }

    // MARK: Menus and choices

    public func openMenu(_ id: String) async {
        guard let doc, page != nil else { return }
        menuSections = (try? await store.engine.call("docMenu", [.value(doc), .value(id), .value(alts)], as: [EvMenuSection].self)) ?? []
        mode = .menu(id)
    }

    public func closeMode() { mode = .idle }

    public func act(_ action: String) async {
        guard case .menu(let id) = mode else { return }
        let o = try? await outcome("itemAction", id, .value(action))
        // Replace takes over from the menu's sheet directly; anything else closes it.
        if o?.kind != "replace" { mode = .idle }
        await apply(o)
    }

    public func saveEdit(_ id: String, _ text: String) async {
        mode = .idle
        await apply(try? await outcome("editItem", id, .value(text)))
    }

    public func pick(_ alt: String) {
        guard case .replace(let id, _) = mode else { return }
        mode = .replace(id, pick: alt)
    }

    public func confirmReplace() async {
        guard case .replace(let id, let pick?) = mode, let alt = alts[id]?.first(where: { $0.id == pick }) else { return }
        mode = .idle
        await apply(try? await outcome("replaceItem", id, .value(alt.text), .value(alt.source)))
    }

    /// Drop a dragged line on another line: before it, or after it when `after`.
    public func drop(_ dragged: String, on target: String, after: Bool) async {
        guard let doc, dragged != target, let at = doc.find(target) else { return }
        let others = doc.groups[at.group].bullets.filter { $0.id != dragged }
        guard let i = others.firstIndex(where: { $0.id == target }) else { return }
        await drop(dragged, group: at.group, index: i + (after ? 1 : 0))
    }

    /// Drop a dragged line at the end of a group.
    public func drop(_ dragged: String, intoGroup group: Int) async {
        guard let doc, doc.groups.indices.contains(group) else { return }
        await drop(dragged, group: group, index: doc.groups[group].bullets.filter { $0.id != dragged }.count)
    }

    private func drop(_ dragged: String, group: Int, index: Int) async {
        guard let doc else { return }
        await apply(try? await store.engine.call("dropItem", [.value(kind.rawValue), .value(doc), .value(dragged), .value(group), .value(index)]).decode(DocOutcome.self))
    }

    private func outcome(_ fn: String, _ id: String, _ args: EngineArg...) async throws -> DocOutcome? {
        guard let doc else { return nil }
        return try await store.engine.call(fn, [.value(kind.rawValue), .value(doc), .value(id)] + args, as: DocOutcome.self)
    }

    private func apply(_ o: DocOutcome?) async {
        guard let o else { return onToast("Elevé couldn't save this change. Try again.", false) }
        switch o.kind {
        case "commit":
            guard let next = o.doc else { return }
            await commit(next, o.message ?? "Saved.", flash: o.flash)
        case "edit":
            if let id = o.id { mode = .edit(id) }
        case "replace":
            if let id = o.id { mode = .replace(id, pick: nil) }
        default:
            break
        }
    }

    // MARK: Changing

    private func commit(_ next: EvDocument, _ message: String, flash: String?) async {
        guard let current = doc else { return }
        guard await save(next) else { return }
        history = Array((history + [current]).suffix(50))
        if let flash { mark(flash) }
        onToast(message, true)
    }

    /// Show `next` and save it with the opportunity. False when it couldn't be saved.
    private func save(_ next: EvDocument) async -> Bool {
        guard let app, let generated else { return false }
        do {
            let saved = try await store.engine.call("saveDoc", [.value(kind.rawValue), .raw(app.raw), .raw(generated), .value(next)])
            try await store.putApplication(saved)
        } catch {
            onToast("Elevé couldn't save this change. Try again.", false)
            return false
        }
        withAnimation(.snappy(duration: 0.24)) { doc = next }
        await refreshPage()
        return true
    }

    public func undo() async {
        guard let last = history.last else { return }
        mode = .idle
        guard await save(last) else { return }
        history.removeLast()
        onToast("Change undone.", false)
    }

    private func mark(_ id: String) {
        flash = id
        Task {
            try? await Task.sleep(for: .milliseconds(900))
            if flash == id { flash = nil }
        }
    }

    // MARK: Scan

    private struct Score: Decodable { let score: Int }

    /// Run the ATS scan, keep its score with the opportunity, and return what to announce.
    /// Lines can change while it runs: it reads them as they are at the end of the wait,
    /// and saves only its score. It says nothing once another opportunity is open.
    @discardableResult
    public func runScan(reduceMotion: Bool) async -> String? {
        guard !scanning, let appID, doc != nil, page != nil else { return nil }
        let mine = visit
        mode = .idle
        scanning = true
        defer { if mine == visit { scanning = false } }
        try? await Task.sleep(for: .milliseconds(reduceMotion ? 300 : 1400))
        guard mine == visit, let doc, let app, let generated, let page else { return nil }
        do {
            let out = try await store.engine.call("scanDoc", [.value(kind.rawValue), .raw(app.raw), .raw(generated), .raw(store.library), .value(doc)])
            let result = try await store.engine.call("__pick", [.raw(out), "scan"])
            try? await store.setInApplication(appID, path: ["scans", kind.rawValue], value: try result.decode(Score.self).score)
            guard mine == visit else { return nil }
            scan = result
            await refreshCard()
            return try await store.engine.call("scanAnnouncement", [.value(page.noun), .raw(result)], as: String.self)
        } catch {
            guard mine == visit else { return nil }
            onToast("Couldn't scan this. Try again.", false)
            return nil
        }
    }

    // MARK: Review with Claude

    private struct AppPosting: Decodable {
        struct Job: Decodable { let posting: String }
        let job: Job
    }

    /// Have Claude review the document as it is now, and return what to announce.
    /// Its notes show under the lines, and its wordings come first under Replace.
    /// A reply that comes after another opportunity was opened is dropped.
    @discardableResult
    public func runReview() async -> String? {
        guard !reviewing, let owner, let doc, let page, let app, let posting = try? app.raw.decode(AppPosting.self).job.posting else { return nil }
        let mine = visit
        mode = .idle
        reviewing = true
        defer { if mine == visit { reviewing = false } }
        let said: String
        let reply = await owner.review(kind: kind, posting: posting, doc: doc)
        guard mine == visit else { return nil }
        switch reply {
        case .problem(let problem):
            said = problem
        case .notes(let notes):
            guard let snapshot = try? JSONEncoder().encode(doc) else { return nil }
            reviewed = RawJSON(#"{"snapshot":"# + String(decoding: snapshot, as: UTF8.self) + #","notes":"# + notes.text + "}")
            await refreshReview()
            said = (try? await store.engine.call("reviewedMessage", [.value(page.noun), .raw(notes)], as: String.self)) ?? "Claude's notes are on the page."
        }
        onToast(said, false)
        return said
    }

    // MARK: Share

    /// The share sheet has closed: the file has gone where it was sent, so remove it from here.
    public func shared() {
        sharing = nil
        SharedFiles.clear()
    }

    /// Make the file and open the share sheet, or say why not.
    public func share(_ format: DocFormat) async {
        guard !exporting, let files, let app, let generated else { return }
        let mine = visit
        exporting = true
        defer { exporting = false }
        do {
            let out = try await store.engine.call("exportDoc", [.value(kind.rawValue), .raw(app.raw), .raw(generated), .raw(store.library)])
            let head = try out.decode(DocExportHead.self)
            guard head.ok else { return onToast(head.problem ?? "Nothing was shared.", false) }
            let resume = try await store.engine.call("__pick", [.raw(out), "resume"])
            let url = try await files.make(format, resume, kind == .letter ? head.text : nil, head.fileBase ?? kind.rawValue)
            if mine == visit { sharing = url } else { try? FileManager.default.removeItem(at: url) }
        } catch {
            onToast("That file didn't work. Try again, or another format.", false)
        }
    }
}

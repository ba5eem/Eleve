import SwiftUI
import EleveCore
import EleveEngine

/*
 * The new screens' state, as on the web (src/app/app/EleveApp.tsx and
 * src/app-state/store.ts): which tab is showing, the opportunity being worked
 * on, and the engine's pick for it. What the screens show comes from the
 * shared code in src/app-state/opportunity.ts, run in engine.js.
 */

/// One row of the saved list (`SavedItem` in opportunity.ts).
public struct NextSavedItem: Decodable, Sendable, Hashable, Identifiable {
    public let id: String
    public let title: String
    public let company: String
    public let source: String
    public let createdAt: Double
    public let updatedAt: Double
    public let resume: Int?
    public let letter: Int?
}

/// Text in pieces, with the posting's skills marked.
public struct NextSegment: Decodable, Sendable, Hashable {
    public let text: String
    public let term: Bool
}

public enum NextCoverage: String, Decodable, Sendable {
    case covered, partly, gap

    public var label: String {
        switch self {
        case .covered: "In your library"
        case .partly: "Partly"
        case .gap: "Not in your library"
        }
    }
}

/// What the Opportunity screen shows (`OpportunityView` in opportunity.ts).
public struct NextOpportunity: Decodable, Sendable, Hashable {
    public struct Doing: Decodable, Sendable, Hashable { public let id: String; public let text: [NextSegment] }
    public struct Ask: Decodable, Sendable, Hashable { public let id: String; public let text: [NextSegment]; public let coverage: NextCoverage }
    public struct Ready: Decodable, Sendable, Hashable {
        public let asks, covered, partly, gap, lines: Int
        public let noRequirements: Bool
    }

    public let title: String
    public let company: String
    public let url: String
    public let posting: String
    public let doing: [Doing]
    public let required: [Ask]
    public let preferred: [Ask]
    public let ready: Ready?
}

/// The fields of a saved application that generation needs.
private struct AppJob: Decodable {
    struct Job: Decodable { let title: String; let company: String; let url: String; let posting: String }
    let id: String
    let job: Job
    let ignored: [String]?
}

private struct GenerateOptions: Encodable, Sendable {
    let id: String
    let title: String
    let company: String
    let url: String
    let ignored: [String]
}

@MainActor @Observable
public final class NextModel {
    public enum Toast: Equatable {
        case removed(label: String, raw: RawJSON)
        case note(String)
        /// A library change, with Undo when it can be undone.
        case changed(String, undo: Bool)
        /// A change to the resume or letter, with Undo when it can be undone.
        case document(String, undo: Bool, kind: DocKind)
    }

    public let store: AppStore
    public let library: LibraryModel
    public let resume: DocumentModel
    public let letter: DocumentModel
    /// The owner's sign-in, for Review with Claude.
    public let owner: OwnerModel
    public var screen: EvScreen = .jobs
    /// On the Jobs tab: the open opportunity instead of the list.
    public var showingOpportunity = false
    public private(set) var openID: String?
    public private(set) var saved: [NextSavedItem] = []
    public private(set) var libraryEmpty = true
    public private(set) var opportunity: NextOpportunity?
    /// The engine's pick for the open opportunity (`Generated`), for the resume and letter.
    public private(set) var generated: RawJSON?
    public private(set) var busy = false
    public private(set) var error: String?
    public var toast: Toast?
    /// What's typed or pasted in the posting box, until it's read.
    public var pasteText = ""

    private static let openKey = "eleve.next.open"
    private var generation = 0

    public init(store: AppStore) {
        self.store = store
        library = LibraryModel(store: store)
        resume = DocumentModel(kind: .resume, store: store)
        letter = DocumentModel(kind: .letter, store: store)
        owner = OwnerModel(store: store)
        openID = UserDefaults.standard.string(forKey: Self.openKey)
        library.onErased = { [weak self] in
            self?.pasteText = ""
            return self?.owner.forget() ?? false
        }
        library.onToast = { [weak self] text, undo in self?.toast = .changed(text, undo: undo) }
        for doc in [resume, letter] {
            let kind = doc.kind
            doc.owner = owner
            doc.onToast = { [weak self] text, undo in self?.toast = .document(text, undo: undo, kind: kind) }
        }
    }

    /// The open application, if it still exists.
    public var openApp: AppRecord? { openID.flatMap { store.application($0) } }

    /// Read the list and the library again, after anything changed.
    public func refresh() async {
        saved = (try? await store.engine.call("savedList", [.raw(store.applicationList)], as: [NextSavedItem].self)) ?? []
        libraryEmpty = (try? await store.engine.call("isLibraryEmpty", [.raw(store.library)], as: Bool.self)) ?? true
        if openID != nil, openApp == nil { setOpen(nil) }
        await syncDocuments()
    }

    /// Where the resume and letter get their files from (the app makes PDF and Word).
    public func setFiles(_ files: DocFileMaker?) {
        resume.files = files
        letter.files = files
    }

    public func document(_ kind: DocKind) -> DocumentModel { kind == .resume ? resume : letter }

    /// Show the open opportunity's resume and letter, as picked now.
    private func syncDocuments() async {
        await resume.load(appID: openID, generated: generated)
        await letter.load(appID: openID, generated: generated)
    }

    private func setOpen(_ id: String?) {
        openID = id
        if let id { UserDefaults.standard.set(id, forKey: Self.openKey) } else { UserDefaults.standard.removeObject(forKey: Self.openKey) }
        generated = nil
        opportunity = nil
        error = nil
    }

    /// Why a paste can't be read yet, or nil.
    public func pasteProblem(_ text: String) async -> String? {
        (try? await store.engine.call("pasteProblem", [.value(text)], as: String?.self)) ?? nil
    }

    /// Read a pasted posting (or open the saved one with the same text) and show it. If it can't be saved, the box keeps it.
    public func start(posting: String, url: String = "", title: String = "", company: String = "") async {
        do {
            let id = try await store.startOpportunity(posting: posting.trimmingCharacters(in: .whitespacesAndNewlines), url: url, title: title, company: company)
            pasteText = ""
            await refresh()
            await open(id)
        } catch {
            toast = .note("Elevé couldn't save this posting. Try again.")
        }
    }

    private struct SavedDetails: Decodable { let ok: Bool; let message: String?; let problem: String? }

    /// The form to correct the open opportunity's title, company and link (`detailsForm`).
    public func detailsForm() async -> EvFormSpec? {
        guard let app = openApp else { return nil }
        return try? await store.engine.call("detailsForm", [.raw(app.raw)], as: EvFormSpec.self)
    }

    /// Save that form and pick again with the new details, or return why it can't be saved.
    public func saveDetails(_ values: [String: String]) async -> String? {
        guard let app = openApp else { return nil }
        do {
            let out = try await store.engine.call("saveDetails", [.raw(app.raw), .value(values)])
            let r = try out.decode(SavedDetails.self)
            guard r.ok else { return r.problem ?? "Check these details." }
            try await store.putApplication(try await store.engine.call("__pick", [.raw(out), "app"]))
            await refresh()
            await pick()
            toast = .note(r.message ?? "Details saved.")
            return nil
        } catch {
            return "Elevé couldn't save these details. Try again."
        }
    }

    /// Open a saved opportunity.
    public func open(_ id: String) async {
        if id != openID { setOpen(id) }
        screen = .jobs
        showingOpportunity = true
        await pick()
    }

    /// Run the engine's pick for the open opportunity and the library as it is now.
    public func pick() async {
        guard let app = openApp, let fields = try? app.raw.decode(AppJob.self) else { return }
        generation += 1
        let mine = generation
        busy = true
        error = nil
        opportunity = try? await store.engine.call("opportunityView", [.raw(app.raw), .raw(.null)], as: NextOpportunity.self)
        do {
            let options = GenerateOptions(id: fields.id, title: fields.job.title, company: fields.job.company, url: fields.job.url, ignored: fields.ignored ?? [])
            let out = try await store.engine.call("generate", [.value(fields.job.posting), .raw(store.library), .value(options)])
            let view = try await store.engine.call("opportunityView", [.raw(app.raw), .raw(out)], as: NextOpportunity.self)
            guard mine == generation else { return }
            generated = out
            opportunity = view
            await syncDocuments()
        } catch {
            guard mine == generation else { return }
            self.error = "Elevé couldn't read this posting. Try pasting it again."
        }
        busy = false
    }

    /// Remove an opportunity, with Undo while the toast shows.
    public func remove(_ id: String) async {
        guard let app = store.application(id) else { return }
        do {
            try await store.deleteApplication(id)
        } catch {
            toast = .note("Elevé couldn't remove it. Try again.")
            return
        }
        if openID == id { setOpen(nil) }
        let label = saved.first { $0.id == id }?.title ?? app.summary.label
        await refresh()
        toast = .removed(label: label, raw: app.raw)
    }

    public func undoRemove() async {
        guard case .removed(_, let raw) = toast else { return }
        toast = nil
        do {
            try await store.putApplication(raw)
        } catch {
            toast = .note("Elevé couldn't put it back.")
        }
        await refresh()
    }
}

import SwiftUI
import EleveCore
import EleveEngine
import EleveUI

/// The five stages of a packet, each with its own colour (DESIGN.md).
enum PacketStage: String, CaseIterable, Identifiable {
    case posting, match, resume, letter, send

    var id: String { rawValue }
    var number: String { String(format: "%02d", (Self.allCases.firstIndex(of: self) ?? 0) + 1) }
    var label: String { rawValue.prefix(1).uppercased() + rawValue.dropFirst() }
    var color: Color {
        switch self {
        case .posting: Theme.stPosting
        case .match: Theme.stMatch
        case .resume: Theme.stResume
        case .letter: Theme.stLetter
        case .send: Theme.stSend
        }
    }
}

/// One packet on screen: generated from a posting, or a saved application's.
/// Edits are kept with an undo stack; a saved, unsent application keeps its
/// edits as they're made. Mirrors the web app's packet screen
/// (src/components/packet/Packet.tsx).
@MainActor
@Observable
final class PacketModel {
    enum Phase: Equatable {
        case building
        case ready
        case missing
        case failed(String)
    }

    let request: PacketRequest
    private(set) var phase: Phase = .building
    private(set) var view: PacketView?
    /// The resume as the engine built it, for files.
    private(set) var resume: RawJSON = .null
    private(set) var undo: [(edits: RawJSON, label: String)] = []
    /// Goes up with every edit, so the fit's change animates each time.
    private(set) var changeCount = 0
    var stage: PacketStage = .resume
    /// After sending: ask whether to save the application.
    var offer: SendVia?
    var busy: SendVia?
    var toast: String?

    private var generated: RawJSON = .null
    private var edits: RawJSON = .null
    private(set) var posting = ""
    private(set) var url = ""

    init(request: PacketRequest) {
        self.request = request
        #if DEBUG
        if let stage = DemoLaunch.stage { self.stage = stage }
        #endif
    }

    var applicationID: String? { request.applicationID }
    var isFrozen: Bool { view?.frozen != nil }

    func load(_ store: AppStore) async {
        if let id = request.applicationID {
            guard let app = store.application(id) else { phase = .missing; return }
            posting = app.summary.job.posting ?? ""
            url = (try? await store.engine.call("__pick", [.raw(app.raw), "job"]).decode([String: String].self)["url"]) ?? ""
        } else {
            posting = request.posting
            url = request.url
        }
        do {
            let started = Date()
            if store.application(request.applicationID ?? "")?.summary.sent == nil {
                generated = try await store.generatePacket(posting: posting, url: url, applicationID: request.applicationID)
                edits = try await store.packetEdits(generated, applicationID: request.applicationID)
            }
            try await refresh(store)
            // Let the stages show building for a beat even when the engine is instant.
            let elapsed = Date().timeIntervalSince(started)
            if request.applicationID == nil, elapsed < 0.6 { try? await Task.sleep(for: .seconds(0.6 - elapsed)) }
            phase = .ready
        } catch {
            phase = .failed(String(describing: error))
        }
    }

    private func refresh(_ store: AppStore, before: RawJSON? = nil, label: String? = nil) async throws {
        let (next, resume) = try await store.packetView(generated: generated, edits: edits, posting: posting, applicationID: request.applicationID, before: before, label: label)
        view = next
        self.resume = resume
        if label != nil { changeCount += 1 }
    }

    // MARK: Editing

    /// Apply an edit (an edit.ts function by name) and say how the fit moved.
    func edit(_ store: AppStore, _ name: String, _ args: [EngineArg], label: String) {
        Task {
            do {
                let next = try await store.editPacket(edits, name, args)
                try await commit(store, next, label: label)
            } catch {
                toast = "That didn't work: \(error)"
            }
        }
    }

    private func commit(_ store: AppStore, _ next: RawJSON, label: String) async throws {
        let before = edits
        undo.append((before, label))
        if undo.count > 50 { undo.removeFirst(undo.count - 50) }
        edits = next
        try await refresh(store, before: before, label: label)
        try await keep(store)
    }

    func undoLast(_ store: AppStore) {
        guard let last = undo.popLast() else { return }
        Task {
            let current = edits
            edits = last.edits
            do {
                try await refresh(store, before: current, label: "Undid: \(last.label)")
                try await keep(store)
            } catch {
                toast = "Couldn't undo: \(error)"
            }
        }
    }

    /// Back to what the library gives for this posting, as one undoable edit.
    func startOver(_ store: AppStore) {
        Task {
            do {
                let fresh = try await store.packetEdits(generated, applicationID: nil)
                try await commit(store, fresh, label: "Started over from your library")
            } catch {
                toast = "Couldn't start over: \(error)"
            }
        }
    }

    /// A saved application that hasn't been sent keeps its edits.
    private func keep(_ store: AppStore) async throws {
        guard let id = request.applicationID, !isFrozen else { return }
        try await store.keepPacketEdits(id, edits)
    }

    func keepInLibrary(_ store: AppStore, _ kind: KeepKind, text: String, sourceID: String?) {
        Task {
            do {
                toast = try await store.keepInLibrary(kind, text: text, sourceID: sourceID, applicationID: request.applicationID, title: view?.job.title ?? "")
            } catch {
                toast = "Couldn't save that to your library: \(error)"
            }
        }
    }

    // MARK: Sending

    /// The packet left the app: offer to save it, unless it's already frozen.
    func sent(_ via: SendVia) {
        if !isFrozen { offer = via }
    }

    /// Freeze what was sent onto the application, with the status picked.
    /// Returns the id of a newly made application.
    func save(_ store: AppStore, status: AppStatus) async -> String? {
        guard let via = offer else { return nil }
        do {
            let id = try await store.savePacket(generated: generated, edits: edits, posting: posting, url: url, applicationID: request.applicationID, status: status, via: via)
            offer = nil
            toast = status == .applied ? "Saved as applied." : "Saved. It's in Applications."
            if request.applicationID != nil {
                try await refresh(store)
                return nil
            }
            return id
        } catch {
            toast = "Couldn't save: \(error)"
            return nil
        }
    }
}

import SwiftUI
import EleveCore
import EleveEngine

/*
 * The owner's sign-in, held in memory while the app runs (src/app-state/owner.ts
 * on the web). The record in the Keychain holds the email, the salt, a check
 * value and, only if the owner chose to save it, the API key sealed with the
 * passphrase. Requests go from the phone straight to Anthropic, with the
 * posting and the document's lines only. What is sent, how the reply is read
 * and what each failure says come from src/app-state/review.ts, in engine.js.
 */

@MainActor @Observable
public final class OwnerModel {
    public enum State: Equatable {
        case setup
        case locked(email: String)
        case open
    }

    private struct Session {
        let email: String
        let key: OwnerKey
        var apiKey: String?
        var remembered: Bool
        var model: OwnerModelChoice?
    }

    private let store: AppStore
    private var session: Session?
    public private(set) var state: State = .setup

    init(store: AppStore) {
        self.store = store
        load()
    }

    public var email: String? { session?.email }
    /// The last four characters of the key, to show which one is in use.
    public var keyEnd: String? { session?.apiKey.map { String($0.suffix(4)) } }
    public var remembered: Bool { session?.remembered ?? false }
    public var model: OwnerModelChoice? { session?.model }
    /// Signed in with a key and a model, so a review can run.
    public var canReview: Bool { session?.apiKey != nil && session?.model != nil }

    public func load() {
        guard session == nil else { return }
        state = OwnerKeychain.read().map { .locked(email: $0.email) } ?? .setup
    }

    // MARK: Signing in

    /// Set up the sign-in on this phone. Nil when it worked, otherwise what to say.
    public func setUp(email: String, passphrase: String) async -> String? {
        let made = await Task.detached { try? OwnerCrypto.newRecord(email: email, passphrase: passphrase) }.value
        guard let made else { return "Elevé couldn't set up the sign-in. Try again." }
        do {
            try OwnerKeychain.write(made.record)
        } catch {
            return "Elevé couldn't save the sign-in on this phone. Try again."
        }
        open(Session(email: made.record.email, key: made.key, apiKey: nil, remembered: false, model: nil))
        return nil
    }

    public func signIn(email: String, passphrase: String) async -> String? {
        guard let record = OwnerKeychain.read() else { return "There's no sign-in on this phone. Start over to set one up." }
        let key = await Task.detached { OwnerCrypto.unlock(record, passphrase: passphrase) }.value
        guard let key, email.trimmingCharacters(in: .whitespacesAndNewlines).lowercased() == record.email.lowercased() else {
            return "That email and passphrase don't unlock this phone's sign-in."
        }
        let apiKey = record.key.flatMap { OwnerCrypto.open(key, $0) }
        open(Session(email: record.email, key: key, apiKey: apiKey, remembered: apiKey != nil, model: record.model))
        return nil
    }

    private func open(_ s: Session) {
        session = s
        state = .open
    }

    public func signOut() {
        state = session.map { .locked(email: $0.email) } ?? .setup
        session = nil
    }

    /// Remove the sign-in and any saved key from this phone. False when they're still there.
    @discardableResult
    public func forget() -> Bool {
        guard OwnerKeychain.delete() else { return false }
        session = nil
        state = .setup
        return true
    }

    // MARK: Key and model

    public enum Models {
        case list([OwnerModelChoice])
        case problem(String)
    }

    /// Check a key with Anthropic and list the models it can use. Without a key, the one in use.
    public func loadModels(key: String?) async -> Models {
        let typed = key?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
        guard let apiKey = typed.isEmpty ? session?.apiKey : typed else { return .problem(await problem("noKey")) }
        do {
            let models = try await AnthropicClient(apiKey: apiKey).models()
            return models.isEmpty ? .problem(await problem("noModels")) : .list(models)
        } catch {
            return .problem(await problem(error))
        }
    }

    /// Keep the key (sealed in the Keychain when `remember`) and the model. Nil when it worked.
    public func saveKey(_ key: String?, model: OwnerModelChoice, remember: Bool) -> String? {
        guard var s = session, let record = OwnerKeychain.read() else { return "Sign in again first." }
        let typed = key?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
        guard let apiKey = typed.isEmpty ? s.apiKey : typed else { return "Paste your API key first." }
        var next = record
        next.model = model
        do {
            next.key = remember ? try OwnerCrypto.seal(s.key, apiKey) : nil
            try OwnerKeychain.write(next)
        } catch {
            return "Elevé couldn't save this on the phone. Try again."
        }
        s.apiKey = apiKey
        s.remembered = remember
        s.model = model
        session = s
        return nil
    }

    // MARK: Review

    public enum Review {
        /// Claude's notes (`ReviewNote[]`), as the engine reads them.
        case notes(RawJSON)
        case problem(String)
    }

    private struct LineID: Decodable { let id: String }
    private struct ReadReview: Decodable { let ok: Bool; let problem: String? }

    /// Send the posting and the document's lines to Claude, and read back notes on lines.
    func review(kind: DocKind, posting: String, doc: EvDocument) async -> Review {
        guard let s = session, let apiKey = s.apiKey, let model = s.model else { return .problem("Sign in under Owner and choose a model first.") }
        let engine = store.engine
        do {
            let ids = try await engine.call("reviewLines", [.value(doc)], as: [LineID].self).map(\.id)
            if ids.isEmpty { return .notes(RawJSON("[]")) }
            let system = try await engine.call("reviewSystem", [], as: String.self)
            let prompt = try await engine.call("reviewPrompt", [.value(kind.rawValue), .value(posting), .value(doc)], as: String.self)
            let reply: (text: String, stopReason: String?)
            do {
                reply = try await AnthropicClient(apiKey: apiKey).message(model: model.id, system: system, prompt: prompt)
            } catch {
                return .problem(await problem(error))
            }
            if reply.stopReason == "refusal" { return .problem(await problem("declined")) }
            let read = try await engine.call("readReview", [.value(reply.text), .value(ids)])
            let head = try read.decode(ReadReview.self)
            guard head.ok else {
                if let said = head.problem { return .problem(said) }
                return .problem(await problem("unreadable"))
            }
            return .notes(try await engine.call("__pick", [.raw(read), "notes"]))
        } catch {
            return .problem(await problem("other"))
        }
    }

    // MARK: Problems

    private func problem(_ kind: String, status: Int? = nil) async -> String {
        let fallback = "Claude couldn't review this. Try again."
        return (try? await store.engine.call("problemMessage", [.value(kind), status.map { EngineArg.value($0) } ?? .raw(.null)], as: String.self)) ?? fallback
    }

    private func problem(_ error: Error) async -> String {
        switch error as? AnthropicError {
        case .status(let status):
            let kind = (try? await store.engine.call("problemOfStatus", [.value(status)], as: String.self)) ?? "refused"
            return await problem(kind, status: status)
        case .connection:
            return await problem("connection")
        case .unreadable:
            return await problem("unreadable")
        case nil:
            return await problem("other")
        }
    }
}

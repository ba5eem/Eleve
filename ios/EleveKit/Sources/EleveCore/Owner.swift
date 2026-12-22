import Foundation
import CryptoKit
import CommonCrypto
import Security

/*
 * The owner's sign-in and Claude API calls (src/app-state/owner-core.ts and
 * owner.ts on the web). The record has the same shape and the same crypto as
 * the web's: the API key is sealed with AES-GCM-256 under a key derived from
 * the passphrase (PBKDF2-SHA256, 310,000 rounds); the passphrase is never
 * stored. On the iPhone the record lives in the Keychain, on this device only,
 * and is never part of a backup or an export.
 */

/// Something sealed with the passphrase: base64 nonce, and base64 ciphertext with its tag at the end (as WebCrypto writes it).
public struct OwnerSealed: Codable, Sendable, Hashable {
    public let iv: String
    public let ct: String
}

public struct OwnerModelChoice: Codable, Sendable, Hashable, Identifiable {
    public let id: String
    public let label: String
    public init(id: String, label: String) {
        self.id = id
        self.label = label
    }
}

/// The stored sign-in (`OwnerRecord`).
public struct OwnerRecord: Codable, Sendable, Hashable {
    public var v = 1
    public var email: String
    public var salt: String
    public var check: OwnerSealed
    /// The API key, sealed. Only there when the owner chose to save it.
    public var key: OwnerSealed?
    public var model: OwnerModelChoice?
}

/// The AES key the passphrase unlocks. Plain bytes, so it can cross from the
/// background task that derives it (PBKDF2 takes a moment) to the screen.
public struct OwnerKey: Sendable {
    let data: Data
    var symmetric: SymmetricKey { SymmetricKey(data: data) }
}

public enum OwnerCrypto {
    static let iterations: UInt32 = 310_000
    static let check = "eleve-owner-v1"

    /// The AES key for a passphrase and a base64 salt.
    public static func deriveKey(_ passphrase: String, salt: String) -> OwnerKey? {
        guard let saltData = Data(base64Encoded: salt) else { return nil }
        let password = Array(passphrase.utf8).map { CChar(bitPattern: $0) }
        var out = [UInt8](repeating: 0, count: 32)
        let status = saltData.withUnsafeBytes { saltBytes in
            CCKeyDerivationPBKDF(CCPBKDFAlgorithm(kCCPBKDF2), password, password.count,
                                 saltBytes.bindMemory(to: UInt8.self).baseAddress, saltData.count,
                                 CCPseudoRandomAlgorithm(kCCPRFHmacAlgSHA256), iterations, &out, out.count)
        }
        return status == kCCSuccess ? OwnerKey(data: Data(out)) : nil
    }

    public static func seal(_ key: OwnerKey, _ text: String) throws -> OwnerSealed {
        let box = try AES.GCM.seal(Data(text.utf8), using: key.symmetric, nonce: AES.GCM.Nonce())
        return OwnerSealed(iv: Data(box.nonce).base64EncodedString(), ct: (box.ciphertext + box.tag).base64EncodedString())
    }

    /// Nil when the key doesn't open it (a wrong passphrase or a changed record).
    public static func open(_ key: OwnerKey, _ sealed: OwnerSealed) -> String? {
        guard let iv = Data(base64Encoded: sealed.iv), let ct = Data(base64Encoded: sealed.ct), ct.count >= 16,
              let nonce = try? AES.GCM.Nonce(data: iv),
              let box = try? AES.GCM.SealedBox(nonce: nonce, ciphertext: ct.dropLast(16), tag: ct.suffix(16)),
              let plain = try? AES.GCM.open(box, using: key.symmetric) else { return nil }
        return String(data: plain, encoding: .utf8)
    }

    public static func newRecord(email: String, passphrase: String) throws -> (record: OwnerRecord, key: OwnerKey) {
        var salt = [UInt8](repeating: 0, count: 16)
        guard SecRandomCopyBytes(kSecRandomDefault, salt.count, &salt) == errSecSuccess else { throw OwnerError.crypto }
        let saltText = Data(salt).base64EncodedString()
        guard let key = deriveKey(passphrase, salt: saltText) else { throw OwnerError.crypto }
        let record = OwnerRecord(email: email.trimmingCharacters(in: .whitespacesAndNewlines), salt: saltText, check: try seal(key, check))
        return (record, key)
    }

    /// The key when the passphrase is right, otherwise nil.
    public static func unlock(_ record: OwnerRecord, passphrase: String) -> OwnerKey? {
        guard let key = deriveKey(passphrase, salt: record.salt) else { return nil }
        return open(key, record.check) == check ? key : nil
    }
}

public enum OwnerError: Error {
    case crypto
    case keychain(OSStatus)
}

/// The record in the Keychain: this device only, readable while it's unlocked.
public enum OwnerKeychain {
    static let service = "dev.cyclebyte.eleve.owner"
    static let account = "owner"

    private static var query: [String: Any] {
        [kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: service, kSecAttrAccount as String: account]
    }

    public static func read() -> OwnerRecord? {
        var q = query
        q[kSecReturnData as String] = true
        q[kSecMatchLimit as String] = kSecMatchLimitOne
        var item: CFTypeRef?
        guard SecItemCopyMatching(q as CFDictionary, &item) == errSecSuccess, let data = item as? Data,
              let record = try? JSONDecoder().decode(OwnerRecord.self, from: data), record.v == 1 else { return nil }
        return record
    }

    public static func write(_ record: OwnerRecord) throws {
        let data = try JSONEncoder().encode(record)
        let update = SecItemUpdate(query as CFDictionary, [kSecValueData as String: data] as CFDictionary)
        if update == errSecSuccess { return }
        guard update == errSecItemNotFound else { throw OwnerError.keychain(update) }
        var add = query
        add[kSecValueData as String] = data
        add[kSecAttrAccessible as String] = kSecAttrAccessibleWhenUnlockedThisDeviceOnly
        let status = SecItemAdd(add as CFDictionary, nil)
        guard status == errSecSuccess else { throw OwnerError.keychain(status) }
    }

    /// False when it's still there.
    @discardableResult
    public static func delete() -> Bool {
        let status = SecItemDelete(query as CFDictionary)
        return status == errSecSuccess || status == errSecItemNotFound
    }

    /// iOS keeps the Keychain when an app is deleted, so on the first launch of a
    /// new install, remove a sign-in left by an earlier one. Someone updating the
    /// app has a `savedData` folder, and keeps theirs.
    public static func forgetEarlierInstall(savedData: URL, defaults: UserDefaults = .standard) {
        let marker = "eleve.installed"
        guard !defaults.bool(forKey: marker) else { return }
        if FileManager.default.fileExists(atPath: savedData.path) || delete() { defaults.set(true, forKey: marker) }
    }
}

/// What went wrong talking to Anthropic.
public enum AnthropicError: Error, Equatable {
    /// An HTTP status other than 200.
    case status(Int)
    /// No connection, or the request timed out.
    case connection
    /// The reply wasn't what the API sends.
    case unreadable
}

/// Requests straight from the phone to Anthropic's API with the owner's key.
public struct AnthropicClient: Sendable {
    let apiKey: String
    let base = URL(string: "https://api.anthropic.com/v1/")!

    public init(apiKey: String) { self.apiKey = apiKey }

    private func request(_ path: String, body: Data? = nil) -> URLRequest {
        var r = URLRequest(url: URL(string: path, relativeTo: base)!)
        r.httpMethod = body == nil ? "GET" : "POST"
        r.httpBody = body
        r.timeoutInterval = 300
        r.setValue(apiKey, forHTTPHeaderField: "x-api-key")
        r.setValue("2023-06-01", forHTTPHeaderField: "anthropic-version")
        r.setValue("application/json", forHTTPHeaderField: "content-type")
        return r
    }

    private func send(_ r: URLRequest) async throws -> Data {
        let data: Data
        let response: URLResponse
        do {
            (data, response) = try await URLSession.shared.data(for: r)
        } catch {
            throw AnthropicError.connection
        }
        let status = (response as? HTTPURLResponse)?.statusCode ?? 0
        guard status == 200 else { throw AnthropicError.status(status) }
        return data
    }

    private struct ModelPage: Decodable {
        struct Model: Decodable { let id: String; let display_name: String? }
        let data: [Model]
        let has_more: Bool?
        let last_id: String?
    }

    /// The models this key can use, as Anthropic lists them.
    public func models() async throws -> [OwnerModelChoice] {
        var out: [OwnerModelChoice] = []
        var after: String?
        repeat {
            var path = "models?limit=100"
            if let after { path += "&after_id=\(after.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) ?? after)" }
            let data = try await send(request(path))
            guard let page = try? JSONDecoder().decode(ModelPage.self, from: data) else { throw AnthropicError.unreadable }
            out += page.data.map { OwnerModelChoice(id: $0.id, label: ($0.display_name?.isEmpty == false ? $0.display_name : nil) ?? $0.id) }
            after = page.has_more == true ? page.last_id : nil
        } while after != nil && out.count < 1000
        return out
    }

    private struct MessageBody: Encodable {
        struct Message: Encodable { let role: String; let content: String }
        let model: String
        let max_tokens: Int
        let system: String
        let messages: [Message]
    }

    private struct MessageReply: Decodable {
        struct Block: Decodable { let type: String; let text: String? }
        let content: [Block]
        let stop_reason: String?
    }

    /// One message to Claude; returns its text and why it stopped.
    public func message(model: String, system: String, prompt: String, maxTokens: Int = 16000) async throws -> (text: String, stopReason: String?) {
        let body = try JSONEncoder().encode(MessageBody(model: model, max_tokens: maxTokens, system: system, messages: [.init(role: "user", content: prompt)]))
        let data = try await send(request("messages", body: body))
        guard let reply = try? JSONDecoder().decode(MessageReply.self, from: data) else { throw AnthropicError.unreadable }
        return (reply.content.compactMap { $0.type == "text" ? $0.text : nil }.joined(), reply.stop_reason)
    }
}

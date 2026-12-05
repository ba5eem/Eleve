import CryptoKit
import Foundation

/// Reads what the Expo version of Elevé saved on this iPhone, so updating to
/// the native app keeps everything. Expo's AsyncStorage keeps
/// `Application Support/<bundle id>/RCTAsyncLocalStorage_V1/manifest.json`, a
/// JSON object of key to value. Values over 1 KB are stored in a file of their
/// own named after the MD5 of the key, with `null` in the manifest.
///
/// Read-only: the old data is never changed or deleted.
public struct LegacyStorage: Sendable {
    public let directory: URL

    public init(directory: URL) {
        self.directory = directory
    }

    /// Where the Expo app kept its data, for this app's bundle id.
    public static func expo(bundleIdentifier: String? = Bundle.main.bundleIdentifier) -> LegacyStorage? {
        guard let id = bundleIdentifier,
              let support = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask).first else { return nil }
        return LegacyStorage(directory: support.appending(path: id).appending(path: "RCTAsyncLocalStorage_V1"))
    }

    public var exists: Bool {
        FileManager.default.fileExists(atPath: directory.appending(path: "manifest.json").path)
    }

    public func value(forKey key: String) -> String? {
        guard let data = try? Data(contentsOf: directory.appending(path: "manifest.json")),
              let manifest = try? JSONSerialization.jsonObject(with: data) as? [String: Any] else { return nil }
        if let inline = manifest[key] as? String { return inline }
        guard manifest.keys.contains(key) else { return nil }
        let file = directory.appending(path: Self.md5(key))
        return try? String(contentsOf: file, encoding: .utf8)
    }

    static func md5(_ key: String) -> String {
        Insecure.MD5.hash(data: Data(key.utf8)).map { String(format: "%02x", $0) }.joined()
    }
}

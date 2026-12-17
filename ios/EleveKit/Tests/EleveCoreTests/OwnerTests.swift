import Foundation
import Testing
@testable import EleveCore

/// A sign-in sealed by the web app (Node's WebCrypto, src/app-state/owner-core.ts):
/// passphrase "correct horse battery", API key "sk-ant-test-0000-1234".
private let webRecord = #"{"v":1,"email":"owner@example.com","salt":"ZKwJhIjFvUmOTfGebZCyAA==","check":{"iv":"1KkWgKKa5ejXWDKV","ct":"bgrjpop+xabVSsT/zaFDBEhTw9XMYAZ2tuznEDUE"},"key":{"iv":"F9Rj1NtZwM87lxKn","ct":"BvvwojXSyh7tt2HZcxtFwhLOJcHS8NwXgNEbExKyQMAfsrKPRQ=="}}"#

@Suite struct OwnerTests {
    @Test func opensARecordTheWebSealed() throws {
        let record = try JSONDecoder().decode(OwnerRecord.self, from: Data(webRecord.utf8))
        #expect(OwnerCrypto.unlock(record, passphrase: "wrong passphrase") == nil)
        let key = try #require(OwnerCrypto.unlock(record, passphrase: "correct horse battery"))
        #expect(OwnerCrypto.open(key, try #require(record.key)) == "sk-ant-test-0000-1234")
    }

    @Test func sealsWhatItOpens() throws {
        let (record, key) = try OwnerCrypto.newRecord(email: " me@example.com ", passphrase: "a long passphrase")
        #expect(record.email == "me@example.com")
        let again = try #require(OwnerCrypto.unlock(record, passphrase: "a long passphrase"))
        let sealed = try OwnerCrypto.seal(key, "sk-ant-secret")
        #expect(OwnerCrypto.open(again, sealed) == "sk-ant-secret")
        // The tag is checked: a changed byte doesn't open.
        var ct = try #require(Data(base64Encoded: sealed.ct))
        ct[0] ^= 1
        #expect(OwnerCrypto.open(again, OwnerSealed(iv: sealed.iv, ct: ct.base64EncodedString())) == nil)
    }
}

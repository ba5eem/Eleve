import Foundation
import EleveEngine

/// Everything the packet screen shows, from the engine's `packetView`
/// (ios/engine/packet.ts): the posting as read, the fit, the resume and
/// letter laid out for editing, and how the last edit moved the score.
public struct PacketView: Decodable, Sendable {
    public struct Frozen: Decodable, Sendable, Hashable {
        public let at: Double
        public let via: String
        public var date: Date { Date(timeIntervalSince1970: at / 1000) }
    }

    public struct Job: Decodable, Sendable, Hashable {
        public let title: String
        public let company: String
        public let level: String
        public let yearsRequired: Int?
        public let required: [String]
        public let preferred: [String]
        public let responsibilities: [String]
        public let keywords: [String]
    }

    public struct Requirement: Decodable, Sendable, Hashable, Identifiable {
        public let id: String
        public let text: String
        public let why: String
    }

    public struct Weights: Decodable, Sendable, Hashable {
        public let coverage: Double
        public let keywords: Double
    }

    public struct Score: Decodable, Sendable, Hashable {
        public let alignment: Int
        public let readiness: Int
        public let coverage: Int
        public let keywords: Int
        public let format: Int
        public let quality: Int
        public let weights: Weights
        public let shown: [Requirement]
        public let partly: [Requirement]
        public let missing: [Requirement]
    }

    public struct Matched: Decodable, Sendable, Hashable {
        public let skills: [String]
        public let related: [String]
        public let missing: [String]
    }

    /// Another line, wording or paragraph from the library that could go in.
    public struct Choice: Codable, Sendable, Hashable, Identifiable {
        public let id: String
        public let text: String
        /// For another wording of a library line: that line's id.
        public let of: String?
        public let why: String
    }

    public struct Line: Decodable, Sendable, Hashable, Identifiable {
        public let id: String
        public let text: String
        public let sourceId: String?
        public let choices: [Choice]
    }

    /// A role or project on the resume.
    public struct Owner: Decodable, Sendable, Hashable, Identifiable {
        public let id: String
        public let kind: String
        public let title: String
        public let subtitle: String
        public let include: Bool
        public let bullets: [Line]
        /// Lines from the library that aren't on the resume yet.
        public let add: [Choice]
    }

    public struct Variant: Decodable, Sendable, Hashable {
        public let text: String
        public let choices: [Choice]
    }

    public struct Block: Decodable, Sendable, Hashable, Identifiable {
        public let id: String
        public let text: String
        /// Where it came from, such as "Your paragraph". Not in the files.
        public let source: String
        public let choices: [Choice]
    }

    public struct Letter: Decodable, Sendable, Hashable {
        public let greeting: String
        public let signoff: String
        public let name: String
        public let blocks: [Block]
    }

    public struct Editor: Decodable, Sendable, Hashable {
        public let name: String
        public let contact: String
        public let headline: Variant
        public let summary: Variant
        public let owners: [Owner]
        public let skills: [String]
        public let credentials: [String]
        public let letter: Letter
    }

    public struct Reason: Decodable, Sendable, Hashable {
        public let text: String
        public let direction: String
        public var up: Bool { direction == "up" }
    }

    public struct Change: Decodable, Sendable, Hashable {
        public let label: String
        public let alignment: Int
        public let readiness: Int
        public let reasons: [Reason]
    }

    /// One check of the ATS scan: pass, warn or fail, and what to do about it.
    public struct ScanCheck: Decodable, Sendable, Hashable, Identifiable {
        public let id: String
        public let category: String
        public let label: String
        /// "pass", "warn" or "fail".
        public let status: String
        public let detail: String
        public let tip: String?
    }

    /// The web ATS scanner's report for the resume as it will be sent, run on
    /// its plain text against the posting. Checks come worst first.
    public struct Scan: Decodable, Sendable, Hashable {
        public let score: Int
        public let grade: String
        public let keywordScore: Int?
        public let missingKeywords: [String]
        public let checks: [ScanCheck]
    }

    /// Set when the packet was sent: it shows exactly as it left.
    public let frozen: Frozen?
    public let job: Job
    public let score: Score
    public let scan: Scan
    public let matched: Matched?
    /// The letter as plain text, as it is copied, emailed and saved.
    public let letter: String
    public let resumeText: String
    /// File name without extension, like `alex-rivera-platform-engineer`.
    public let fileBase: String
    /// Nil for a sent packet, which can't be edited.
    public let editor: Editor?
    public let change: Change?
}

/// How a packet left the app.
public enum SendVia: String, Sendable, Hashable {
    case copy, pdf, docx, email, share

    /// "You downloaded this packet", for the save offer.
    public var pastTense: String {
        switch self {
        case .copy: "copied"
        case .pdf, .docx: "saved"
        case .email: "opened in email"
        case .share: "shared"
        }
    }
}

/// What to keep in the library from an edit.
public enum KeepKind: String, Sendable {
    case line, headline, summary
}

extension AppStore {
    /// Read the posting, match it against the library and assemble the packet.
    /// For a saved application, its own posting and corrections are used.
    public func generatePacket(posting: String, url: String, applicationID: String?) async throws -> RawJSON {
        let app = applicationID.flatMap { application($0)?.raw } ?? .null
        return try await engine.call("packetGenerate", [.value(posting), .raw(library), .raw(app), .value(url)])
    }

    /// The edits to start from: the saved application's, else the generated ones.
    public func packetEdits(_ generated: RawJSON, applicationID: String?) async throws -> RawJSON {
        let app = applicationID.flatMap { application($0)?.raw } ?? .null
        return try await engine.call("packetEdits", [.raw(generated), .raw(app)])
    }

    /// The screen's view of the packet, and the resume (for files). `before`
    /// and `label` describe the last edit, so the view says how the fit moved.
    public func packetView(generated: RawJSON, edits: RawJSON, posting: String, applicationID: String?, before: RawJSON? = nil, label: String? = nil) async throws -> (PacketView, resume: RawJSON) {
        let app = applicationID.flatMap { application($0)?.raw } ?? .null
        let raw = try await engine.call("packetView", [.raw(generated), .raw(edits), .raw(library), .value(posting), .raw(app), .raw(before ?? .null), .value(label)])
        return (try raw.decode(PacketView.self), try await engine.call("__pick", [.raw(raw), "resume"]))
    }

    /// Apply an edit (a function in src/lib/engine/edit.ts) to the packet's draft or letter.
    public func editPacket(_ edits: RawJSON, _ name: String, _ args: [EngineArg]) async throws -> RawJSON {
        let list = try await engine.call("__list", args)
        return try await engine.call("packetEdit", [.raw(edits), .value(name), .raw(list)])
    }

    /// Keep a saved, unsent application's edits with it.
    public func keepPacketEdits(_ id: String, _ edits: RawJSON) async throws {
        try await updateApplication(id, "packetKeepEdits") { app, _ in [.raw(app), .raw(edits)] }
    }

    /// Freeze the packet as it was sent onto its application (a new one for a
    /// fresh packet) with the status picked. Returns the application's id.
    @discardableResult
    public func savePacket(generated: RawJSON, edits: RawJSON, posting: String, url: String, applicationID: String?, status: AppStatus, via: SendVia) async throws -> String {
        let app = applicationID.flatMap { application($0)?.raw } ?? .null
        return try await storeApplication("packetSave") { lib in
            [.raw(generated), .raw(edits), .raw(lib), .value(posting), .value(url), .raw(app), .value(status.rawValue), .value(via.rawValue)]
        }
    }

    /// Keep a wording in the library. Returns the message to show.
    public func keepInLibrary(_ kind: KeepKind, text: String, sourceID: String?, applicationID: String?, title: String) async throws -> String {
        let result = try await engine.call("packetKeep", [.raw(library), .value(kind.rawValue), .value(text), .value(sourceID ?? ""), .value(applicationID ?? ""), .value(title)])
        if try await engine.call("__pick", [.raw(result), "added"], as: Bool.self) {
            try await updateLibrary("__pick") { _ in [.raw(result), "library"] }
        }
        return try await engine.call("__pick", [.raw(result), "message"], as: String.self)
    }

    /// The cover letter as a printable page.
    public func letterHTML(_ text: String, resume: RawJSON) async throws -> String {
        try await engine.call("letterHTML", [.value(text), .raw(resume)], as: String.self)
    }

    /// Postings already saved with the same text, so the same job isn't added twice.
    public func savedApplication(withPosting posting: String) -> AppRecord? {
        let key = posting.split(whereSeparator: \.isWhitespace).joined(separator: " ")
        guard !key.isEmpty else { return nil }
        return applications.first { $0.summary.job.posting?.split(whereSeparator: \.isWhitespace).joined(separator: " ") == key }
    }
}

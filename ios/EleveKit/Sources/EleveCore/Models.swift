import Foundation
import EleveEngine

/// The fields of an application the lists and headers show. The whole
/// application stays raw in `AppRecord.raw`.
public struct ApplicationSummary: Decodable, Sendable, Hashable, Identifiable {
    public struct Job: Decodable, Sendable, Hashable {
        public let title: String
        public let company: String
        public let posting: String?
    }

    public let id: String
    public let createdAt: Double
    public let updatedAt: Double
    public let job: Job

    /// "Senior Engineer at Northwind", as the web app labels it.
    public var label: String {
        let parts = [job.title, job.company].filter { !$0.isEmpty }
        return parts.isEmpty ? "Untitled application" : parts.joined(separator: " at ")
    }

    public var updated: Date { Date(timeIntervalSince1970: updatedAt / 1000) }
}

/// One application: the engine's JSON plus the summary decoded from it.
public struct AppRecord: Sendable, Hashable, Identifiable {
    public let raw: RawJSON
    public let summary: ApplicationSummary
    public var id: String { summary.id }

    public init(raw: RawJSON) throws {
        self.raw = raw
        self.summary = try raw.decode(ApplicationSummary.self)
    }
}

/// What the app needs to know about the career library without decoding it all.
public struct LibrarySummary: Decodable, Sendable, Hashable {
    public struct Role: Decodable, Sendable, Hashable {
        public let title: String
        public let company: String
        public let achievements: [Line]?
    }

    /// One achievement; only counted here.
    public struct Line: Decodable, Sendable, Hashable {}

    public let roles: [Role]
    public let skills: [String]

    /// Achievements across every role.
    public var lineCount: Int { roles.reduce(0) { $0 + ($1.achievements?.count ?? 0) } }

    public var isEmpty: Bool { roles.isEmpty && skills.isEmpty }
    public static let empty = LibrarySummary(roles: [], skills: [])
}

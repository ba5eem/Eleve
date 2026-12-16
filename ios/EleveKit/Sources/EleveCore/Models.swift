import Foundation
import EleveEngine

/// The five steps of an application, in order.
public enum Step: String, CaseIterable, Sendable, Codable, Hashable {
    case job, matches, story, resume, review

    public var number: Int { (Self.allCases.firstIndex(of: self) ?? 0) + 1 }

    /// Short name under the progress bar.
    public var label: String {
        switch self {
        case .job: "Job"
        case .matches: "Matches"
        case .story: "Story"
        case .resume: "Refine"
        case .review: "Review"
        }
    }

    /// Heading on the step's screen.
    public var title: String {
        switch self {
        case .job: "The opportunity"
        case .matches: "Your matches"
        case .story: "Build your story"
        case .resume: "Refine your resume"
        case .review: "Review and export"
        }
    }
}

public enum AppStatus: String, CaseIterable, Sendable, Codable, Hashable {
    case saved, applied, interviewing, offer, rejected, withdrawn

    public var label: String { rawValue.prefix(1).uppercased() + rawValue.dropFirst() }

    /// Statuses from before version 3 read as their new names, the same way
    /// the engine converts them: draft and ready are Saved, closed is Rejected.
    /// Anything unknown reads as Saved, so one odd file never hides the list.
    public init(from decoder: Decoder) throws {
        let raw = try decoder.singleValueContainer().decode(String.self)
        switch raw {
        case "draft", "ready": self = .saved
        case "closed": self = .rejected
        default: self = AppStatus(rawValue: raw) ?? .saved
        }
    }
}

/// The fields of an application the lists and headers show. The whole
/// application stays raw in `AppRecord.raw`.
public struct ApplicationSummary: Decodable, Sendable, Hashable, Identifiable {
    public struct Job: Decodable, Sendable, Hashable {
        public let title: String
        public let company: String
        public let posting: String?
    }

    public struct Sent: Decodable, Sendable, Hashable {
        public let at: Double
        public let alignment: Int
    }

    public let id: String
    public let createdAt: Double
    public let updatedAt: Double
    public let status: AppStatus
    public let step: Step
    public let furthest: Step
    public let job: Job
    /// Set once the packet was sent and frozen.
    public let sent: Sent?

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

/// What Home needs from the career library.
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

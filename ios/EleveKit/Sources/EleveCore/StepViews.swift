import Foundation

// MARK: Story (step 3)

/// The Story step from the engine's `__storyView`.
public struct StoryView: Decodable, Sendable, Hashable {
    public let questions: [Question]
    public let skipped: [Skipped]
    /// Requirements with a confirmed or added example.
    public let answered: Int
    public let strong: Int
    public let requirements: Int
    /// Questions in all, for "Question 2 of 5".
    public let total: Int
    public let targets: [ExampleTarget]

    public struct Skipped: Decodable, Sendable, Hashable, Identifiable {
        public let id: String
        public let text: String
    }

    /// The number of the question on screen.
    public var questionNumber: Int { min(total - questions.count + 1, total) }
}

public struct Question: Decodable, Sendable, Hashable, Identifiable {
    public let requirementId: String
    public let requirement: String
    public let kind: RequirementKind
    public let coverage: Coverage
    public let prompt: String
    public let hint: String
    public let skills: [String]
    public let suggestions: [Suggestion]
    public var id: String { requirementId }

    public struct Suggestion: Decodable, Sendable, Hashable, Identifiable {
        public let id: String
        public let text: String
        public let `where`: String
        public let reason: String
    }
}

/// Where a new example goes: a role, a project, or somewhere else.
public struct ExampleTarget: Decodable, Sendable, Hashable, Identifiable {
    public let key: String
    public let label: String
    public let target: Ref
    public var id: String { key }

    public struct Ref: Codable, Sendable, Hashable {
        public let kind: String
        public let id: String?
    }
}

/// Live help while writing a new example.
public struct ExampleHelp: Decodable, Sendable, Hashable {
    public struct Similar: Decodable, Sendable, Hashable {
        public let id: String
        public let text: String
    }
    public let similar: Similar?
    public let mentioned: [String]
    public let hasNumber: Bool
    public let words: Int

    public static let empty = ExampleHelp(similar: nil, mentioned: [], hasNumber: false, words: 0)
}

// MARK: Refine (step 4)

public enum ResumeSection: String, Codable, Sendable, Hashable, CaseIterable {
    case summary, experience, skills, projects, education

    public var label: String {
        switch self {
        case .summary: "Summary"
        case .experience: "Experience"
        case .skills: "Skills"
        case .projects: "Projects"
        case .education: "Education"
        }
    }
}

/// The tailored resume. Read-only here: changes go through `DraftOp`s so
/// fields Swift doesn't know about are kept.
public struct Draft: Decodable, Sendable, Hashable {
    public struct Bullet: Decodable, Sendable, Hashable, Identifiable {
        public let id: String
        public let text: String
        public let sourceId: String?
    }
    public struct Role: Decodable, Sendable, Hashable {
        public let roleId: String
        public let title: String
        public let company: String
        public let include: Bool
        public let bullets: [Bullet]
    }
    public struct Project: Decodable, Sendable, Hashable {
        public let projectId: String
        public let name: String
        public let description: String
        public let include: Bool
    }
    public struct Credential: Decodable, Sendable, Hashable, Identifiable {
        public let id: String
        public let kind: String
        public let title: String
        public let org: String
        public let year: String
        public let include: Bool
    }
    public let headline: String
    public let summary: String
    public let roles: [Role]
    public let projects: [Project]
    public let skills: [String]
    public let credentials: [Credential]
}

public struct ScorePair: Decodable, Sendable, Hashable {
    public let alignment: Double
    public let readiness: Double
}

/// The Refine step from the engine's `__resumeView`.
public struct ResumeView: Decodable, Sendable, Hashable {
    public struct Advice: Decodable, Sendable, Hashable {
        public let strengths: [String]
        public let suggestions: [String]
        public let requirements: [String]
    }
    public struct Alternative: Decodable, Sendable, Hashable {
        public let label: String
        public let text: String
    }
    public struct RoleInfo: Decodable, Sendable, Hashable {
        public struct BulletInfo: Decodable, Sendable, Hashable {
            public let id: String
            public let canSaveWording: Bool
            public let canSaveToLibrary: Bool
        }
        public struct Available: Decodable, Sendable, Hashable, Identifiable {
            public let id: String
            public let text: String
            public let why: String
        }
        public let roleId: String
        public let label: String
        public let dates: String
        public let bullets: [BulletInfo]
        public let relevantCount: Int
        public let available: [Available]
    }

    public let draft: Draft
    public let sections: [ResumeSection]
    public let section: ResumeSection
    public let reviewed: [ResumeSection]
    public let advice: Advice
    public let score: ScorePair
    public let jobTitle: String
    public let alternatives: [Alternative]
    public let roles: [RoleInfo]
    public let relevantSkills: [String]
    public let evidencedSkills: [String]
    public let otherSkills: [String]

    public var nextSection: ResumeSection? {
        guard let i = sections.firstIndex(of: section), i + 1 < sections.count else { return nil }
        return sections[i + 1]
    }
}

/// "Improve this section": what would change and the scores either side.
public struct Improvement: Decodable, Sendable, Hashable {
    public let before: ScorePair
    public let after: ScorePair
    public let preview: String
    /// The summary as it is now (summary section only).
    public let current: String
}

/// One edit to the draft. Paths use `.id` for bullets and credentials so an
/// edit lands on the right item even after a reorder.
public enum DraftOp: Encodable, Sendable {
    case set([PathKey], value: DraftValue)
    case remove([PathKey])
    case move([PathKey], by: Int)
    /// Append a bullet; it gets a fresh id.
    case pushBullet([PathKey], text: String, sourceId: String?)

    public enum PathKey: Encodable, Sendable, ExpressibleByStringLiteral, ExpressibleByIntegerLiteral {
        case key(String), index(Int), id(String)
        public init(stringLiteral value: String) { self = .key(value) }
        public init(integerLiteral value: Int) { self = .index(value) }
        public func encode(to encoder: Encoder) throws {
            var c = encoder.singleValueContainer()
            switch self {
            case .key(let k): try c.encode(k)
            case .index(let i): try c.encode(i)
            case .id(let id): try c.encode(["id": id])
            }
        }
    }

    public enum DraftValue: Encodable, Sendable {
        case string(String), bool(Bool)
        public func encode(to encoder: Encoder) throws {
            var c = encoder.singleValueContainer()
            switch self {
            case .string(let s): try c.encode(s)
            case .bool(let b): try c.encode(b)
            }
        }
    }

    private enum K: String, CodingKey { case op, path, value, by }
    private struct Bullet: Encodable { let id = ""; let text: String; let sourceId: String? }

    public func encode(to encoder: Encoder) throws {
        var c = encoder.container(keyedBy: K.self)
        switch self {
        case .set(let path, let value):
            try c.encode("set", forKey: .op); try c.encode(path, forKey: .path); try c.encode(value, forKey: .value)
        case .remove(let path):
            try c.encode("remove", forKey: .op); try c.encode(path, forKey: .path)
        case .move(let path, let by):
            try c.encode("move", forKey: .op); try c.encode(path, forKey: .path); try c.encode(by, forKey: .by)
        case .pushBullet(let path, let text, let sourceId):
            try c.encode("push", forKey: .op); try c.encode(path, forKey: .path); try c.encode(Bullet(text: text, sourceId: sourceId), forKey: .value)
        }
    }
}

// MARK: Review (step 5)

/// The Review step from the engine's `__reviewView`.
public struct ReviewView: Decodable, Sendable, Hashable {
    public struct Requirement: Decodable, Sendable, Hashable {
        public let text: String
        public let why: String
    }
    public struct Issue: Decodable, Sendable, Hashable, Identifiable {
        public let id: String
        public let label: String
        public let failed: Bool
        public let tip: String
    }
    public struct Gain: Decodable, Sendable, Hashable, Identifiable {
        public let requirementId: String
        public let text: String
        public let points: Int
        public let action: String
        public let advice: String
        public var id: String { requirementId }
        public var addsExample: Bool { action == "add-example" }
    }
    public struct HistoryPoint: Decodable, Sendable, Hashable {
        public let label: String
        public let alignment: Double
    }
    public struct Version: Decodable, Sendable, Hashable, Identifiable {
        public let id: String
        public let label: String
        public let at: Double
        public let alignment: Double
        public var date: Date { Date(timeIntervalSince1970: at / 1000) }
    }
    public struct Stats: Decodable, Sendable, Hashable {
        public let roles: Int
        public let skills: Int
    }

    public let fileBase: String
    public let stats: Stats
    public let score: Scores
    public let baseline: ScorePair?
    public let supported: [Requirement]
    public let partial: [Requirement]
    public let missing: [Requirement]
    public let issues: [Issue]
    public let warnings: [String]
    public let gains: [Gain]
    public let sections: [ResumeSection]
    public let history: [HistoryPoint]
    public let versions: [Version]
}

/// The file types the Review step exports.
public enum ExportFormat: String, CaseIterable, Sendable, Hashable, Identifiable {
    case pdf, docx, txt
    public var id: String { rawValue }
    public var label: String {
        switch self {
        case .pdf: "PDF"
        case .docx: "Word"
        case .txt: "Text"
        }
    }
    public var fileExtension: String { rawValue }
}

// MARK: Career library, applications, import

public struct LibraryView: Decodable, Sendable, Hashable {
    public struct Profile: Decodable, Sendable, Hashable {
        public let name: String
        public let email: String
        public let phone: String
        public let location: String
        public let links: [String]
    }
    public struct Size: Decodable, Sendable, Hashable {
        public let roles: Int
        public let achievements: Int
        public let skills: Int
    }
    public struct AchievementRow: Decodable, Sendable, Hashable, Identifiable {
        public let id: String
        public let text: String
        public let meta: String
    }
    public struct Role: Decodable, Sendable, Hashable, Identifiable {
        public let id: String
        public let label: String
        public let title: String
        public let company: String
        public let location: String
        public let start: String
        public let end: String
        public let dates: String
        public let achievements: [AchievementRow]
    }
    public struct Project: Decodable, Sendable, Hashable, Identifiable {
        public let id: String
        public let name: String
        public let link: String
        public let description: String
        public let achievements: [AchievementRow]
    }
    public struct Saved: Decodable, Sendable, Hashable, Identifiable {
        public let id: String
        public let label: String
        public let text: String
    }

    public let profile: Profile
    public let size: Size
    public let empty: Bool
    public let roles: [Role]
    public let projects: [Project]
    public let loose: [AchievementRow]
    public let skills: [String]
    public let credentials: [Draft.CredentialFields]
    public let summaries: [Saved]
    public let headlines: [Saved]
}

extension Draft {
    /// A library credential (no `include`).
    public struct CredentialFields: Decodable, Sendable, Hashable, Identifiable {
        public let id: String
        public let kind: String
        public let title: String
        public let org: String
        public let year: String
    }
}

/// Where an achievement goes in the library.
public enum LibraryTarget: Encodable, Sendable, Hashable {
    case role(String), project(String), loose
    private enum K: String, CodingKey { case kind, id }
    public func encode(to encoder: Encoder) throws {
        var c = encoder.container(keyedBy: K.self)
        switch self {
        case .role(let id): try c.encode("role", forKey: .kind); try c.encode(id, forKey: .id)
        case .project(let id): try c.encode("project", forKey: .kind); try c.encode(id, forKey: .id)
        case .loose: try c.encode("loose", forKey: .kind)
        }
    }
}

public struct RoleFields: Encodable, Sendable, Hashable {
    public var title = "", company = "", location = "", start = "", end = ""
    public init(title: String = "", company: String = "", location: String = "", start: String = "", end: String = "") {
        self.title = title; self.company = company; self.location = location; self.start = start; self.end = end
    }
}

/// One row of the Applications list.
public struct ApplicationRow: Decodable, Sendable, Hashable, Identifiable {
    public let id: String
    /// "Northwind · step 3 of 5" or "Northwind · 2 saved versions".
    public let detail: String
    public let statusSince: Double?
    public let followUp: String?
    public var statusDate: Date? { statusSince.map { Date(timeIntervalSince1970: $0 / 1000) } }
}

/// What importing a resume would add.
public struct ImportPreview: Decodable, Sendable, Hashable {
    public struct Counts: Decodable, Sendable, Hashable {
        public let roles: Int
        public let achievements: Int
        public let skills: Int
        public let credentials: Int
    }
    public struct Role: Decodable, Sendable, Hashable, Identifiable {
        public let id: String
        public let label: String
        public let dates: String
        public let achievements: [String]
    }
    public let unplaced: [String]
    public let counts: Counts
    public let contact: String
    public let roles: [Role]
}

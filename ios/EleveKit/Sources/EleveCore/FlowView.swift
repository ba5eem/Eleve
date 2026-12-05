import Foundation

/// Everything a step screen shows for one application, from the engine's
/// `__flowView`: the job as analysed, the evidence report, the scores, and the
/// decisions already made.
public struct FlowView: Decodable, Sendable, Hashable {
    public let job: JobProfile
    public let report: MatchReport
    public let score: Scores
    public let libraryEmpty: Bool
    /// Library examples the user said don't apply to this job.
    public let hidden: [HiddenItem]
    public let detail: Detail

    public struct HiddenItem: Decodable, Sendable, Hashable, Identifiable {
        public let id: String
        public let text: String
    }

    public struct Detail: Decodable, Sendable, Hashable {
        public struct Job: Decodable, Sendable, Hashable {
            public let title: String
            public let company: String
            public let url: String
            public let posting: String
        }
        public struct Baseline: Decodable, Sendable, Hashable {
            public let alignment: Double
            public let readiness: Double
        }
        public let job: Job
        public let ignored: [String]
        public let confirmed: [String: [String]]
        public let rejected: [String]
        public let hasDraft: Bool
        public let baseline: Baseline?
    }
}

public enum RequirementKind: String, Decodable, Sendable, Hashable, CaseIterable {
    case required, responsibility, preferred

    public var label: String {
        switch self {
        case .required: "Required"
        case .responsibility: "Part of the role"
        case .preferred: "Nice to have"
        }
    }
}

public struct Requirement: Decodable, Sendable, Hashable, Identifiable {
    public let id: String
    public let text: String
    public let kind: RequirementKind
    public let category: String
    public let skills: [String]
    public let years: Double?
}

public struct JobProfile: Decodable, Sendable, Hashable {
    public let title: String
    public let company: String
    public let requirements: [Requirement]
    public let requiredSkills: [String]
    public let preferredSkills: [String]
    public let yearsRequired: Double?
    public let education: [String]
    public let certifications: [String]

    public var isEmpty: Bool { requirements.isEmpty && requiredSkills.isEmpty && preferredSkills.isEmpty }
}

public enum Coverage: String, Decodable, Sendable, Hashable, CaseIterable {
    case strong, partial, gap

    /// The web app's group headings.
    public var label: String {
        switch self {
        case .strong: "Backed by your experience"
        case .partial: "Could use an example"
        case .gap: "Not covered yet"
        }
    }
}

public enum Strength: String, Decodable, Sendable, Hashable {
    case exact, similar, related, listed

    public var label: String {
        switch self {
        case .exact: "Direct match"
        case .similar: "Similar work"
        case .related: "Related skill"
        case .listed: "Listed skill"
        }
    }
}

public struct Evidence: Decodable, Sendable, Hashable {
    public let id: String
    public let kind: String
    public let text: String
    public let `where`: String
    public let strength: Strength
    public let reason: String
    public let skill: String?

    /// Only achievements can be confirmed or dismissed; roles, skills and years are context.
    public var isActionable: Bool { kind == "achievement" }
}

public struct RequirementMatch: Decodable, Sendable, Hashable, Identifiable {
    public let requirement: Requirement
    public let coverage: Coverage
    public let evidence: [Evidence]
    public let summary: String
    public var id: String { requirement.id }
}

public struct MatchReport: Decodable, Sendable, Hashable {
    public struct Related: Decodable, Sendable, Hashable {
        public let skill: String
        public let via: String
    }
    public struct Helper: Decodable, Sendable, Hashable, Identifiable {
        public let id: String
        public let label: String
        public let supports: Int
    }
    public let requirements: [RequirementMatch]
    public let matchingSkills: [String]
    public let relatedSkills: [Related]
    public let missingSkills: [String]
    public let experiences: [Helper]
    public let projects: [Helper]

    public func requirements(_ coverage: Coverage) -> [RequirementMatch] {
        requirements.filter { $0.coverage == coverage }
    }
}

public struct Scores: Decodable, Sendable, Hashable {
    public let alignment: Double
    public let readiness: Double
    public let coverage: Double
    public let keywords: Double
    public let format: Double
    public let quality: Double
}

/// One example to check on the Matches step: the requirement and the library
/// achievement that could back it.
public struct ExampleToCheck: Sendable, Hashable, Identifiable {
    public let match: RequirementMatch
    public let evidence: Evidence
    public var id: String { match.id + "|" + evidence.id }
}

extension FlowView {
    /// Examples still waiting for "Use this" or "Not this": the best
    /// achievement for each requirement, partial matches first (they gain the
    /// most), skipping any already confirmed or dismissed.
    public var examplesToCheck: [ExampleToCheck] {
        let rejected = Set(detail.rejected)
        let order: [Coverage] = [.partial, .strong]
        return order.flatMap { coverage in
            report.requirements(coverage).compactMap { match -> ExampleToCheck? in
                let confirmed = Set(detail.confirmed[match.id] ?? [])
                guard confirmed.isEmpty else { return nil }
                guard let e = match.evidence.first(where: { $0.isActionable && !rejected.contains($0.id) }) else { return nil }
                return ExampleToCheck(match: match, evidence: e)
            }
        }
    }

    /// Requirements the Story step will ask about.
    public var needMore: Int { report.requirements(.partial).count + report.requirements(.gap).count }
}

import Foundation
import EleveEngine

/// The changes the step screens make, each one engine call.
extension AppStore {
    /// The job, report and scores for an application, as its step screens show them.
    public func flowView(_ id: String) async throws -> FlowView {
        guard let app = application(id) else { throw StoreError.noSuchApplication(id) }
        return try await engine.call("__flowView", [.raw(app.raw), .raw(library)], as: FlowView.self)
    }

    /// Change the job's title, company, link or posting text.
    public func setJobField(_ id: String, _ field: JobField, to value: String) async throws {
        try await updateApplication(id, "__setIn") { app, _ in [.raw(app), .value(["job", field.rawValue]), .value(value)] }
    }

    /// Leave a skill out of matching for this job (the web's "Ignore" on a chip).
    public func setIgnored(_ id: String, _ ignored: [String]) async throws {
        try await updateApplication(id, "__setIn") { app, _ in [.raw(app), .value(["ignored"]), .value(ignored)] }
    }

    public func confirmEvidence(_ id: String, requirement: String, evidence: String) async throws {
        try await updateApplication(id, "confirmEvidence") { app, _ in [.raw(app), .value(requirement), .value(evidence)] }
    }

    public func unconfirmEvidence(_ id: String, requirement: String, evidence: String) async throws {
        try await updateApplication(id, "unconfirmEvidence") { app, _ in [.raw(app), .value(requirement), .value(evidence)] }
    }

    public func rejectEvidence(_ id: String, evidence: String) async throws {
        try await updateApplication(id, "rejectEvidence") { app, _ in [.raw(app), .value(evidence)] }
    }

    public func restoreEvidence(_ id: String, evidence: String) async throws {
        try await updateApplication(id, "restoreEvidence") { app, _ in [.raw(app), .value(evidence)] }
    }

    public func goTo(_ id: String, _ step: Step) async throws {
        try await updateApplication(id, "goTo") { app, _ in [.raw(app), .value(step.rawValue)] }
    }

    /// Fill an empty library with the fictional sample profile, to explore the app.
    public func useSampleLibrary() async throws {
        try await updateLibrary("sampleLibrary") { _ in [] }
    }
}

public enum JobField: String, Sendable {
    case title, company, url, posting
}

// MARK: Moving between steps, Story and Refine

extension AppStore {
    /// Go to a step the way the web does: from Story on the starting score is
    /// recorded, and reaching Refine builds the tailored draft.
    public func goStep(_ id: String, _ step: Step) async throws {
        try await transition(id, "__goStep", [.value(step.rawValue)])
    }

    public func storyView(_ id: String) async throws -> StoryView {
        guard let app = application(id) else { throw StoreError.noSuchApplication(id) }
        return try await engine.call("__storyView", [.raw(app.raw), .raw(library)], as: StoryView.self)
    }

    public func exampleHelp(_ text: String, skills: [String]) async throws -> ExampleHelp {
        try await engine.call("__exampleHelp", [.raw(library), .value(text), .value(skills)], as: ExampleHelp.self)
    }

    public func skipRequirement(_ id: String, _ requirement: String) async throws {
        try await updateApplication(id, "skipRequirement") { app, _ in [.raw(app), .value(requirement)] }
    }

    public func unskipRequirement(_ id: String, _ requirement: String) async throws {
        try await updateApplication(id, "unskipRequirement") { app, _ in [.raw(app), .value(requirement)] }
    }

    /// Answer a question with a new example: saved to the library, or kept for this application only.
    public func answerWithNew(_ id: String, requirement: String, text: String, target: ExampleTarget.Ref, saveToLibrary: Bool, skills: [String]) async throws {
        try await transition(id, "__answerWithNew", [.value(requirement), .value(text), .value(target), .value(saveToLibrary), .value(skills)])
    }

    /// The Refine step, or nil before the draft exists.
    public func resumeView(_ id: String) async throws -> ResumeView? {
        guard let app = application(id) else { throw StoreError.noSuchApplication(id) }
        let raw = try await engine.call("__resumeView", [.raw(app.raw), .raw(library)])
        return raw.isNull ? nil : try raw.decode(ResumeView.self)
    }

    /// Edit the draft. With a label, the change is recorded in the score history.
    public func editDraft(_ id: String, _ ops: [DraftOp], label: String? = nil) async throws {
        try await updateApplication(id, "__editDraft") { app, lib in [.raw(app), .raw(lib), .value(ops), .value(label ?? "")] }
    }

    public func goSection(_ id: String, _ section: ResumeSection, markDone: Bool) async throws {
        try await updateApplication(id, "__goSection") { app, lib in [.raw(app), .raw(lib), .value(section.rawValue), .value(markDone)] }
    }

    /// A proposed improvement for a section and the draft it would make, or nil when there's nothing to improve.
    public func suggestImprovement(_ id: String, _ section: ResumeSection) async throws -> (Improvement, RawJSON)? {
        guard let app = application(id) else { throw StoreError.noSuchApplication(id) }
        let raw = try await engine.call("__suggestImprovement", [.raw(app.raw), .raw(library), .value(section.rawValue)])
        if raw.isNull { return nil }
        return (try raw.decode(Improvement.self), try await engine.call("__pick", [.raw(raw), "draft"]))
    }

    public func applyDraft(_ id: String, _ draft: RawJSON, label: String) async throws {
        try await updateApplication(id, "__applyDraft") { app, lib in [.raw(app), .raw(lib), .raw(draft), .value(label)] }
    }

    /// Keep a reworded bullet next to the original achievement in the library.
    public func saveWording(_ id: String, achievement: String, text: String) async throws {
        try await updateLibrary("addWording") { lib in [.raw(lib), .value(achievement), .value(text), .value(id)] }
    }

    public func saveBulletToLibrary(_ id: String, role: String, bullet: String) async throws {
        try await transition(id, "__saveBulletToLibrary", [.value(role), .value(bullet)])
    }

    public func addSkill(_ id: String, _ skill: String) async throws {
        try await transition(id, "__addSkill", [.value(skill)])
    }

    public func addCredential(_ id: String, kind: String, title: String, org: String, year: String) async throws {
        try await transition(id, "__addCredential", [.value(kind), .value(title), .value(org), .value(year)])
    }

    public func rebuildDraft(_ id: String) async throws {
        try await transition(id, "__rebuild")
    }
}

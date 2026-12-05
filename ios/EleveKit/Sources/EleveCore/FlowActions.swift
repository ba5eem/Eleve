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

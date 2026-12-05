import SwiftUI
import EleveCore
import EleveUI

/// Runs a change and shows an alert if it fails.
typealias Act = (@escaping @MainActor () async throws -> Void) -> Void

/// One step of an application: the frame every step shares (title, progress,
/// fit score, the pinned button) around that step's own content. The content
/// reads one `FlowView` from the engine, recomputed after every change.
struct StepScreen: View {
    let id: String
    let step: Step
    @Environment(AppStore.self) private var store
    @Environment(Router.self) private var router
    @State private var flow: FlowView?
    @State private var showScore = false
    @State private var moving = false
    @State private var failure: String?

    private var nextStep: Step? { Step.allCases.first { $0.number == step.number + 1 } }

    var body: some View {
        if let app = store.application(id)?.summary {
            content
                .stepChrome(
                    title: app.job.title.isEmpty ? "Untitled application" : app.job.title,
                    step: step,
                    furthest: app.furthest,
                    score: step == .job ? nil : flow.map { Int($0.score.alignment.rounded()) },
                    onScore: { showScore = true }
                )
                .task(id: store.revision) { await reload() }
                .sheet(isPresented: $showScore) {
                    if let flow { ScoreSheet(score: flow.score, baseline: flow.detail.baseline) }
                }
                .alert("That didn't save", isPresented: Binding(get: { failure != nil }, set: { if !$0 { failure = nil } })) {
                    Button("OK", role: .cancel) {}
                } message: {
                    Text(failure ?? "")
                }
        } else {
            ContentUnavailableView("This application was deleted", systemImage: "trash")
        }
    }

    @ViewBuilder private var content: some View {
        if let flow {
            switch step {
            case .job:
                JobStepView(id: id, flow: flow, act: act).bottomAction { primary("Looks right, continue") }
            case .matches:
                MatchesStepView(id: id, flow: flow, act: act).bottomAction {
                    primary(flow.libraryEmpty ? "Skip and answer questions instead" : "Continue")
                    if !flow.libraryEmpty, flow.needMore > 0 {
                        Text("Next: \(flow.needMore) quick question\(flow.needMore == 1 ? "" : "s") about what's missing")
                            .font(.system(size: 13))
                            .foregroundStyle(Theme.muted)
                    }
                }
            case .story:
                StoryStepView(id: id, act: act, next: next)
            case .resume:
                RefineStepView(id: id, act: act, next: next)
            case .review:
                PlaceholderStep(step: step).bottomAction { primary("Finish") }
            }
        } else {
            ProgressView().frame(maxWidth: .infinity, maxHeight: .infinity)
        }
    }

    private func primary(_ label: String) -> some View {
        Button(label, action: next)
            .buttonStyle(.elevePrimary)
            .disabled(moving)
    }

    /// Go to the next step (or home after the last one).
    private func next() {
        Task { await advance() }
    }

    private func reload() async {
        do {
            flow = try await store.flowView(id)
        } catch {
            failure = String(describing: error)
        }
    }

    private func act(_ work: @escaping @MainActor () async throws -> Void) {
        Task {
            do { try await work() } catch { failure = String(describing: error) }
        }
    }

    private func advance() async {
        guard !moving else { return }
        moving = true
        defer { moving = false }
        guard let nextStep else {
            router.home()
            return
        }
        do {
            try await store.goStep(id, nextStep)
            router.push(.step(id: id, step: nextStep))
        } catch {
            failure = String(describing: error)
        }
    }
}

/// Steps whose screens arrive in later milestones.
private struct PlaceholderStep: View {
    let step: Step
    var body: some View {
        ScrollView {
            StepTitle(step.title, subtitle: "This step's screen comes in M5.")
                .padding(Theme.pagePadding)
        }
    }
}

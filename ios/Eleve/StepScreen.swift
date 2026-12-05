import SwiftUI
import EleveCore
import EleveUI

/// One step of an application. M2 draws the frame every step shares (title,
/// progress, the pinned button) and moves between steps through the engine;
/// each step's own content arrives in M3–M5.
struct StepScreen: View {
    let id: String
    let step: Step
    @Environment(AppStore.self) private var store
    @Environment(Router.self) private var router
    @State private var moving = false

    private var next: Step? { Step.allCases.first { $0.number == step.number + 1 } }

    var body: some View {
        if let app = store.application(id)?.summary {
            ScrollView {
                VStack(alignment: .leading, spacing: 14) {
                    StepTitle(step.title, subtitle: "This step's screen comes in \(milestone).")
                    VStack(alignment: .leading, spacing: 10) {
                        LabeledContent("Role", value: app.job.title.isEmpty ? "Not found" : app.job.title)
                        Divider()
                        LabeledContent("Company", value: app.job.company.isEmpty ? "Not found" : app.job.company)
                        Divider()
                        LabeledContent("Status", value: app.status.label)
                    }
                    .font(.system(size: 15))
                    .card()
                }
                .padding(Theme.pagePadding)
            }
            .stepChrome(title: app.job.title.isEmpty ? "Untitled application" : app.job.title, step: step, furthest: app.furthest, score: nil)
            .bottomAction {
                Button {
                    Task { await advance() }
                } label: {
                    Text(next == nil ? "Finish" : step == .job ? "Looks right, continue" : "Continue")
                }
                .buttonStyle(.elevePrimary)
                .disabled(moving)
            }
        } else {
            ContentUnavailableView("This application was deleted", systemImage: "trash")
        }
    }

    private var milestone: String {
        switch step {
        case .job, .matches: "M3"
        case .story, .resume: "M4"
        case .review: "M5"
        }
    }

    private func advance() async {
        moving = true
        defer { moving = false }
        guard let next else {
            router.home()
            return
        }
        try? await store.updateApplication(id, "goTo") { app, _ in [.raw(app), .value(next.rawValue)] }
        router.push(.step(id: id, step: next))
    }
}

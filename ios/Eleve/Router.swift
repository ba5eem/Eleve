import SwiftUI
import EleveCore

/// Where the user is. Each step is its own screen, so swiping back goes to the previous step.
enum Route: Hashable {
    case step(id: String, step: Step)
    case library
    case applications
}

@MainActor
@Observable
final class Router {
    var path: [Route] = []

    /// Open an application at its current step, with the earlier steps underneath it.
    func open(_ app: ApplicationSummary) {
        path = Step.allCases.prefix(app.step.number).map { .step(id: app.id, step: $0) }
    }

    func push(_ route: Route) { path.append(route) }

    func home() { path.removeAll() }
}

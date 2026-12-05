import SwiftUI
import EleveCore

/// Where the user is. Each step is its own screen, so swiping back goes to the previous step.
enum Route: Hashable {
    case step(id: String, step: Step)
    case library
    /// The career library with the import sheet open.
    case importResume
    case applications
    /// After exporting: the file, its share sheet, and "I applied".
    case done(id: String, file: URL)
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

    /// Go back to an earlier step of the application on screen.
    func back(to step: Step) {
        guard let i = path.lastIndex(where: { if case .step(_, let s) = $0 { s == step } else { false } }) else { return }
        path = Array(path.prefix(through: i))
    }
}

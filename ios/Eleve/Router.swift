import SwiftUI
import EleveCore

/// A packet to open: a fresh one from a pasted posting, or a saved application.
struct PacketRequest: Hashable {
    var posting: String = ""
    var url: String = ""
    /// A saved application; nil for a fresh packet.
    var applicationID: String?
    /// Two pastes of the same posting are still two screens.
    var token = UUID()
}

/// Where the user is.
enum Route: Hashable {
    /// The packet: posting, match, resume, letter and send, on one screen.
    case packet(PacketRequest)
    case library
    /// The career library with the import sheet open.
    case importResume
    /// The career library with the backup picker open, to bring a library over from the web app.
    case restoreBackup
    case applications
}

@MainActor
@Observable
final class Router {
    var path: [Route] = []

    /// Open a saved application's packet.
    func open(_ id: String) {
        path = [.packet(PacketRequest(applicationID: id))]
    }

    /// Open a fresh packet for a posting.
    func generate(posting: String, url: String) {
        path = [.packet(PacketRequest(posting: posting, url: url))]
    }

    /// After a fresh packet was saved: show it as the saved application, without stacking a second screen.
    func replaceTop(withApplication id: String) {
        guard !path.isEmpty else { return open(id) }
        path[path.count - 1] = .packet(PacketRequest(applicationID: id))
    }

    func push(_ route: Route) { path.append(route) }

    func home() { path.removeAll() }
}

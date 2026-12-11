import UIKit

/// The device the app runs on, for copy like "Everything stays on this iPad."
@MainActor
enum ThisDevice {
    static var name: String { UIDevice.current.userInterfaceIdiom == .pad ? "iPad" : "iPhone" }
}

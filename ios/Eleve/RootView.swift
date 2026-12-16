import SwiftUI
import EleveCore
import EleveUI

struct RootView: View {
    @Environment(AppStore.self) private var store
    @Environment(Router.self) private var router

    var body: some View {
        @Bindable var router = router
        switch store.phase {
        case .loading:
            LaunchView()
        case .failed(let message):
            ContentUnavailableView {
                Label("Elevé couldn't load saved data", systemImage: "exclamationmark.triangle")
            } description: {
                Text(message)
            } actions: {
                Button("Retry") { Task { await store.load() } }
            }
        case .ready:
            NavigationStack(path: $router.path) {
                HomeView()
                    .keyboardDoneButton()
                    .navigationDestination(for: Route.self) { route in
                        Group {
                            switch route {
                            case .packet(let request): PacketScreen(request: request).id(request)
                            case .library: LibraryScreen()
                            case .importResume: LibraryScreen(startImport: true)
                            case .restoreBackup: LibraryScreen(startRestore: true)
                            case .applications: ApplicationsScreen()
                            }
                        }
                        .keyboardDoneButton()
                    }
            }
            .tint(Theme.accent)
        }
    }
}

/// Shown for the few hundred milliseconds the engine takes to start.
struct LaunchView: View {
    var body: some View {
        ZStack {
            Theme.bg.ignoresSafeArea()
            LogoMark(size: 64)
        }
        .accessibilityLabel("Elevé is starting")
    }
}

/// The app icon's "é" on tangerine.
struct LogoMark: View {
    var size: CGFloat = 32
    var body: some View {
        Text("é")
            .displayFont(size: size * 0.62)
            .foregroundStyle(Theme.onTangerine)
            .frame(width: size, height: size)
            .background(Theme.tangerine, in: RoundedRectangle(cornerRadius: size * 0.28, style: .continuous))
            .accessibilityHidden(true)
    }
}


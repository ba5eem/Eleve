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
                    .navigationDestination(for: Route.self) { route in
                        switch route {
                        case .step(let id, let step): StepScreen(id: id, step: step)
                        case .library: LibraryScreen()
                        case .importResume: LibraryScreen(startImport: true)
                        case .applications: ApplicationsScreen()
                        case .done(let id, let file): DoneView(id: id, file: file)
                        }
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

struct LogoMark: View {
    var size: CGFloat = 32
    var body: some View {
        Text("é")
            .scaledFont(size: size * 0.56, weight: .bold)
            .foregroundStyle(.white)
            .frame(width: size, height: size)
            .background(Color(red: 0.184, green: 0.357, blue: 0.918), in: RoundedRectangle(cornerRadius: size * 0.28, style: .continuous))
            .accessibilityHidden(true)
    }
}

struct ComingSoon: View {
    let title: String
    let milestone: String
    var body: some View {
        ContentUnavailableView(title, systemImage: "hammer", description: Text("This screen comes in \(milestone)."))
            .navigationTitle(title)
            .background(Theme.bg)
    }
}

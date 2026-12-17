import SwiftUI
import EleveCore
import EleveUI

struct RootView: View {
    @Environment(AppStore.self) private var store
    @Environment(Router.self) private var router

    var body: some View {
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
            #if DEBUG
            if NextLaunch.on {
                NextRoot()
            } else {
                classic
            }
            #else
            classic
            #endif
        }
    }

    @ViewBuilder private var classic: some View {
        @Bindable var router = router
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

#if DEBUG
/// The new design (docs/IOS-PARITY.md), while it's being built: debug builds
/// open it by default; `-classic` opens the old screens (the journey tests use
/// it). `-nextScreen theme` opens a tab, `-nextTheme paper` picks a theme,
/// `-nextAlert` shows the storage alert and `-nextToast` a toast with Undo.
enum NextLaunch {
    static var on: Bool { !ProcessInfo.processInfo.arguments.contains("-classic") }

    static func value(_ flag: String) -> String? {
        let args = ProcessInfo.processInfo.arguments
        guard let i = args.firstIndex(of: flag), i + 1 < args.count else { return nil }
        return args[i + 1]
    }

    static func flag(_ flag: String) -> Bool { ProcessInfo.processInfo.arguments.contains(flag) }
}

struct NextRoot: View {
    @State private var screen = NextLaunch.value("-nextScreen").flatMap(EvScreen.init(rawValue:)) ?? .jobs
    @State private var toast = NextLaunch.flag("-nextToast")

    init() {
        if let theme = NextLaunch.value("-nextTheme"), EvThemeID(rawValue: theme) != nil {
            UserDefaults.standard.set(theme, forKey: EvThemeID.storageKey)
        }
    }

    var body: some View {
        EvShell(
            screen: $screen,
            alert: NextLaunch.flag("-nextAlert")
                ? EvAlertBanner("Elevé couldn't save your last change. Download a backup so nothing is lost, then try again.", actions: [("Download a backup", {}), ("Dismiss", {})])
                : nil
        ) { screen in
            EvComingSoon(screen)
        }
        .overlay(alignment: .bottom) {
            if toast {
                EvToast("Removed Senior Engineer at Example Co, with its resume and letter.") { toast = false }
                    .padding(.horizontal, EvSpace.gutter)
                    .padding(.bottom, 96)
            }
        }
    }
}
#endif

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


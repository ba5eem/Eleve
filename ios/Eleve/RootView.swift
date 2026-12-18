import SwiftUI
import EleveCore
import EleveUI

struct RootView: View {
    @Environment(AppStore.self) private var store
    @Environment(Router.self) private var router
    @AppStorage(EvThemeID.storageKey) private var themeRaw = EvThemeID.standard.rawValue

    private var theme: EvThemeID { EvThemeID(rawValue: themeRaw) ?? .standard }

    var body: some View {
        switch store.phase {
        case .loading:
            LaunchView().evTheme(theme)
        case .failed(let message):
            LoadFailedView(message: message) { Task { await store.load() } }.evTheme(theme)
        case .ready:
            #if DEBUG
            if NextLaunch.classic {
                // Beyond this the old packet's tiles can't fit a line on screen.
                classic.dynamicTypeSize(...DynamicTypeSize.accessibility3)
            } else {
                NextRoot()
            }
            #else
            NextRoot()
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

/// Launch options for the app (UI tests and screenshots). `-nextScreen resume`
/// opens a tab, `-nextTheme paper` picks a theme. Debug builds also take
/// `-nextAlert` (shows the storage alert) and `-classic` (the old screens, until
/// they're removed in I5b).
enum NextLaunch {
    #if DEBUG
    static var classic: Bool { flag("-classic") }
    #endif

    static func value(_ flag: String) -> String? {
        let args = ProcessInfo.processInfo.arguments
        guard let i = args.firstIndex(of: flag), i + 1 < args.count else { return nil }
        return args[i + 1]
    }

    static func flag(_ flag: String) -> Bool { ProcessInfo.processInfo.arguments.contains(flag) }
}

/// The app: the design in docs/IOS-PARITY.md, the same as the web's.
struct NextRoot: View {
    @Environment(AppStore.self) private var store

    init() {
        if let theme = NextLaunch.value("-nextTheme"), EvThemeID(rawValue: theme) != nil {
            UserDefaults.standard.set(theme, forKey: EvThemeID.storageKey)
        }
    }

    var body: some View {
        NextApp(
            store: store,
            screen: NextLaunch.value("-nextScreen").flatMap(EvScreen.init(rawValue:)) ?? .jobs,
            alert: sampleAlert,
            files: DocFileMaker { [store] format, resume, letter, fileBase in
                try await NextFiles.make(format, resume: resume, letter: letter, fileBase: fileBase, store: store)
            }
        )
    }

    private var sampleAlert: EvAlertBanner? {
        #if DEBUG
        if NextLaunch.flag("-nextAlert") {
            return EvAlertBanner("Elevé couldn't save your last change. Download a backup so nothing is lost, then try again.", actions: [("Download a backup", {}), ("Dismiss", {})])
        }
        #endif
        return nil
    }
}

/// Shown for the few hundred milliseconds the engine takes to start: the
/// wordmark on the chosen theme's page, so the app doesn't flash another colour.
struct LaunchView: View {
    @Environment(\.ev) private var ev

    var body: some View {
        ZStack {
            ev.paper.ignoresSafeArea()
            Text("Elevé").evDisplay(EvText.xxl).foregroundStyle(ev.ink)
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("Elevé is starting")
    }
}

/// When saved data couldn't be read: what happened and Retry, in the design.
struct LoadFailedView: View {
    let message: String
    let retry: () -> Void
    @Environment(\.ev) private var ev

    var body: some View {
        ZStack {
            ev.paper.ignoresSafeArea()
            VStack(alignment: .leading, spacing: EvSpace.md) {
                Text("Elevé couldn't load your saved data")
                    .evDisplay(EvText.xxl).foregroundStyle(ev.ink).accessibilityAddTraits(.isHeader)
                Text(message).evFont(EvText.md).foregroundStyle(ev.muted).textSelection(.enabled)
                Button("Retry", action: retry).buttonStyle(.evPrimary)
            }
            .padding(.horizontal, EvSpace.gutter)
            .frame(maxWidth: EvSpace.wideColumn, alignment: .leading)
        }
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


import SwiftUI
import EleveCore
import EleveUI

struct RootView: View {
    @Environment(AppStore.self) private var store

    /// Read once, not watched: these screens show before the app does.
    private var theme: EvThemeID {
        UserDefaults.standard.string(forKey: EvThemeID.storageKey).flatMap(EvThemeID.init(rawValue:)) ?? .standard
    }

    var body: some View {
        switch store.phase {
        case .loading:
            LaunchView().evTheme(theme)
        case .failed(let message):
            LoadFailedView(message: message, damaged: store.damaged, retry: { Task { await store.load() } }, startWithout: { Task { await store.startWithoutDamagedFile() } }).evTheme(theme)
        case .ready:
            NextRoot()
        }
    }
}

/// Launch options for the app (UI tests and screenshots). `-nextScreen resume`
/// opens a tab, `-nextTheme paper` picks a theme. Debug builds also take
/// `-nextAlert` (shows the storage alert).
enum NextLaunch {
    static func value(_ flag: String) -> String? {
        let args = ProcessInfo.processInfo.arguments
        guard let i = args.firstIndex(of: flag), i + 1 < args.count else { return nil }
        return args[i + 1]
    }

    static func flag(_ flag: String) -> Bool { ProcessInfo.processInfo.arguments.contains(flag) }

    /// `-nextTheme`: saved once at launch, before any view reads the theme.
    /// (Saving it while views are drawn redraws whatever watches the theme,
    /// which then saves it again, forever.)
    static func applyTheme() {
        if let theme = value("-nextTheme"), EvThemeID(rawValue: theme) != nil {
            UserDefaults.standard.set(theme, forKey: EvThemeID.storageKey)
        }
    }
}

/// The app: the design in docs/IOS-PARITY.md, the same as the web's.
struct NextRoot: View {
    @Environment(AppStore.self) private var store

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
/// When one file is to blame, also a way to keep a copy of it and to go on without it.
struct LoadFailedView: View {
    let message: String
    let damaged: URL?
    let retry: () -> Void
    let startWithout: () -> Void
    @Environment(\.ev) private var ev

    var body: some View {
        ZStack {
            ev.paper.ignoresSafeArea()
            VStack(alignment: .leading, spacing: EvSpace.md) {
                Text("Elevé couldn't load your saved data")
                    .evDisplay(EvText.xxl).foregroundStyle(ev.ink).accessibilityAddTraits(.isHeader)
                Text(message).evFont(EvText.md).foregroundStyle(ev.muted).textSelection(.enabled)
                Button("Retry", action: retry).buttonStyle(.evPrimary)
                if let damaged {
                    ShareLink("Share the damaged file", item: damaged).buttonStyle(.ev)
                    Button("Start without it", action: startWithout).buttonStyle(.ev)
                    Text("The file is kept on this device until you use Erase everything.").evFont(EvText.sm).foregroundStyle(ev.muted)
                }
            }
            .padding(.horizontal, EvSpace.gutter)
            .frame(maxWidth: EvSpace.wideColumn, alignment: .leading)
        }
    }
}

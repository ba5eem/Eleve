import SwiftUI
import EleveCore
import EleveEngine
import EleveUI

@main
struct EleveApp: App {
    @State private var store: AppStore

    init() {
        #if DEBUG
        TestLaunch.resetIfAsked()
        #endif
        NextLaunch.applyTheme()
        TintFont.register()
        _store = State(initialValue: AppStore.live())
    }

    var body: some Scene {
        WindowGroup {
            RootView()
                // The largest text size checked on every screen (Accessibility XL).
                .dynamicTypeSize(...DynamicTypeSize.accessibility3)
                .environment(store)
                .task {
                    await store.load()
                    #if DEBUG
                    await TestLaunch.run(store: store)
                    #endif
                }
        }
    }
}

#if DEBUG
/// UI tests: `-resetData` starts from nothing, and `-demoSample` fills an
/// empty library with the fictional sample profile.
enum TestLaunch {
    /// Delete everything saved, before the store loads.
    static func resetIfAsked() {
        guard ProcessInfo.processInfo.arguments.contains("-resetData") else { return }
        let support = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
        try? FileManager.default.removeItem(at: support.appending(path: "Eleve", directoryHint: .isDirectory))
    }

    @MainActor
    static func run(store: AppStore) async {
        if ProcessInfo.processInfo.arguments.contains("-demoSample"), store.librarySummary.roles.isEmpty {
            try? await store.useSampleLibrary()
        }
    }
}
#endif

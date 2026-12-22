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
        OwnerKeychain.forgetEarlierInstall(savedData: AppStore.liveDirectory)
        SharedFiles.clear()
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
        try? FileManager.default.removeItem(at: AppStore.liveDirectory)
    }

    @MainActor
    static func run(store: AppStore) async {
        if ProcessInfo.processInfo.arguments.contains("-demoSample"), store.librarySummary.roles.isEmpty {
            try? await store.useSampleLibrary()
        }
    }
}
#endif

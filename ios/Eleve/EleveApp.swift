import SwiftUI
import EleveCore
import EleveEngine

@main
struct EleveApp: App {
    @State private var store = AppStore.live()
    @State private var router = Router()

    var body: some Scene {
        WindowGroup {
            RootView()
                .environment(store)
                .environment(router)
                .task {
                    await store.load()
                    #if DEBUG
                    await DemoLaunch.run(store: store, router: router)
                    #endif
                }
        }
    }
}

#if DEBUG
/// Screenshots and manual checks: launch with `-demo` to start an application
/// from the sample posting, `-demoStep matches` to open it at that step, and
/// `-demoSection experience` to open Refine at a section, and
/// `-demoSample` to fill an empty library with the fictional sample profile.
enum DemoLaunch {
    @MainActor
    static func run(store: AppStore, router: Router) async {
        let args = ProcessInfo.processInfo.arguments
        guard args.contains("-demo") else { return }
        if args.contains("-demoSample"), store.librarySummary.roles.isEmpty {
            try? await store.useSampleLibrary()
        }
        guard let postings = try? await store.engine.call("samplePostings", as: [String: String].self),
              let id = try? await store.createApplication(posting: postings["sample"] ?? "") else { return }
        if let i = args.firstIndex(of: "-demoStep"), i + 1 < args.count, let step = Step(rawValue: args[i + 1]) {
            try? await store.goStep(id, step)
            if let j = args.firstIndex(of: "-demoSection"), j + 1 < args.count, let section = ResumeSection(rawValue: args[j + 1]) {
                try? await store.goSection(id, section, markDone: false)
            }
        }
        if let app = store.application(id)?.summary { router.open(app) }
    }
}
#endif

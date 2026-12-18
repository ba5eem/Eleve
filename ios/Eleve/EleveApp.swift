import SwiftUI
import EleveCore
import EleveEngine
import EleveUI

@main
struct EleveApp: App {
    @State private var store: AppStore
    @State private var router = Router()

    init() {
        #if DEBUG
        DemoLaunch.resetIfAsked()
        #endif
        TintFont.register()
        _store = State(initialValue: AppStore.live())
    }

    var body: some Scene {
        WindowGroup {
            RootView()
                // The largest text size checked on every screen (Accessibility XL).
                .dynamicTypeSize(...DynamicTypeSize.accessibility3)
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
/// Screenshots and manual checks: launch with `-demo` to open the packet for
/// the sample posting, `-demoStage letter` (or posting, match, resume, send)
/// to open it at that stage, and `-demoSample` to fill an empty library with
/// the fictional sample profile. `-demoRoute library` (or applications,
/// import) opens that screen instead. UI tests use `-resetData` (start from
/// nothing), `-demoSample` on its own, and `-demoPrefill` (the sample posting
/// already pasted on Home).
enum DemoLaunch {
    static var prefill: Bool { ProcessInfo.processInfo.arguments.contains("-demoPrefill") }

    /// The stage `-demoStage` asks the packet to open at.
    static var stage: PacketStage? {
        let args = ProcessInfo.processInfo.arguments
        guard let i = args.firstIndex(of: "-demoStage"), i + 1 < args.count else { return nil }
        return PacketStage(rawValue: args[i + 1])
    }

    /// Delete everything saved, before the store loads.
    static func resetIfAsked() {
        guard ProcessInfo.processInfo.arguments.contains("-resetData") else { return }
        let support = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
        try? FileManager.default.removeItem(at: support.appending(path: "Eleve", directoryHint: .isDirectory))
    }

    @MainActor
    static func run(store: AppStore, router: Router) async {
        let args = ProcessInfo.processInfo.arguments
        if args.contains("-demoSample"), store.librarySummary.roles.isEmpty {
            try? await store.useSampleLibrary()
        }
        guard args.contains("-demo") else { return }
        if let r = args.firstIndex(of: "-demoRoute"), r + 1 < args.count {
            switch args[r + 1] {
            case "library": router.push(.library)
            case "import": router.push(.importResume)
            case "applications":
                if let postings = try? await store.engine.call("samplePostings", as: [String: String].self) {
                    for (i, posting) in postings.values.sorted().enumerated() {
                        guard let id = try? await store.createApplication(posting: posting) else { continue }
                        if i == 1 { try? await store.setStatus(id, .applied) }
                    }
                }
                router.push(.applications)
            default: break
            }
            return
        }
        guard let postings = try? await store.engine.call("samplePostings", as: [String: String].self) else { return }
        router.generate(posting: postings["sample"] ?? "", url: "")
    }
}
#endif

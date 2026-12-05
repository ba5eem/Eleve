import SwiftUI
import EleveCore
import EleveEngine

@main
struct EleveApp: App {
    @State private var store: AppStore
    @State private var router = Router()

    init() {
        #if DEBUG
        DemoLaunch.resetIfAsked()
        #endif
        _store = State(initialValue: AppStore.live())
    }

    var body: some Scene {
        WindowGroup {
            RootView()
                // Beyond this the step screens can't fit a whole question on screen.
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
/// Screenshots and manual checks: launch with `-demo` to start an application
/// from the sample posting, `-demoStep matches` to open it at that step, and
/// `-demoSection experience` to open Refine at a section, and
/// `-demoSample` to fill an empty library with the fictional sample profile.
/// `-demoExport pdf` (or docx, txt) exports from Review, opens the Done
/// screen, and copies the file to Documents for checking.
/// `-demoRoute library` (or applications, import) opens that screen instead.
/// UI tests use `-resetData` (start from nothing), `-demoSample` on its own,
/// and `-demoPrefill` (the sample posting already pasted on Home).
enum DemoLaunch {
    static var prefill: Bool { ProcessInfo.processInfo.arguments.contains("-demoPrefill") }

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
        guard let postings = try? await store.engine.call("samplePostings", as: [String: String].self),
              let id = try? await store.createApplication(posting: postings["sample"] ?? "") else { return }
        if let i = args.firstIndex(of: "-demoStep"), i + 1 < args.count, let step = Step(rawValue: args[i + 1]) {
            try? await store.goStep(id, step)
            if let j = args.firstIndex(of: "-demoSection"), j + 1 < args.count, let section = ResumeSection(rawValue: args[j + 1]) {
                try? await store.goSection(id, section, markDone: false)
            }
        }
        if let app = store.application(id)?.summary { router.open(app) }
        if let k = args.firstIndex(of: "-demoExport"), k + 1 < args.count, let format = ExportFormat(rawValue: args[k + 1]),
           let (review, resume) = try? await store.reviewView(id) {
            do {
                let url = try await ResumeFiles.make(format, resume: resume, baseName: review.fileBase, store: store)
                let docs = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0].appending(path: url.lastPathComponent)
                try? FileManager.default.removeItem(at: docs)
                try FileManager.default.copyItem(at: url, to: docs)
                try await store.finishExport(id, label: "\(format.label) export")
                router.push(.done(id: id, file: url))
            } catch {
                print("Demo export failed: \(error)")
            }
        }
    }
}
#endif

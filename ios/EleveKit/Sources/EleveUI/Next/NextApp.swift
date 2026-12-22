import SwiftUI
import EleveCore

/// The new app: the shell, its screens and the toast (src/app/app/EleveApp.tsx).
public struct NextApp: View {
    @State private var model: NextModel
    @State private var showingSettings = false
    @State private var unreadableSeen = false
    private let alert: EvAlertBanner?
    @AppStorage(EvThemeID.storageKey) private var themeRaw = EvThemeID.standard.rawValue

    public init(store: AppStore, screen: EvScreen = .jobs, alert: EvAlertBanner? = nil, files: DocFileMaker? = nil) {
        let model = NextModel(store: store)
        model.screen = screen
        model.setFiles(files)
        _model = State(initialValue: model)
        self.alert = alert
    }

    public var body: some View {
        EvShell(screen: $model.screen, alert: alert ?? unreadable, onSettings: { showingSettings = true }, onSelect: { picked in
            if picked == .jobs { model.showingOpportunity = false }
        }) { screen in
            switch screen {
            case .jobs:
                if model.showingOpportunity {
                    OpportunityScreen(model: model).id("opportunity-\(model.openID ?? "")")
                } else {
                    JobsScreen(model: model)
                }
            case .resume:
                DocumentScreen(model: model.resume, next: model)
            case .letter:
                DocumentScreen(model: model.letter, next: model)
            case .library:
                LibraryScreen(model: model.library)
            }
        }
        .overlay(alignment: .bottom) { toast.evTheme(EvThemeID(rawValue: themeRaw) ?? .standard) }
        .sheet(isPresented: $showingSettings) {
            SettingsScreen(owner: model.owner, onErase: { await model.library.eraseEverything() }, onClose: { showingSettings = false })
                .evTheme(EvThemeID(rawValue: themeRaw) ?? .standard)
        }
        .task {
            await model.refresh()
            await model.library.refresh()
            // The opportunity that was open last time: its resume and letter need the engine's pick.
            if model.openID != nil { await model.pick() }
        }
        .onChange(of: model.store.revision) {
            Task { await model.refresh() }
        }
        .onChange(of: model.store.library) {
            Task {
                await model.library.refresh()
                if model.openID != nil { await model.pick() }
            }
        }
        .task(id: model.toast) {
            guard let shown = model.toast else { return }
            // After a sheet closes VoiceOver reads the screen, which would cut this off.
            try? await Task.sleep(for: .milliseconds(400))
            if Task.isCancelled { return }
            announce(shown.offersUndo ? "\(shown.text) Undo is at the end of the screen." : shown.text)
            try? await Task.sleep(for: .seconds(shown.offersUndo && voiceOverRunning ? 30 : 7))
            if !Task.isCancelled { model.toast = nil }
        }
    }

    /// Opportunities whose files couldn't be read at launch.
    private var unreadable: EvAlertBanner? {
        let n = model.store.unreadableApplications
        guard n > 0, !unreadableSeen else { return nil }
        return EvAlertBanner("Elevé couldn't read \(n) saved \(n == 1 ? "opportunity" : "opportunities"). \(n == 1 ? "Its file is" : "Their files are") still on this device, but not in the list below or in a backup. Restoring a backup you saved earlier can bring \(n == 1 ? "it" : "them") back.", actions: [("Dismiss", { unreadableSeen = true })])
    }

    @ViewBuilder private var toast: some View {
        switch model.toast {
        case .removed:
            EvToast(model.toast?.text ?? "") { Task { await model.undoRemove() } }
                .padding(.horizontal, EvSpace.gutter)
                .padding(.bottom, 96)
                .transition(.move(edge: .bottom).combined(with: .opacity))
        case .changed(let text, let undo):
            let library = model.library
            let action: (() -> Void)? = undo && library.canUndo ? { Task { await library.undo() } } : nil
            EvToast(text, undo: action)
                .padding(.horizontal, EvSpace.gutter)
                .padding(.bottom, 96)
        case .document(let text, let undo, let kind):
            let doc = model.document(kind)
            let action: (() -> Void)? = undo && doc.canUndo ? { Task { await doc.undo() } } : nil
            EvToast(text, undo: action)
                .padding(.horizontal, EvSpace.gutter)
                .padding(.bottom, 96)
        case .note(let text):
            EvToast(text)
                .padding(.horizontal, EvSpace.gutter)
                .padding(.bottom, 96)
        case nil:
            EmptyView()
        }
    }
}

extension NextModel.Toast {
    /// What it says.
    var text: String {
        switch self {
        case .removed(let label, _): "Removed \(label), with its resume and letter."
        case .note(let text), .changed(let text, _), .document(let text, _, _): text
        }
    }

    var offersUndo: Bool {
        switch self {
        case .removed: true
        case .note: false
        case .changed(_, let undo), .document(_, let undo, _): undo
        }
    }
}

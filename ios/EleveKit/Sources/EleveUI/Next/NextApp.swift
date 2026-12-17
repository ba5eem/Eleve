import SwiftUI
import EleveCore

/// The new app: the shell, its screens and the toast (src/app/next/NextApp.tsx).
public struct NextApp: View {
    @State private var model: NextModel
    @State private var showingOwner = false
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
        // The owner's screen: press and hold the wordmark, or Owner sign-in on the Theme tab;
        // once signed in, an Owner link in the bar too, as on the web.
        EvShell(screen: $model.screen, alert: alert, onWordmarkHold: { showingOwner = true }, ownerLink: model.owner.state == .open, onSelect: { picked in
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
            default:
                EvComingSoon(screen)
            }
        }
        .overlay(alignment: .bottom) { toast.evTheme(EvThemeID(rawValue: themeRaw) ?? .standard) }
        .sheet(isPresented: $showingOwner) {
            OwnerScreen(model: model.owner) { showingOwner = false }
                .evTheme(EvThemeID(rawValue: themeRaw) ?? .standard)
        }
        .task {
            await model.refresh()
            await model.library.refresh()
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
            guard model.toast != nil else { return }
            if case .changed = model.toast { try? await Task.sleep(for: .seconds(6)) } else if case .document = model.toast { try? await Task.sleep(for: .seconds(6)) } else { try? await Task.sleep(for: .seconds(8)) }
            if !Task.isCancelled { model.toast = nil }
        }
    }

    @ViewBuilder private var toast: some View {
        switch model.toast {
        case .removed(let label, _):
            EvToast("Removed \(label), with its resume and letter.") { Task { await model.undoRemove() } }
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

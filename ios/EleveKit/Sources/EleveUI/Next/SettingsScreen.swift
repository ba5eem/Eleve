import SwiftUI
import EleveCore

/*
 * Settings, behind the gear in the top bar: Sign in (anyone can add their own
 * Claude API key for Review with Claude), Theme, and Erase everything.
 * Sign in is src/ui/AdminPanel.tsx at phone width.
 */

private enum SettingsPage: Hashable {
    case signIn, theme
}

public struct SettingsScreen: View {
    let owner: OwnerModel
    let onErase: @MainActor () async -> Void
    let onClose: () -> Void
    @State private var path: [SettingsPage] = []
    @State private var erasing = false
    @AppStorage(EvThemeID.storageKey) private var themeRaw = EvThemeID.standard.rawValue
    @Environment(\.ev) private var ev

    public init(owner: OwnerModel, onErase: @escaping @MainActor () async -> Void, onClose: @escaping () -> Void) {
        self.owner = owner
        self.onErase = onErase
        self.onClose = onClose
    }

    private var theme: EvThemeID { EvThemeID(rawValue: themeRaw) ?? .standard }

    public var body: some View {
        NavigationStack(path: $path) {
            ScrollView {
                VStack(alignment: .leading, spacing: EvSpace.md) {
                    row("Sign in", detail: signInDetail, page: .signIn)
                    row("Theme", detail: theme.name, page: .theme)
                    VStack(alignment: .leading, spacing: EvSpace.xs) {
                        Text("Start fresh").evFont(EvText.sm, weight: .semibold).foregroundStyle(ev.ink).accessibilityAddTraits(.isHeader)
                        Text("Erase your library, every opportunity, and your sign-in and API key from this phone, as if you had never used Elevé.")
                            .evFont(EvText.sm).foregroundStyle(ev.ink2)
                        Button("Erase everything") { erasing = true }
                            .buttonStyle(EvButtonStyle(.danger))
                    }
                    .padding(.top, EvSpace.md)
                }
                .padding(.horizontal, EvSpace.lg)
                .padding(.vertical, EvSpace.md)
            }
            .background(ev.paper)
            .navigationTitle("Settings")
            .toolbarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .confirmationAction) {
                    Button("Done", action: onClose).foregroundStyle(ev.accent)
                }
            }
            .navigationDestination(for: SettingsPage.self) { page in
                Group {
                    switch page {
                    case .signIn:
                        ScrollView {
                            OwnerPanel(model: owner)
                                .padding(.horizontal, EvSpace.lg)
                                .padding(.vertical, EvSpace.md)
                        }
                        .navigationTitle("Sign in")
                    case .theme:
                        ScrollView {
                            EvThemeScreen(theme: Binding(get: { theme }, set: { themeRaw = $0.rawValue }))
                                .padding(.bottom, EvSpace.xl)
                        }
                        .navigationTitle("Theme")
                    }
                }
                .background(ev.paper)
                .toolbarTitleDisplayMode(.inline)
            }
        }
        .tint(ev.accent)
        .presentationDetents([.large])
        .presentationBackground(ev.paper)
        .onAppear { owner.load() }
        .sheet(isPresented: $erasing) {
            EvFormSheet(spec: EvFormSpec(title: "Erase everything?", lead: "Erase your library, every opportunity, and your sign-in and API key from this phone? Save a backup in the Library first if you might want them back. This can't be undone.", submit: "Erase everything", fields: []), danger: true, onSubmit: { _ in
                await onErase()
                erasing = false
                onClose()
                return nil
            }, onClose: { erasing = false })
            .environment(\.ev, ev)
        }
    }

    private var signInDetail: String {
        guard owner.state == .open, let email = owner.email else { return "Add your Claude API key for Review with Claude" }
        return "Signed in as \(email)" + (owner.model.map { ", \($0.label)" } ?? "")
    }

    private func row(_ title: String, detail: String, page: SettingsPage) -> some View {
        NavigationLink(value: page) {
            HStack(spacing: EvSpace.sm) {
                VStack(alignment: .leading, spacing: EvSpace.xxxs) {
                    Text(title).evFont(EvText.md, weight: .semibold).foregroundStyle(ev.ink)
                    Text(detail).evFont(EvText.sm).foregroundStyle(ev.ink2).multilineTextAlignment(.leading)
                }
                Spacer(minLength: 0)
                Image(systemName: "chevron.right").font(.system(size: 13, weight: .semibold)).foregroundStyle(ev.muted).accessibilityHidden(true)
            }
            .padding(EvSpace.md)
            .frame(maxWidth: .infinity, minHeight: 44, alignment: .leading)
            .background(ev.paper2, in: RoundedRectangle(cornerRadius: EvRadius.card, style: .continuous))
            .overlay { RoundedRectangle(cornerRadius: EvRadius.card, style: .continuous).strokeBorder(ev.rule, lineWidth: 1) }
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
    }
}

/// Sign in, then the key and model.
struct OwnerPanel: View {
    let model: OwnerModel
    @State private var removing = false
    @Environment(\.ev) private var ev

    var body: some View {
        Group {
            switch model.state {
            case .open:
                OwnerClaudeSettings(model: model, onRemove: { removing = true })
                    .id("\(model.keyEnd ?? ""):\(model.model?.id ?? "")")
            case .setup:
                OwnerSignIn(model: model, email: nil, onRemove: {})
            case .locked(let email):
                OwnerSignIn(model: model, email: email, onRemove: { removing = true })
            }
        }
        .sheet(isPresented: $removing) {
            EvFormSheet(spec: EvFormSpec(title: "Remove your sign-in and API key?", lead: "Your email and any API key saved on this phone are deleted. Anthropic shows a key only once, so you may need to make a new one. Your library and opportunities stay.", submit: "Remove them", fields: []), danger: true, onSubmit: { _ in
                guard model.forget() else { return "Elevé couldn't remove them. Try again." }
                removing = false
                return nil
            }, onClose: { removing = false })
            .environment(\.ev, ev)
        }
    }
}

// MARK: Pieces

private struct OwnerProblem: View {
    let text: String
    @Environment(\.ev) private var ev

    var body: some View {
        if !text.isEmpty {
            Text(text)
                .evFont(EvText.md)
                .foregroundStyle(ev.ink)
                .padding(EvSpace.sm)
                .frame(maxWidth: .infinity, alignment: .leading)
                .background(ev.warnSoft, in: RoundedRectangle(cornerRadius: EvRadius.control, style: .continuous))
                .accessibilityAddTraits(.updatesFrequently)
                .onAppear { announce(text) }
        }
    }
}

private enum OwnerFieldKind {
    case email, password, newPassword, key
}

/// A labelled field, drawn like EvFormSheet's.
private struct OwnerField<Focus: Hashable>: View {
    let label: String
    var hint: String?
    let kind: OwnerFieldKind
    @Binding var text: String
    let focus: FocusState<Focus?>.Binding
    let tag: Focus
    @Environment(\.ev) private var ev

    var body: some View {
        VStack(alignment: .leading, spacing: EvSpace.xxxs) {
            Text(label).evFont(EvText.sm, weight: .semibold).foregroundStyle(ev.ink).accessibilityHidden(true)
            Group {
                if kind == .email {
                    TextField("", text: $text)
                } else {
                    SecureField("", text: $text)
                }
            }
            .ownerInput(kind)
            .autocorrectionDisabled()
            .evFont(EvText.md)
            .foregroundStyle(ev.ink)
            .focused(focus, equals: tag)
            .padding(.horizontal, EvSpace.sm)
            .padding(.vertical, EvSpace.xs)
            .frame(minHeight: 44)
            .background(ev.paper, in: RoundedRectangle(cornerRadius: EvRadius.control, style: .continuous))
            .overlay {
                RoundedRectangle(cornerRadius: EvRadius.control, style: .continuous)
                    .strokeBorder(focus.wrappedValue == tag ? ev.focus : ev.rule, lineWidth: focus.wrappedValue == tag ? 2 : 1)
            }
            .accessibilityLabel(label)
            .accessibilityHint(hint ?? "")
            if let hint {
                Text(hint).evFont(EvText.xs).foregroundStyle(ev.muted).accessibilityHidden(true)
            }
        }
    }
}

private extension View {
    @ViewBuilder func ownerInput(_ kind: OwnerFieldKind) -> some View {
        #if os(iOS)
        // UI tests turn off Password AutoFill (`-noAutofill`): on a real phone with iCloud Keychain,
        // iOS's strong-password suggestion takes the passphrase field, which the test can't reach.
        // A secure field with no content type still gets the suggestion, so `.oneTimeCode` turns it off.
        if ProcessInfo.processInfo.arguments.contains("-noAutofill") {
            if kind == .email {
                self.keyboardType(.emailAddress).textInputAutocapitalization(.never)
            } else {
                self.textInputAutocapitalization(.never).textContentType(.oneTimeCode)
            }
        } else {
            switch kind {
            case .email: self.keyboardType(.emailAddress).textInputAutocapitalization(.never).textContentType(.username)
            case .password: self.textInputAutocapitalization(.never).textContentType(.password)
            case .newPassword: self.textInputAutocapitalization(.never).textContentType(.newPassword)
            case .key: self.textInputAutocapitalization(.never)
            }
        }
        #else
        self
        #endif
    }
}

// MARK: Sign in

private struct OwnerSignIn: View {
    enum Field: Hashable { case email, pass, confirm }

    let model: OwnerModel
    /// The saved sign-in's email, or nil to set one up.
    let email: String?
    /// Asks before removing the sign-in.
    let onRemove: () -> Void
    @State private var typedEmail: String
    @State private var pass = ""
    @State private var confirm = ""
    @State private var problem = ""
    @State private var busy = false
    @FocusState private var focus: Field?
    @Environment(\.ev) private var ev

    init(model: OwnerModel, email: String?, onRemove: @escaping () -> Void) {
        self.model = model
        self.onRemove = onRemove
        self.email = email
        _typedEmail = State(initialValue: email ?? "")
    }

    private var setup: Bool { email == nil }

    var body: some View {
        VStack(alignment: .leading, spacing: EvSpace.md) {
            Text(setup ? "Set up a sign-in for this phone, then add your Claude API key. Review with Claude uses your key, and requests go from this phone straight to Anthropic." : "Sign in to use Review with Claude.")
                .evFont(EvText.md).foregroundStyle(ev.ink2)
            OwnerField(label: "Email", kind: .email, text: clearing($typedEmail), focus: $focus, tag: .email)
            OwnerField(label: "Passphrase", hint: setup ? "At least 12 characters. It can't be recovered." : nil, kind: setup ? .newPassword : .password, text: clearing($pass), focus: $focus, tag: .pass)
            if setup {
                OwnerField(label: "Passphrase again", kind: .newPassword, text: clearing($confirm), focus: $focus, tag: .confirm)
            }
            OwnerProblem(text: problem)
            Button(busy ? "Working…" : setup ? "Set up and sign in" : "Sign in") { submit() }
                .buttonStyle(.evPrimary)
                .frame(maxWidth: .infinity)
                .disabled(busy)
            if !setup {
                Button("Forgot the passphrase? Start over", action: onRemove)
                    .buttonStyle(.evQuiet)
                    .frame(maxWidth: .infinity)
            }
        }
        // Return moves on to the next field, and submits from the last one.
        .onSubmit {
            switch focus {
            case .email?: focus = .pass
            case .pass? where setup: focus = .confirm
            default: submit()
            }
        }
        .onAppear { focus = setup ? .email : .pass }
    }

    private func clearing(_ b: Binding<String>) -> Binding<String> {
        Binding(get: { b.wrappedValue }, set: { b.wrappedValue = $0; problem = "" })
    }

    private func submit() {
        guard !busy else { return }
        let address = typedEmail.trimmingCharacters(in: .whitespacesAndNewlines)
        if address.isEmpty || pass.isEmpty { return problem = "Enter your email and passphrase." }
        if setup && pass.count < 12 { return problem = "Use a passphrase of at least 12 characters. It's what keeps your API key safe on this phone." }
        if setup && pass != confirm { return problem = "The passphrases don't match." }
        busy = true
        Task {
            let err = setup ? await model.setUp(email: address, passphrase: pass) : await model.signIn(email: address, passphrase: pass)
            busy = false
            if let err { problem = err }
        }
    }
}

// MARK: Key and model

private struct OwnerClaudeSettings: View {
    enum Field: Hashable { case key }
    enum Busy { case models, save }

    let model: OwnerModel
    /// Asks before removing the sign-in and key.
    let onRemove: () -> Void
    @State private var editing: Bool
    @State private var key = ""
    @State private var models: [OwnerModelChoice]?
    @State private var chosen: String
    @State private var remember: Bool
    @State private var problem = ""
    @State private var busy: Busy?
    @FocusState private var focus: Field?
    @Environment(\.ev) private var ev

    init(model: OwnerModel, onRemove: @escaping () -> Void) {
        self.model = model
        self.onRemove = onRemove
        _editing = State(initialValue: model.keyEnd == nil || model.model == nil)
        _chosen = State(initialValue: model.model?.id ?? "")
        _remember = State(initialValue: model.keyEnd == nil ? true : model.remembered)
    }

    private var signedIn: Text {
        Text("Signed in as ") + Text(model.email ?? "").bold() + Text(".")
    }

    var body: some View {
        if !editing, let end = model.keyEnd, let current = model.model {
            summary(end: end, current: current)
        } else {
            form
        }
    }

    private func summary(end: String, current: OwnerModelChoice) -> some View {
        VStack(alignment: .leading, spacing: EvSpace.md) {
            (signedIn + Text(" Review with Claude is on the Resume and Cover letter screens."))
                .evFont(EvText.md).foregroundStyle(ev.ink2)
            VStack(alignment: .leading, spacing: EvSpace.sm) {
                fact("API key") {
                    Text("Ends in \(end)").evFont(EvText.md).foregroundStyle(ev.ink).monospacedDigit()
                    Text(model.remembered ? "Saved on this phone, locked with your passphrase" : "Until you sign out or close the app")
                        .evFont(EvText.xs).foregroundStyle(ev.muted)
                }
                fact("Model") { Text(current.label).evFont(EvText.md).foregroundStyle(ev.ink) }
            }
            .padding(EvSpace.md)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(ev.paper2, in: RoundedRectangle(cornerRadius: EvRadius.card, style: .continuous))
            .overlay { RoundedRectangle(cornerRadius: EvRadius.card, style: .continuous).strokeBorder(ev.rule, lineWidth: 1) }
            Text("A review sends the posting and the document's text to Anthropic, from this phone. Nothing else from your library goes with it.")
                .evFont(EvText.sm).foregroundStyle(ev.ink2)
            Button("Change key or model") { editing = true }
                .buttonStyle(.ev).frame(maxWidth: .infinity)
            Button("Sign out") { model.signOut() }
                .buttonStyle(.evPrimary).frame(maxWidth: .infinity)
            Button("Remove the sign-in and key from this phone", action: onRemove)
                .buttonStyle(.evQuiet).frame(maxWidth: .infinity)
        }
    }

    private func fact<Content: View>(_ label: String, @ViewBuilder _ content: () -> Content) -> some View {
        VStack(alignment: .leading, spacing: EvSpace.xxxs) {
            Text(label).evFont(EvText.xs, weight: .semibold).foregroundStyle(ev.muted)
            content()
        }
        .accessibilityElement(children: .combine)
    }

    private var form: some View {
        let usingSaved = model.keyEnd != nil && key.isEmpty
        return VStack(alignment: .leading, spacing: EvSpace.md) {
            (signedIn + Text(" Add your Claude API key, then choose the model to review with."))
                .evFont(EvText.md).foregroundStyle(ev.ink2)
            OwnerField(
                label: usingSaved ? "Claude API key (leave empty to keep the one ending in \(model.keyEnd ?? ""))" : "Claude API key",
                hint: "From the Anthropic Console. Elevé checks it with Anthropic and lists the models it can use. Never shown again or included in exports.",
                kind: .key,
                text: Binding(get: { key }, set: { key = $0; models = nil; problem = "" }),
                focus: $focus,
                tag: .key)
            Button(busy == .models ? "Checking…" : "Load models") { load() }
                .buttonStyle(.ev)
                .frame(maxWidth: .infinity)
                .disabled(busy != nil || (key.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty && model.keyEnd == nil))
            VStack(alignment: .leading, spacing: EvSpace.xxxs) {
                Text("Model").evFont(EvText.sm, weight: .semibold).foregroundStyle(ev.ink).accessibilityHidden(true)
                if let models {
                    Picker("Model", selection: $chosen) {
                        ForEach(models) { Text($0.label).tag($0.id) }
                    }
                    .pickerStyle(.menu)
                    .tint(ev.ink)
                    .frame(maxWidth: .infinity, minHeight: 44, alignment: .leading)
                } else {
                    Text("Load models first").evFont(EvText.md).foregroundStyle(ev.muted).frame(minHeight: 44)
                }
            }
            Toggle(isOn: $remember) {
                VStack(alignment: .leading, spacing: EvSpace.xxxs) {
                    Text("Save the key on this phone for next time").evFont(EvText.md).foregroundStyle(ev.ink)
                    Text("Locked with your passphrase. Off, it's forgotten when you sign out or close the app.").evFont(EvText.xs).foregroundStyle(ev.muted)
                }
            }
            .tint(ev.accent)
            OwnerProblem(text: problem)
            Button(busy == .save ? "Saving…" : "Save") { save() }
                .buttonStyle(.evPrimary)
                .frame(maxWidth: .infinity)
                .disabled(busy != nil || models == nil)
            if model.keyEnd != nil, model.model != nil {
                Button("Cancel") { editing = false }.buttonStyle(.evQuiet).frame(maxWidth: .infinity)
            }
            Button("Sign out") { model.signOut() }.buttonStyle(.evQuiet).frame(maxWidth: .infinity)
        }
    }

    private func load() {
        busy = .models
        problem = ""
        Task {
            let typed = key.trimmingCharacters(in: .whitespacesAndNewlines)
            let result = await model.loadModels(key: typed.isEmpty ? nil : typed)
            busy = nil
            switch result {
            case .problem(let p):
                problem = p
            case .list(let list):
                models = list
                if !list.contains(where: { $0.id == chosen }) { chosen = list.first?.id ?? "" }
                announce("\(list.count) \(list.count == 1 ? "model" : "models") to choose from.")
            }
        }
    }

    private func save() {
        guard let choice = models?.first(where: { $0.id == chosen }) else {
            return problem = "Load the models your key can use, then choose one."
        }
        busy = .save
        let typed = key.trimmingCharacters(in: .whitespacesAndNewlines)
        if let err = model.saveKey(typed.isEmpty ? nil : typed, model: choice, remember: remember) {
            busy = nil
            problem = err
            return
        }
        busy = nil
        editing = false
    }
}

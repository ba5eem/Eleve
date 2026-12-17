import SwiftUI
import EleveCore

/*
 * The owner's screen (src/ui/AdminPanel.tsx as a phone sheet), opened by
 * pressing and holding the wordmark: sign in (or set up the sign-in once on
 * this phone), then add a Claude API key and choose a model from the list the
 * key can use. Review with Claude then shows on the Resume and Cover letter
 * screens.
 */

public struct OwnerScreen: View {
    let model: OwnerModel
    let onClose: () -> Void
    @Environment(\.ev) private var ev

    public init(model: OwnerModel, onClose: @escaping () -> Void) {
        self.model = model
        self.onClose = onClose
    }

    public var body: some View {
        VStack(spacing: 0) {
            HStack {
                Text("Owner").evDisplay(EvText.lg).foregroundStyle(ev.ink).accessibilityAddTraits(.isHeader)
                Spacer()
                Button("Done", action: onClose).buttonStyle(.evQuiet)
            }
            .padding(.leading, EvSpace.lg)
            .padding(.trailing, EvSpace.md)
            .padding(.top, EvSpace.md)
            .padding(.bottom, EvSpace.sm)
            ScrollView {
                Group {
                    switch model.state {
                    case .open:
                        OwnerClaudeSettings(model: model)
                            .id("\(model.keyEnd ?? ""):\(model.model?.id ?? "")")
                    case .setup:
                        OwnerSignIn(model: model, email: nil)
                    case .locked(let email):
                        OwnerSignIn(model: model, email: email)
                    }
                }
                .padding(.horizontal, EvSpace.lg)
                .padding(.bottom, EvSpace.xl)
            }
        }
        .background(ev.paper)
        .presentationDetents([.large])
        .presentationBackground(ev.paper)
        .onAppear { model.load() }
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
        switch kind {
        case .email: self.keyboardType(.emailAddress).textInputAutocapitalization(.never).textContentType(.username)
        case .password: self.textInputAutocapitalization(.never).textContentType(.password)
        case .newPassword: self.textInputAutocapitalization(.never).textContentType(.newPassword)
        case .key: self.textInputAutocapitalization(.never)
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
    @State private var typedEmail: String
    @State private var pass = ""
    @State private var confirm = ""
    @State private var problem = ""
    @State private var busy = false
    @FocusState private var focus: Field?
    @Environment(\.ev) private var ev

    init(model: OwnerModel, email: String?) {
        self.model = model
        self.email = email
        _typedEmail = State(initialValue: email ?? "")
    }

    private var setup: Bool { email == nil }

    var body: some View {
        VStack(alignment: .leading, spacing: EvSpace.md) {
            Text(setup ? "Set up the owner's sign-in for this phone. Then you can add your Claude API key." : "Sign in to use Review with Claude.")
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
                Button("Forgot the passphrase? Start over") { model.forget() }
                    .buttonStyle(.evQuiet)
                    .frame(maxWidth: .infinity)
            }
        }
        .onSubmit { submit() }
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
    @State private var editing: Bool
    @State private var key = ""
    @State private var models: [OwnerModelChoice]?
    @State private var chosen: String
    @State private var remember: Bool
    @State private var problem = ""
    @State private var busy: Busy?
    @FocusState private var focus: Field?
    @Environment(\.ev) private var ev

    init(model: OwnerModel) {
        self.model = model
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
            Button("Remove the sign-in and key from this phone") { model.forget() }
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

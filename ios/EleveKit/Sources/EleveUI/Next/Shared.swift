import SwiftUI

/*
 * Pieces the new screens share, as on the web (src/ui): an item's menu as a
 * sheet (menus.tsx ItemSheet), the inline line editor (EditLine.tsx), a form
 * in a sheet (FormDialog.tsx) and filter chips (`.chip`).
 */

/// One entry in a menu (`MenuEntry` in src/ui/menus.tsx).
public struct EvMenuEntry: Decodable, Sendable, Hashable {
    public let action: String
    public let label: String
    public let hint: String?
    public let disabled: Bool?
    public let danger: Bool?
}

/// A run of entries with an optional heading (`MenuSection`).
public struct EvMenuSection: Decodable, Sendable, Hashable {
    public let label: String?
    public let entries: [EvMenuEntry]
}

/// An item's options on a phone: the item quoted at the top, then the entries.
struct EvMenuSheet: View {
    let quote: String
    let sections: [EvMenuSection]
    let onAction: (String) -> Void
    @Environment(\.ev) private var ev

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 0) {
                Text(quote)
                    .evFont(EvText.sm)
                    .foregroundStyle(ev.ink2)
                    .lineLimit(4)
                    .padding(.horizontal, EvSpace.sm)
                    .padding(.vertical, 10)
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .background(ev.paper2, in: RoundedRectangle(cornerRadius: EvRadius.control, style: .continuous))
                    .padding(.bottom, EvSpace.xs)
                    .accessibilityLabel("Options for: \(quote)")
                ForEach(Array(sections.enumerated()), id: \.offset) { i, section in
                    if i > 0 { ev.rule.frame(height: 1).padding(.vertical, EvSpace.xxs).padding(.horizontal, 6) }
                    if let label = section.label {
                        Text(label).evFont(EvText.xs).foregroundStyle(ev.muted).padding(.horizontal, 10).padding(.top, 6).padding(.bottom, EvSpace.xxxs)
                            .accessibilityAddTraits(.isHeader)
                    }
                    ForEach(section.entries, id: \.action) { entry in
                        Button {
                            onAction(entry.action)
                        } label: {
                            HStack {
                                Text(entry.label).evFont(EvText.md, weight: .medium)
                                Spacer()
                                if entry.disabled == true { Image(systemName: "checkmark").font(.system(size: 13, weight: .semibold)).accessibilityHidden(true) }
                            }
                            .foregroundStyle(entry.disabled == true ? ev.muted : ev.ink)
                            .padding(.horizontal, 10)
                            .frame(minHeight: 48)
                            .contentShape(Rectangle())
                        }
                        .buttonStyle(.plain)
                        .disabled(entry.disabled == true)
                        .accessibilityLabel(section.label.map { "\($0): \(entry.label)" } ?? entry.label)
                    }
                }
            }
            .padding(.horizontal, EvSpace.gutter)
            .padding(.top, EvSpace.lg)
            .padding(.bottom, EvSpace.md)
        }
        .background(ev.paper)
        .presentationDetents([.medium, .large])
        .presentationDragIndicator(.visible)
        .presentationBackground(ev.paper)
    }
}

/// Editing a line in place (EditLine.tsx): a text box, Save and Cancel.
struct EvEditLine: View {
    let text: String
    let onSave: (String) -> Void
    let onCancel: () -> Void
    @State private var value: String
    @FocusState private var focused: Bool
    @Environment(\.ev) private var ev

    init(text: String, onSave: @escaping (String) -> Void, onCancel: @escaping () -> Void) {
        self.text = text
        self.onSave = onSave
        self.onCancel = onCancel
        _value = State(initialValue: text)
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            TextField("", text: $value, axis: .vertical)
                .evFont(EvText.md)
                .foregroundStyle(ev.ink)
                .focused($focused)
                .submitLabel(.done)
                .onSubmit { onSave(value) }
                .padding(EvSpace.xs)
                .background(ev.paper, in: RoundedRectangle(cornerRadius: EvRadius.control, style: .continuous))
                .overlay { RoundedRectangle(cornerRadius: EvRadius.control, style: .continuous).strokeBorder(ev.focus, lineWidth: 2) }
                .accessibilityLabel("Edit this line")
            HStack(spacing: EvSpace.xs) {
                Button("Save") { onSave(value) }.buttonStyle(.evPrimary)
                Button("Cancel", action: onCancel).buttonStyle(.evQuiet)
            }
        }
        .padding(.vertical, EvSpace.xxs)
        .onAppear { focused = true }
    }
}

/// A form field (`Field` in src/ui/FormDialog.tsx).
public struct EvField: Decodable, Sendable, Hashable {
    public struct Option: Decodable, Sendable, Hashable { public let value: String; public let label: String }
    public let key: String
    public let label: String
    public let value: String
    public let hint: String?
    public let type: String?
    public let options: [Option]?
    public let required: Bool?
}

/// A form's title, lead, button and fields.
public struct EvFormSpec: Decodable, Sendable, Hashable {
    public let title: String
    public let lead: String?
    public let submit: String
    public let fields: [EvField]
}

/// A small form in a sheet (FormDialog.tsx). Cancel closes it unsaved.
struct EvFormSheet: View {
    let spec: EvFormSpec
    var danger = false
    /// Saves the form, or returns why it can't. The one who opened the form closes it.
    let onSubmit: @MainActor ([String: String]) async -> String?
    let onClose: () -> Void
    @State private var values: [String: String]
    @State private var problem = ""
    @State private var working = false
    @FocusState private var focus: String?
    @Environment(\.ev) private var ev

    init(spec: EvFormSpec, danger: Bool = false, onSubmit: @escaping @MainActor ([String: String]) async -> String?, onClose: @escaping () -> Void) {
        self.spec = spec
        self.danger = danger
        self.onSubmit = onSubmit
        self.onClose = onClose
        _values = State(initialValue: Dictionary(spec.fields.map { ($0.key, $0.value) }, uniquingKeysWith: { a, _ in a }))
    }

    private func binding(_ key: String) -> Binding<String> {
        Binding(get: { values[key] ?? "" }, set: { values[key] = $0; problem = "" })
    }

    var body: some View {
        VStack(spacing: 0) {
            HStack {
                Text(spec.title).evDisplay(EvText.lg).foregroundStyle(ev.ink).accessibilityAddTraits(.isHeader)
                Spacer()
                Button("Cancel", action: onClose).buttonStyle(.evQuiet)
            }
            .padding(.leading, EvSpace.lg)
            .padding(.trailing, EvSpace.md)
            .padding(.top, EvSpace.md)
            .padding(.bottom, EvSpace.sm)
            ScrollView {
                VStack(alignment: .leading, spacing: EvSpace.md) {
                    if let lead = spec.lead {
                        Text(lead).evFont(EvText.md).foregroundStyle(ev.ink2)
                    }
                    ForEach(spec.fields, id: \.key) { field in fieldView(field) }
                    if !problem.isEmpty {
                        Text(problem)
                            .evFont(EvText.md)
                            .foregroundStyle(ev.ink)
                            .padding(EvSpace.sm)
                            .frame(maxWidth: .infinity, alignment: .leading)
                            .background(ev.warnSoft, in: RoundedRectangle(cornerRadius: EvRadius.control, style: .continuous))
                            .accessibilityAddTraits(.updatesFrequently)
                    }
                }
                .padding(.horizontal, EvSpace.lg)
                .padding(.bottom, EvSpace.md)
            }
            Button(spec.submit) { submit() }
                .buttonStyle(.evPrimary)
                // UI tests: the submit button can share its name with the button that opened the sheet.
                .accessibilityIdentifier("form-submit")
                .frame(maxWidth: .infinity)
                .padding(.horizontal, EvSpace.md)
                .padding(.top, EvSpace.sm)
                .padding(.bottom, EvSpace.md)
        }
        .background(ev.paper)
        .presentationDetents(spec.fields.isEmpty ? [.medium] : [.large])
        .presentationBackground(ev.paper)
        .onAppear { focus = spec.fields.first { $0.type != "select" }?.key }
    }

    private func submit() {
        if let missing = spec.fields.first(where: { $0.required == true && (values[$0.key] ?? "").trimmingCharacters(in: .whitespacesAndNewlines).isEmpty }) {
            problem = "\(missing.label) is needed."
            focus = missing.key
            announce(problem)
            return
        }
        guard !working else { return }
        working = true
        Task {
            let said = await onSubmit(values)
            working = false
            guard let said else { return }
            problem = said
            announce(said)
        }
    }

    @ViewBuilder private func fieldView(_ f: EvField) -> some View {
        VStack(alignment: .leading, spacing: EvSpace.xxxs) {
            HStack(spacing: 0) {
                Text(f.label).evFont(EvText.sm, weight: .semibold).foregroundStyle(ev.ink)
                if f.required != true { Text(" (optional)").evFont(EvText.sm).foregroundStyle(ev.muted) }
            }
            .accessibilityHidden(true)
            Group {
                if f.type == "select", let options = f.options {
                    Picker(f.label, selection: binding(f.key)) {
                        ForEach(options, id: \.value) { Text($0.label).tag($0.value) }
                    }
                    .pickerStyle(.segmented)
                } else {
                    TextField("", text: binding(f.key), axis: f.type == "textarea" ? .vertical : .horizontal)
                        .lineLimit(f.type == "textarea" ? 3...8 : 1...1)
                        .evFont(EvText.md)
                        .foregroundStyle(ev.ink)
                        .evKeyboard(f.type)
                        .autocorrectionDisabled(f.type == "email" || f.type == "tel")
                        .focused($focus, equals: f.key)
                        .padding(.horizontal, EvSpace.sm)
                        .padding(.vertical, EvSpace.xs)
                        .frame(minHeight: 44)
                        .background(ev.paper, in: RoundedRectangle(cornerRadius: EvRadius.control, style: .continuous))
                        .overlay {
                            RoundedRectangle(cornerRadius: EvRadius.control, style: .continuous)
                                .strokeBorder(focus == f.key ? ev.focus : ev.rule, lineWidth: focus == f.key ? 2 : 1)
                        }
                }
            }
            .accessibilityLabel(f.label + (f.required == true ? "" : ", optional"))
            .accessibilityHint(f.hint ?? "")
            if let hint = f.hint {
                Text(hint).evFont(EvText.xs).foregroundStyle(ev.muted).accessibilityHidden(true)
            }
        }
    }
}

/// A filter or skill chip (`.chip`).
struct EvChip: View {
    enum Look { case plain, selected, review, planned, open }
    let text: String
    var count: Int? = nil
    var look: Look = .plain
    let action: () -> Void
    @Environment(\.ev) private var ev

    var body: some View {
        let (fg, bg, ring, width): (Color, Color, Color, CGFloat) = switch look {
        case .plain: (ev.ink2, ev.paper2, ev.rule, 1)
        case .selected: (ev.accentSoftInk, ev.accentSoft, .clear, 0)
        case .review: (ev.warn, .clear, ev.warn, 1)
        case .planned: (ev.muted, .clear, ev.muted, 1)
        case .open: (ev.ink2, ev.paper2, ev.accent, 2)
        }
        Button(action: action) {
            HStack(spacing: EvSpace.xs) {
                Text(text).evFont(EvText.sm, weight: .semibold)
                if let count {
                    Text("\(count)").evFont(EvText.sm, weight: .medium).foregroundStyle(look == .selected ? fg : ev.muted).monospacedDigit()
                }
            }
            .foregroundStyle(fg)
            .padding(.horizontal, EvSpace.sm)
            .frame(minHeight: 36)
            .background(bg, in: Capsule())
            .overlay { if width > 0 { Capsule().strokeBorder(ring, lineWidth: width) } }
            .contentShape(Capsule())
        }
        .buttonStyle(.plain)
    }
}

extension View {
    /// The keyboard for a field's type, on iPhone.
    @ViewBuilder func evKeyboard(_ type: String?) -> some View {
        #if os(iOS)
        self.keyboardType(type == "email" ? .emailAddress : type == "tel" ? .phonePad : .default)
            .textInputAutocapitalization(type == "email" ? .never : .sentences)
        #else
        self
        #endif
    }
}

import SwiftUI
import EleveCore
import EleveEngine
import EleveUI

/// The resume and letter are paper: always light, in Helvetica, as the files are.
private enum Paper {
    static let ink = Color(red: 0.08, green: 0.08, blue: 0.08)
    static let muted = Color(red: 0.36, green: 0.36, blue: 0.36)
    static let rule = Color(red: 0.82, green: 0.82, blue: 0.82)
    static let highlight = Color(red: 0.86, green: 0.85, blue: 0.93)

    static func font(_ size: CGFloat, bold: Bool = false) -> Font {
        .custom(bold ? "Helvetica-Bold" : "Helvetica", size: size, relativeTo: .body)
    }
}

/// What a tap on the paper opens.
enum PaperEdit: Identifiable {
    case line(owner: PacketView.Owner, line: PacketView.Line, index: Int)
    case add(owner: PacketView.Owner)
    case headline(PacketView.Variant)
    case summary(PacketView.Variant)
    case block(PacketView.Block, index: Int, count: Int)

    var id: String {
        switch self {
        case .line(let owner, let line, _): "line-\(owner.id)-\(line.id)"
        case .add(let owner): "add-\(owner.id)"
        case .headline: "headline"
        case .summary: "summary"
        case .block(let block, _, _): "block-\(block.id)"
        }
    }
}

/// A line shortened for an undo label.
private func short(_ text: String) -> String {
    text.count > 48 ? String(text.prefix(46)).trimmingCharacters(in: .whitespaces) + "…" : text
}

// MARK: Resume

/// The resume as a document you edit in place. Tap a line to see the other
/// lines from the same role, ranked for this job, or to reword, move or remove
/// it. As the web app's ResumeEditor.
struct ResumeEditorView: View {
    let editor: PacketView.Editor
    let model: PacketModel
    @Environment(AppStore.self) private var store
    @State private var editing: PaperEdit?

    var body: some View {
        let roles = editor.owners.filter { $0.kind == "role" }
        let projects = editor.owners.filter { $0.kind == "project" }
        VStack(alignment: .leading, spacing: 4) {
            if !editor.name.isEmpty { Text(editor.name).font(Paper.font(22, bold: true)) }
            tappable("Headline", selected: false) { editing = .headline(editor.headline) } content: {
                Text(editor.headline.text.isEmpty ? "Add a headline" : editor.headline.text)
                    .font(Paper.font(15))
                    .foregroundStyle(editor.headline.text.isEmpty ? Paper.muted : Paper.ink)
            }
            if !editor.contact.isEmpty { Text(editor.contact).font(Paper.font(12)).foregroundStyle(Paper.muted) }

            heading("Summary")
            tappable("Summary", selected: false) { editing = .summary(editor.summary) } content: {
                Text(editor.summary.text.isEmpty ? "Add a summary" : editor.summary.text)
                    .font(Paper.font(13))
                    .foregroundStyle(editor.summary.text.isEmpty ? Paper.muted : Paper.ink)
            }

            if !roles.isEmpty {
                heading("Experience")
                owners(roles, kind: "role")
            }
            if !projects.isEmpty {
                heading("Projects")
                owners(projects, kind: "project")
            }
            if !editor.skills.isEmpty {
                heading("Skills")
                Text(editor.skills.joined(separator: " · ")).font(Paper.font(13))
            }
            if !editor.credentials.isEmpty {
                heading("Education and certifications")
                ForEach(editor.credentials, id: \.self) { Text($0).font(Paper.font(13)) }
            }
        }
        .foregroundStyle(Paper.ink)
        .padding(18)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Color.white, in: RoundedRectangle(cornerRadius: 16, style: .continuous))
        .shadow(color: .black.opacity(0.18), radius: 20, y: 18)
        .environment(\.colorScheme, .light)
        .sheet(item: $editing) { edit in
            EditSheet(edit: edit, model: model, title: model.view?.job.title ?? "")
                .environment(store)
        }
    }

    private func heading(_ text: String) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            Text(text.uppercased()).font(Paper.font(12, bold: true)).tracking(1)
            Paper.rule.frame(height: 1)
        }
        .padding(.top, 14)
        .padding(.bottom, 2)
        .accessibilityAddTraits(.isHeader)
    }

    @ViewBuilder
    private func owners(_ list: [PacketView.Owner], kind: String) -> some View {
        ForEach(list.filter(\.include)) { owner in
            VStack(alignment: .leading, spacing: 2) {
                HStack(alignment: .firstTextBaseline) {
                    Text(owner.title).font(Paper.font(14, bold: true))
                    Spacer(minLength: 8)
                    Button("Hide") { model.edit(store, "setIncluded", [.value(owner.id), false], label: "Hid \(owner.title.isEmpty ? "a \(kind)" : owner.title)") }
                        .font(.system(size: 12, weight: .semibold))
                        .foregroundStyle(Paper.muted)
                        .frame(minHeight: 32)
                        .accessibilityLabel("Hide \(owner.title)")
                }
                if !owner.subtitle.isEmpty { Text(owner.subtitle).font(Paper.font(12)).foregroundStyle(Paper.muted) }
                ForEach(Array(owner.bullets.enumerated()), id: \.element.id) { i, line in
                    tappable("Line", selected: false) { editing = .line(owner: owner, line: line, index: i) } content: {
                        HStack(alignment: .firstTextBaseline, spacing: 8) {
                            Text("•").font(Paper.font(13))
                            Text(line.text).font(Paper.font(13))
                        }
                    }
                }
                if !owner.add.isEmpty {
                    Button("+ Add a line (\(owner.add.count) more in your library)") { editing = .add(owner: owner) }
                        .font(.system(size: 12, weight: .semibold))
                        .foregroundStyle(Paper.muted)
                        .frame(minHeight: 36)
                        .padding(.leading, 14)
                }
            }
            .padding(.top, 8)
        }
        let hidden = list.filter { !$0.include }
        if !hidden.isEmpty {
            VStack(alignment: .leading, spacing: 4) {
                Text("Hidden").font(.system(size: 12, weight: .semibold)).foregroundStyle(Paper.muted)
                ForEach(hidden) { owner in
                    Button("Show \(owner.title)") { model.edit(store, "setIncluded", [.value(owner.id), true], label: "Showed \(owner.title)") }
                        .font(.system(size: 13, weight: .semibold))
                        .foregroundStyle(Paper.ink)
                        .frame(minHeight: 36)
                }
            }
            .padding(.top, 10)
        }
    }

    private func tappable<Content: View>(_ hint: String, selected: Bool, action: @escaping () -> Void, @ViewBuilder content: () -> Content) -> some View {
        Button(action: action) {
            content()
                .frame(maxWidth: .infinity, alignment: .leading)
                .padding(.vertical, 3)
                .padding(.horizontal, 6)
                .background(selected ? Paper.highlight : .clear, in: RoundedRectangle(cornerRadius: 6))
                .contentShape(Rectangle())
        }
        .buttonStyle(PaperLineStyle())
        .padding(.horizontal, -6)
        .accessibilityHint("Shows other lines and wordings, or reword, move or remove it")
    }
}

/// A line on the paper lights up while pressed.
private struct PaperLineStyle: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .background(configuration.isPressed ? Paper.highlight : .clear, in: RoundedRectangle(cornerRadius: 6))
    }
}

// MARK: Letter

/// The cover letter, edited in place: tap a paragraph to swap in another of
/// yours, reword, move or remove it. Labels show where each came from; they
/// aren't in the files.
struct LetterEditorView: View {
    let letter: PacketView.Letter
    let model: PacketModel
    @Environment(AppStore.self) private var store
    @State private var editing: PaperEdit?

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            Text("Cover letter").displayFont(size: 28).accessibilityAddTraits(.isHeader)
            Text("Tap a paragraph to swap in another of yours, reword, move or remove it.")
                .scaledFont(size: 14).foregroundStyle(Theme.muted)
            VStack(alignment: .leading, spacing: 14) {
                if !letter.greeting.isEmpty { Text(letter.greeting).font(Paper.font(14)) }
                ForEach(Array(letter.blocks.enumerated()), id: \.element.id) { i, block in
                    Button { editing = .block(block, index: i, count: letter.blocks.count) } label: {
                        VStack(alignment: .leading, spacing: 4) {
                            Text(block.source)
                                .font(.system(size: 11, weight: .semibold))
                                .foregroundStyle(Paper.ink)
                                .padding(.horizontal, 8).padding(.vertical, 2)
                                .background(Color(red: 0.81, green: 0.9, blue: 0.95), in: Capsule())
                            Text(block.text).font(Paper.font(14)).multilineTextAlignment(.leading)
                        }
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .padding(6)
                        .contentShape(Rectangle())
                    }
                    .buttonStyle(PaperLineStyle())
                    .padding(.horizontal, -6)
                    .accessibilityHint("Swap, reword, move or remove this paragraph")
                }
                let close = [letter.signoff, letter.name].filter { !$0.isEmpty }.joined(separator: "\n")
                if !close.isEmpty { Text(close).font(Paper.font(14)) }
            }
            .foregroundStyle(Paper.ink)
            .padding(18)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(Color.white, in: RoundedRectangle(cornerRadius: 16, style: .continuous))
            .shadow(color: .black.opacity(0.18), radius: 20, y: 18)
            .environment(\.colorScheme, .light)
        }
        .sheet(item: $editing) { edit in
            EditSheet(edit: edit, model: model, title: model.view?.job.title ?? "")
                .environment(store)
        }
    }
}

// MARK: Edit sheet

/// Options for one line, headline, summary or paragraph: other lines from the
/// library ranked for this job, your own wording, move and remove.
private struct EditSheet: View {
    let edit: PaperEdit
    let model: PacketModel
    let title: String
    @Environment(AppStore.self) private var store
    @Environment(\.dismiss) private var dismiss
    @State private var text = ""

    var body: some View {
        NavigationStack {
            List {
                if let current {
                    Section {
                        TextEditor(text: $text)
                            .scaledFont(size: 16)
                            .frame(minHeight: 110)
                            .accessibilityLabel("Your wording")
                        Button("Use this wording") { apply(saveWording()) }
                            .disabled(text.trimmingCharacters(in: .whitespacesAndNewlines) == current.trimmingCharacters(in: .whitespacesAndNewlines))
                        if let keep {
                            Button(keep.label) {
                                model.keepInLibrary(store, keep.kind, text: text.trimmingCharacters(in: .whitespacesAndNewlines), sourceID: keep.source)
                                dismiss()
                            }
                            .disabled(text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
                        }
                    } header: {
                        Text("Reword it")
                    } footer: {
                        Text("Your own wording stays with this packet. Nothing is added to your library unless you keep it.")
                    }
                }
                if !choices.isEmpty {
                    Section(choiceTitle) {
                        ForEach(choices) { choice in
                            Button { apply(pick(choice)) } label: {
                                VStack(alignment: .leading, spacing: 4) {
                                    Text(choice.text).scaledFont(size: 15).foregroundStyle(Theme.text)
                                    if !choice.why.isEmpty { Text(choice.why).scaledFont(size: 12).foregroundStyle(Theme.muted) }
                                }
                                .padding(.vertical, 2)
                            }
                            .accessibilityHint(isAdd ? "Adds this line" : "Uses this in place of the current one")
                        }
                    }
                } else if isAdd {
                    Text("Every line from here is already on the resume.").foregroundStyle(Theme.muted)
                }
                if let arrange {
                    Section {
                        if let up = arrange.up { Button("Move up", systemImage: "arrow.up") { apply(up) } }
                        if let down = arrange.down { Button("Move down", systemImage: "arrow.down") { apply(down) } }
                        Button("Remove", systemImage: "trash", role: .destructive) { apply(arrange.remove) }
                    }
                }
            }
            .scrollContentBackground(.hidden)
            .background(Theme.bg)
            .navigationTitle(navTitle)
            .keyboardDoneButton()
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Close") { dismiss() } }
            }
        }
        .tint(Theme.accent)
        .presentationDetents([.medium, .large])
        .onAppear { text = current ?? "" }
    }

    private typealias Op = (name: String, args: [EngineArg], label: String)

    private func apply(_ op: Op) {
        model.edit(store, op.name, op.args, label: op.label)
        dismiss()
    }

    private var isAdd: Bool { if case .add = edit { true } else { false } }

    private var navTitle: String {
        switch edit {
        case .line: "This line"
        case .add: "Add a line"
        case .headline: "Headline"
        case .summary: "Summary"
        case .block: "This paragraph"
        }
    }

    private var current: String? {
        switch edit {
        case .line(_, let line, _): line.text
        case .add: nil
        case .headline(let v), .summary(let v): v.text
        case .block(let block, _, _): block.text
        }
    }

    private var choices: [PacketView.Choice] {
        switch edit {
        case .line(_, let line, _): line.choices
        case .add(let owner): owner.add
        case .headline(let v), .summary(let v): v.choices
        case .block(let block, _, _): block.choices
        }
    }

    private var choiceTitle: String {
        switch edit {
        case .line(let owner, _, _): "Other wordings and lines from this \(owner.kind)"
        case .add(let owner): "Lines from this \(owner.kind)"
        case .headline: "Your other headlines"
        case .summary: "Your other summaries"
        case .block: "Your other paragraphs"
        }
    }

    private var keep: (label: String, kind: KeepKind, source: String?)? {
        switch edit {
        case .line(_, let line, _):
            guard let source = line.sourceId else { return nil }
            return ("Also keep this wording in my library", .line, source)
        case .headline: return ("Keep in my headlines", .headline, nil)
        case .summary: return ("Keep in my summaries", .summary, nil)
        default: return nil
        }
    }

    private func pick(_ choice: PacketView.Choice) -> Op {
        switch edit {
        case .line(let owner, let line, _):
            ("replaceBullet", [.value(owner.id), .value(line.id), .value(choice)], "Swapped “\(short(line.text))”")
        case .add(let owner):
            ("addBullet", [.value(owner.id), .value(choice)], "Added “\(short(choice.text))”")
        case .headline:
            ("setHeadline", [.value(choice.text)], "Changed the headline")
        case .summary:
            ("setSummary", [.value(choice.text)], "Changed the summary")
        case .block(let block, _, _):
            ("replaceLetterBlock", [.value(block.id), .value(choice)], "Swapped a paragraph")
        }
    }

    private func saveWording() -> Op {
        switch edit {
        case .line(let owner, let line, _): ("editBullet", [.value(owner.id), .value(line.id), .value(text)], "Reworded a line")
        case .headline: ("setHeadline", [.value(text)], "Reworded the headline")
        case .summary: ("setSummary", [.value(text)], "Reworded the summary")
        case .block(let block, _, _): ("editLetterBlock", [.value(block.id), .value(text)], "Reworded a paragraph")
        case .add: ("", [], "")
        }
    }

    private var arrange: (up: Op?, down: Op?, remove: Op)? {
        switch edit {
        case .line(let owner, let line, let i):
            let ids: [EngineArg] = [.value(owner.id), .value(line.id)]
            var up: Op?
            var down: Op?
            if i > 0 { up = ("moveBullet", ids + [.value(-1)], "Moved a line up") }
            if i < owner.bullets.count - 1 { down = ("moveBullet", ids + [.value(1)], "Moved a line down") }
            let remove: Op = ("removeBullet", ids, "Removed “\(short(line.text))”")
            return (up, down, remove)
        case .block(let block, let i, let n):
            let ids: [EngineArg] = [.value(block.id)]
            var up: Op?
            var down: Op?
            if i > 0 { up = ("moveLetterBlock", ids + [.value(-1)], "Moved a paragraph up") }
            if i < n - 1 { down = ("moveLetterBlock", ids + [.value(1)], "Moved a paragraph down") }
            let remove: Op = ("removeLetterBlock", ids, "Removed a paragraph")
            return (up, down, remove)
        default:
            return nil
        }
    }
}

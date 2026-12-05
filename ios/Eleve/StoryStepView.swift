import SwiftUI
import EleveCore
import EleveUI

/// Step 3: a few quick questions about what the job asks for and the library
/// doesn't show yet. One question at a time; skip any.
struct StoryStepView: View {
    let id: String
    let act: Act
    let next: () -> Void
    @Environment(AppStore.self) private var store
    @State private var story: StoryView?

    var body: some View {
        Group {
            if let story {
                if let q = story.questions.first {
                    QuestionScreen(id: id, question: q, story: story, act: act, next: next)
                        .id(q.id)
                        .transition(.asymmetric(insertion: .move(edge: .trailing), removal: .move(edge: .leading)).combined(with: .opacity))
                } else {
                    ReadyScreen(id: id, story: story, act: act, next: next)
                }
            } else {
                ProgressView().frame(maxWidth: .infinity, maxHeight: .infinity)
            }
        }
        .animation(.snappy, value: story?.questions.first?.id)
        .task(id: store.revision) { story = try? await store.storyView(id) }
    }
}

private struct QuestionScreen: View {
    let id: String
    let question: Question
    let story: StoryView
    let act: Act
    let next: () -> Void
    @Environment(AppStore.self) private var store

    private enum Choice: Hashable { case suggestion(String), new }
    @State private var choice: Choice?
    @State private var text = ""
    @State private var targetKey = ""
    @State private var save = true
    @State private var help = ExampleHelp.empty
    @State private var duplicateOK = false
    @State private var busy = false
    @FocusState private var writing: Bool

    private var target: ExampleTarget? { story.targets.first { $0.key == targetKey } ?? story.targets.first }
    private var blockedByDuplicate: Bool { help.similar != nil && !duplicateOK }
    private var canSubmit: Bool {
        switch choice {
        case .suggestion: true
        case .new: help.words >= 4 && !blockedByDuplicate
        case nil: false
        }
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                HStack(alignment: .bottom) {
                    VStack(alignment: .leading, spacing: 4) {
                        Text("Build your story").font(.system(size: 26, weight: .bold)).tracking(-0.4).accessibilityAddTraits(.isHeader)
                        Text("Question \(story.questionNumber) of \(story.total)").font(.system(size: 15)).foregroundStyle(Theme.muted)
                    }
                    Spacer()
                    dots
                }
                card
                Text(story.questions.count > 1
                     ? "\(story.questions.count - 1) more after this. Skip any you like, or build your resume whenever you're ready."
                     : "This is the last one.")
                    .font(.system(size: 14))
                    .foregroundStyle(Theme.muted)
                SkippedList(id: id, skipped: story.skipped, act: act)
            }
            .padding(Theme.pagePadding)
        }
        .scrollDismissesKeyboard(.interactively)
        .onAppear {
            guard choice == nil else { return }
            choice = question.suggestions.first.map { .suggestion($0.id) } ?? .new
            targetKey = story.targets.first?.key ?? "loose"
        }
        .task(id: text) {
            try? await Task.sleep(for: .milliseconds(250))
            guard !Task.isCancelled else { return }
            help = (try? await store.exampleHelp(text, skills: question.skills)) ?? .empty
        }
        .bottomAction {
            Button(choice == .new ? "Add this example" : "Use this and continue") { submit() }
                .buttonStyle(.elevePrimary)
                .disabled(!canSubmit || busy)
            Button("Build my resume now", action: next)
                .font(.system(size: 15))
                .frame(minHeight: 36)
        }
    }

    private var dots: some View {
        let count = min(story.total, 8)
        let current = min(story.questionNumber, count) - 1
        return HStack(spacing: 5) {
            ForEach(0..<count, id: \.self) { i in
                Capsule().fill(i == current ? Theme.accent : Theme.border).frame(width: i == current ? 18 : 6, height: 6)
            }
        }
        .padding(.bottom, 6)
        .accessibilityHidden(true)
    }

    private var card: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack {
                KindTag(kind: question.kind)
                Spacer()
                Button("Skip") { act { try await store.skipRequirement(id, question.requirementId) } }
                    .font(.system(size: 15))
                    .frame(minHeight: 44)
                    .accessibilityHint("Skips this question for now")
            }
            Text(question.prompt).font(.system(size: 17, weight: .semibold)).fixedSize(horizontal: false, vertical: true)
            Text(question.hint).font(.system(size: 15)).foregroundStyle(Theme.muted)

            if !question.suggestions.isEmpty {
                SectionLabel("From your career library").padding(.top, 4)
                ForEach(question.suggestions) { s in
                    option(selected: choice == .suggestion(s.id)) {
                        choice = .suggestion(s.id)
                        writing = false
                    } label: {
                        VStack(alignment: .leading, spacing: 4) {
                            Text(s.text).font(.system(size: 15))
                            Text("\(s.where) · \(s.reason)").font(.system(size: 13)).foregroundStyle(Theme.muted)
                        }
                    }
                }
            }
            option(selected: choice == .new) {
                choice = .new
                writing = true
            } label: {
                Label("Write a new example", systemImage: "plus")
                    .font(.system(size: 15, weight: .semibold))
                    .foregroundStyle(Theme.accent)
            }
            if choice == .new { newExample }
        }
        .card()
    }

    private func option<L: View>(selected: Bool, action: @escaping () -> Void, @ViewBuilder label: () -> L) -> some View {
        Button(action: action) {
            label()
                .frame(maxWidth: .infinity, minHeight: 24, alignment: .leading)
                .padding(12)
                .background(selected ? Theme.accentSoft.opacity(0.5) : Theme.surface, in: RoundedRectangle(cornerRadius: 12, style: .continuous))
                .overlay(RoundedRectangle(cornerRadius: 12, style: .continuous).stroke(selected ? Theme.accent : Theme.border, lineWidth: 1.5))
        }
        .buttonStyle(.plain)
        .accessibilityAddTraits(selected ? .isSelected : [])
    }

    @ViewBuilder private var newExample: some View {
        VStack(alignment: .leading, spacing: 10) {
            Text("What did you do, and what changed because of it?").font(.system(size: 13)).foregroundStyle(Theme.muted)
            TextField("e.g. Set up automated deployments for 6 services, cutting release time from a day to 20 minutes.", text: $text, axis: .vertical)
                .lineLimit(3...8)
                .focused($writing)
                .font(.system(size: 15))
                .padding(10)
                .overlay(RoundedRectangle(cornerRadius: 12, style: .continuous).stroke(Theme.border, lineWidth: 1))
                .onChange(of: text) { duplicateOK = false }
                .accessibilityLabel("Your example")
            if help.words >= 6 && !help.hasNumber {
                Text("Tip: a number makes it stronger, if you have one (how many, how much, how fast).")
                    .font(.system(size: 13)).foregroundStyle(Theme.muted)
            }
            if !help.mentioned.isEmpty {
                Text("This mentions \(help.mentioned.joined(separator: ", ")).").font(.system(size: 13)).foregroundStyle(Theme.good)
            }
            if let similar = help.similar, !duplicateOK {
                VStack(alignment: .leading, spacing: 6) {
                    Text("This looks like something already in your library:").font(.system(size: 14))
                    Text("“\(similar.text)”").font(.system(size: 14)).italic()
                    HStack(spacing: 16) {
                        Button("Use that one") { confirm(similar.id) }
                        Button("Mine is different") { duplicateOK = true }
                    }
                    .font(.system(size: 14, weight: .semibold))
                }
                .padding(10)
                .frame(maxWidth: .infinity, alignment: .leading)
                .background(Theme.warnSoft, in: RoundedRectangle(cornerRadius: 10, style: .continuous))
            }
            Picker("Where did you do this?", selection: $targetKey) {
                ForEach(story.targets) { Text($0.label).tag($0.key) }
            }
            .pickerStyle(.menu)
            .font(.system(size: 14))
            Toggle("Save to my career library for next time", isOn: $save)
                .font(.system(size: 14))
                .tint(Theme.accent)
        }
    }

    private func confirm(_ evidence: String) {
        busy = true
        act {
            defer { busy = false }
            try await store.confirmEvidence(id, requirement: question.requirementId, evidence: evidence)
        }
    }

    private func submit() {
        switch choice {
        case .suggestion(let evidence): confirm(evidence)
        case .new:
            guard let target else { return }
            busy = true
            let (text, save, skills) = (text, save, help.mentioned)
            act {
                defer { busy = false }
                try await store.answerWithNew(id, requirement: question.requirementId, text: text, target: target.target, saveToLibrary: save, skills: skills)
            }
        case nil: break
        }
    }
}

private struct ReadyScreen: View {
    let id: String
    let story: StoryView
    let act: Act
    let next: () -> Void

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                VStack(alignment: .leading, spacing: 10) {
                    Image(systemName: "checkmark.circle.fill").font(.system(size: 34)).foregroundStyle(Theme.good)
                    Text("Your story is ready").font(.system(size: 22, weight: .bold)).accessibilityAddTraits(.isHeader)
                    Text("\(story.strong) of \(story.requirements) requirements are now backed by examples from your experience."
                         + (story.answered > 0 ? " You confirmed or added examples for \(story.answered)." : "")
                         + " Next, we'll put your resume together and polish it section by section.")
                        .font(.system(size: 16))
                        .foregroundStyle(Theme.muted)
                }
                .card()
                SkippedList(id: id, skipped: story.skipped, act: act)
            }
            .padding(Theme.pagePadding)
        }
        .bottomAction {
            Button("Build my resume", action: next).buttonStyle(.elevePrimary)
        }
    }
}

private struct SkippedList: View {
    let id: String
    let skipped: [StoryView.Skipped]
    let act: Act
    @Environment(AppStore.self) private var store

    var body: some View {
        if !skipped.isEmpty {
            DisclosureGroup("\(skipped.count) skipped requirement\(skipped.count == 1 ? "" : "s")") {
                VStack(spacing: 8) {
                    ForEach(skipped) { item in
                        HStack(alignment: .top) {
                            Text(item.text).font(.system(size: 14))
                            Spacer()
                            Button("Answer now") { act { try await store.unskipRequirement(id, item.id) } }
                                .font(.system(size: 14, weight: .semibold))
                        }
                        .padding(10)
                        .background(Theme.surface2, in: RoundedRectangle(cornerRadius: 10, style: .continuous))
                    }
                }
                .padding(.top, 8)
            }
            .font(.system(size: 15))
            .foregroundStyle(Theme.text)
            .tint(Theme.muted)
        }
    }
}

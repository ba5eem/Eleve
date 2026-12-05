import SwiftUI
import EleveCore
import EleveEngine
import EleveUI

/// Step 4: polish the tailored resume one section at a time, with advice and
/// an "Improve this section" suggestion that only uses the career library.
struct RefineStepView: View {
    let id: String
    let act: Act
    let next: () -> Void
    @Environment(AppStore.self) private var store
    @State private var view: ResumeView?
    @State private var proposal: Proposal?
    @State private var nothingToImprove = false
    @State private var confirmRebuild = false

    struct Proposal: Equatable {
        let section: ResumeSection
        let improvement: Improvement
        let draft: RawJSON
    }

    var body: some View {
        Group {
            if let view {
                content(view)
            } else {
                ProgressView().frame(maxWidth: .infinity, maxHeight: .infinity)
            }
        }
        .task(id: store.revision) { view = try? await store.resumeView(id) }
    }

    private func content(_ view: ResumeView) -> some View {
        ScrollViewReader { scroll in
            ScrollView {
                VStack(alignment: .leading, spacing: 14) {
                    Text("Refine your resume").font(.system(size: 26, weight: .bold)).tracking(-0.4).accessibilityAddTraits(.isHeader).id("top")
                    tabs(view)
                    editor(view)
                    if let proposal, proposal.section == view.section {
                        ProposalCard(proposal: proposal) {
                            let label = "Improved \(view.section.label.lowercased())"
                            act { try await store.applyDraft(id, proposal.draft, label: label) }
                            self.proposal = nil
                        } keep: {
                            self.proposal = nil
                        }
                    } else {
                        AdviceCard(advice: view.advice)
                        Button("Improve this section") { improve(view.section) }
                            .buttonStyle(.eleveSoft)
                    }
                    Button("Rebuild from my library") { confirmRebuild = true }
                        .font(.system(size: 15))
                        .foregroundStyle(Theme.muted)
                        .frame(maxWidth: .infinity, minHeight: 44)
                }
                .padding(Theme.pagePadding)
            }
            .scrollDismissesKeyboard(.interactively)
            .onChange(of: view.section) { withAnimation { scroll.scrollTo("top", anchor: .top) } }
        }
        .bottomAction {
            Button(view.nextSection.map { "Next: \($0.label)" } ?? "Review my resume") {
                let section = view.nextSection ?? view.section
                proposal = nil
                act {
                    try await store.goSection(id, section, markDone: true)
                    if view.nextSection == nil { next() }
                }
            }
            .buttonStyle(.elevePrimary)
        }
        .alert("Nothing to improve here", isPresented: $nothingToImprove) {
            Button("OK", role: .cancel) {}
        } message: {
            Text("This section already makes good use of your library. To strengthen it, add examples in Build your story.")
        }
        .confirmationDialog("Rebuild this resume from your career library?", isPresented: $confirmRebuild, titleVisibility: .visible) {
            Button("Rebuild", role: .destructive) { act { try await store.rebuildDraft(id) } }
        } message: {
            Text("Your edits on this application will be replaced.")
        }
    }

    private func tabs(_ view: ResumeView) -> some View {
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: 6) {
                ForEach(view.sections, id: \.self) { section in
                    let current = section == view.section
                    let done = view.reviewed.contains(section)
                    Button {
                        proposal = nil
                        act { try await store.goSection(id, section, markDone: false) }
                    } label: {
                        Text((done && !current ? "✓ " : "") + section.label)
                            .font(.system(size: 14, weight: current ? .semibold : .regular))
                            .foregroundStyle(current ? Theme.bg : done ? Theme.accentText : Theme.text)
                            .padding(.horizontal, 12)
                            .frame(height: 36)
                            .background(current ? Theme.text : done ? Theme.accentSoft : Theme.surface, in: Capsule())
                            .overlay { if !current && !done { Capsule().stroke(Theme.border, lineWidth: 1) } }
                    }
                    .buttonStyle(.plain)
                    .accessibilityAddTraits(current ? .isSelected : [])
                }
            }
        }
        .scrollClipDisabled()
    }

    @ViewBuilder private func editor(_ view: ResumeView) -> some View {
        switch view.section {
        case .summary: SummaryEditor(id: id, view: view, act: act)
        case .experience: ExperienceEditor(id: id, view: view, act: act)
        case .skills: SkillsEditor(id: id, view: view, act: act)
        case .projects: ProjectsEditor(id: id, view: view, act: act)
        case .education: EducationEditor(id: id, view: view, act: act)
        }
    }

    private func improve(_ section: ResumeSection) {
        act {
            if let (imp, draft) = try await store.suggestImprovement(id, section) {
                withAnimation(.snappy) { proposal = Proposal(section: section, improvement: imp, draft: draft) }
            } else {
                nothingToImprove = true
            }
        }
    }
}

// MARK: Advice and proposals

private struct AdviceCard: View {
    let advice: ResumeView.Advice

    var body: some View {
        if !advice.strengths.isEmpty || !advice.suggestions.isEmpty || !advice.requirements.isEmpty {
            VStack(alignment: .leading, spacing: 10) {
                group("Working well", advice.strengths, mark: "✓", color: Theme.good)
                group("Could help", advice.suggestions, mark: "→", color: Theme.warn)
                group("Not fully covered yet", advice.requirements, mark: "•", color: Theme.muted)
            }
            .card()
        }
    }

    @ViewBuilder private func group(_ title: String, _ items: [String], mark: String, color: Color) -> some View {
        if !items.isEmpty {
            Text(title.uppercased()).font(.system(size: 13, weight: .semibold)).tracking(0.5).foregroundStyle(color).accessibilityAddTraits(.isHeader)
            ForEach(items, id: \.self) { item in
                HStack(alignment: .firstTextBaseline, spacing: 8) {
                    Text(mark).foregroundStyle(color).accessibilityHidden(true)
                    Text(item)
                }
                .font(.system(size: 15))
            }
        }
    }
}

private struct ProposalCard: View {
    let proposal: RefineStepView.Proposal
    let use: () -> Void
    let keep: () -> Void

    var body: some View {
        let imp = proposal.improvement
        VStack(alignment: .leading, spacing: 10) {
            if proposal.section == .summary, !imp.current.isEmpty {
                SectionLabel("Now")
                Text(imp.current).font(.system(size: 15)).foregroundStyle(Theme.muted)
            }
            Text("SUGGESTED · FIT \(Int(imp.before.alignment.rounded())) → \(Int(imp.after.alignment.rounded()))")
                .font(.system(size: 13, weight: .semibold)).tracking(0.5).foregroundStyle(Theme.good)
            Text(imp.preview)
                .font(.system(size: 15))
                .padding(12)
                .frame(maxWidth: .infinity, alignment: .leading)
                .background(Theme.goodSoft, in: RoundedRectangle(cornerRadius: 10, style: .continuous))
            if Int(imp.after.readiness.rounded()) != Int(imp.before.readiness.rounded()) {
                Text("Readiness \(Int(imp.before.readiness.rounded())) → \(Int(imp.after.readiness.rounded()))").font(.system(size: 13)).foregroundStyle(Theme.muted)
            }
            Text("Only uses what's already in your career library. You can edit it afterwards.").font(.system(size: 13)).foregroundStyle(Theme.muted)
            HStack(spacing: 8) {
                Button("Use this", action: use)
                    .font(.system(size: 16, weight: .semibold))
                    .frame(maxWidth: .infinity, minHeight: 48)
                    .foregroundStyle(.white)
                    .background(Theme.good, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
                Button("Keep mine", action: keep)
                    .font(.system(size: 16))
                    .frame(maxWidth: .infinity, minHeight: 48)
                    .foregroundStyle(Theme.text)
                    .overlay(RoundedRectangle(cornerRadius: 14, style: .continuous).stroke(Theme.border, lineWidth: 1))
            }
            .buttonStyle(.plain)
        }
        .card()
        .transition(.opacity.combined(with: .move(edge: .bottom)))
    }
}

// MARK: Section editors

private struct SummaryEditor: View {
    let id: String
    let view: ResumeView
    let act: Act
    @Environment(AppStore.self) private var store

    var body: some View {
        let draft = view.draft
        VStack(alignment: .leading, spacing: 10) {
            SectionLabel("Headline")
            DebouncedField(value: draft.headline, placeholder: "e.g. Senior Software Engineer") { text in
                act { try await store.editDraft(id, [.set(["headline"], value: .string(text))]) }
            }
            .font(.system(size: 16, weight: .semibold))
            if !view.jobTitle.isEmpty, draft.headline.trimmingCharacters(in: .whitespaces).lowercased() != view.jobTitle.trimmingCharacters(in: .whitespaces).lowercased() {
                (Text("Applying as \(view.jobTitle)? ") + Text("Use the job title").foregroundStyle(Theme.accent) + Text(" only if it honestly describes you."))
                    .font(.system(size: 13))
                    .foregroundStyle(Theme.muted)
                    .onTapGesture { act { try await store.editDraft(id, [.set(["headline"], value: .string(view.jobTitle))]) } }
                    .accessibilityAddTraits(.isButton)
            }
            Divider()
            SectionLabel("Summary")
            DebouncedField(value: draft.summary, placeholder: "Two or three sentences: who you are, your experience, and what you're strongest at.", axis: .vertical, lines: 4...12) { text in
                act { try await store.editDraft(id, [.set(["summary"], value: .string(text))]) }
            }
            .font(.system(size: 15))
        }
        .card()
        if !view.alternatives.isEmpty {
            DisclosureGroup("Other versions you can use") {
                VStack(spacing: 8) {
                    ForEach(view.alternatives, id: \.text) { alt in
                        VStack(alignment: .leading, spacing: 6) {
                            Text(alt.label).font(.system(size: 12)).foregroundStyle(Theme.muted)
                            Text(alt.text).font(.system(size: 14))
                            Button("Use this") { act { try await store.editDraft(id, [.set(["summary"], value: .string(alt.text))]) } }
                                .font(.system(size: 14, weight: .semibold))
                        }
                        .card(padding: 12)
                    }
                }
                .padding(.top, 8)
            }
            .font(.system(size: 15))
            .tint(Theme.accent)
        }
    }
}

private struct ExperienceEditor: View {
    let id: String
    let view: ResumeView
    let act: Act
    @Environment(AppStore.self) private var store

    var body: some View {
        if view.draft.roles.isEmpty {
            Text("No roles in your career library yet. Add them from Career library, or use Build your story to add examples.")
                .font(.system(size: 15)).foregroundStyle(Theme.muted).card()
        }
        ForEach(Array(zip(view.draft.roles.indices, view.draft.roles)), id: \.1.roleId) { index, role in
            roleCard(index: index, role: role, info: view.roles.first { $0.roleId == role.roleId })
        }
    }

    private func roleCard(index: Int, role: Draft.Role, info: ResumeView.RoleInfo?) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack(alignment: .top) {
                VStack(alignment: .leading, spacing: 2) {
                    Text(info?.label ?? role.title).font(.system(size: 16, weight: .semibold))
                    if let dates = info?.dates, !dates.isEmpty { Text(dates).font(.system(size: 13)).foregroundStyle(Theme.muted) }
                }
                Spacer()
                Toggle("Include", isOn: Binding(get: { role.include }, set: { on in
                    act { try await store.editDraft(id, [.set(["roles", .index(index), "include"], value: .bool(on))]) }
                }))
                .labelsHidden()
                .tint(Theme.accent)
                .accessibilityLabel("Include \(info?.label ?? role.title)")
            }
            if role.include {
                ForEach(Array(role.bullets.enumerated()), id: \.element.id) { position, bullet in
                    bulletRow(index: index, role: role, bullet: bullet, position: position, info: info?.bullets.first { $0.id == bullet.id })
                }
                Button {
                    act { try await store.editDraft(id, [.pushBullet(["roles", .index(index), "bullets"], text: "", sourceId: nil)]) }
                } label: {
                    Label("Write a new bullet", systemImage: "plus").font(.system(size: 15))
                }
                .frame(minHeight: 36)
                if let info, !info.available.isEmpty {
                    DisclosureGroup(info.relevantCount > 0
                                    ? "\(info.relevantCount) more relevant achievement\(info.relevantCount == 1 ? "" : "s") from your library"
                                    : "\(info.available.count) other achievement\(info.available.count == 1 ? "" : "s") from this role") {
                        VStack(spacing: 8) {
                            ForEach(info.available) { a in
                                HStack(alignment: .top, spacing: 10) {
                                    VStack(alignment: .leading, spacing: 2) {
                                        Text(a.text).font(.system(size: 14))
                                        if !a.why.isEmpty { Text(a.why).font(.system(size: 12)).foregroundStyle(Theme.muted) }
                                    }
                                    Spacer()
                                    Button("Add") {
                                        act { try await store.editDraft(id, [.pushBullet(["roles", .index(index), "bullets"], text: a.text, sourceId: a.id)]) }
                                    }
                                    .font(.system(size: 14, weight: .semibold))
                                    .accessibilityLabel("Add: \(a.text)")
                                }
                                .padding(10)
                                .background(Theme.surface2, in: RoundedRectangle(cornerRadius: 10, style: .continuous))
                            }
                        }
                        .padding(.top, 8)
                    }
                    .font(.system(size: 14))
                    .tint(Theme.muted)
                }
            }
        }
        .card()
        .opacity(role.include ? 1 : 0.6)
    }

    private func bulletRow(index: Int, role: Draft.Role, bullet: Draft.Bullet, position: Int, info: ResumeView.RoleInfo.BulletInfo?) -> some View {
        let path: [DraftOp.PathKey] = ["roles", .index(index), "bullets", .id(bullet.id)]
        return HStack(alignment: .firstTextBaseline, spacing: 8) {
            Text("•").foregroundStyle(Theme.muted).accessibilityHidden(true)
            DebouncedField(value: bullet.text, placeholder: "What did you do, and what changed?", axis: .vertical, lines: 1...8) { text in
                act { try await store.editDraft(id, [.set(path + ["text"], value: .string(text))]) }
            }
            .font(.system(size: 15))
            .accessibilityLabel("Bullet \(position + 1)")
            Menu {
                Button("Move up", systemImage: "arrow.up") { act { try await store.editDraft(id, [.move(path, by: -1)]) } }
                    .disabled(position == 0)
                Button("Move down", systemImage: "arrow.down") { act { try await store.editDraft(id, [.move(path, by: 1)]) } }
                    .disabled(position == role.bullets.count - 1)
                if info?.canSaveWording == true, let source = bullet.sourceId {
                    Button("Save this wording to my library", systemImage: "books.vertical") {
                        act { try await store.saveWording(id, achievement: source, text: bullet.text) }
                    }
                }
                if info?.canSaveToLibrary == true {
                    Button("Save to my career library", systemImage: "square.and.arrow.down") {
                        act { try await store.saveBulletToLibrary(id, role: role.roleId, bullet: bullet.id) }
                    }
                }
                Button("Remove", systemImage: "trash", role: .destructive) { act { try await store.editDraft(id, [.remove(path)]) } }
            } label: {
                Image(systemName: "ellipsis").frame(width: 32, height: 32).contentShape(Rectangle())
            }
            .foregroundStyle(Theme.muted)
            .accessibilityLabel("Options for bullet \(position + 1)")
        }
    }
}

private struct SkillsEditor: View {
    let id: String
    let view: ResumeView
    let act: Act
    @Environment(AppStore.self) private var store
    @State private var input = ""

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            SectionLabel("Skills on this resume")
            Text("Green ones are skills the job asks for. Touch and hold a skill to move it earlier.").font(.system(size: 13)).foregroundStyle(Theme.muted)
            ChipFlow {
                ForEach(Array(view.draft.skills.enumerated()), id: \.element) { i, skill in
                    Chip(skill, kind: view.relevantSkills.contains(skill) ? .have : .role, removeLabel: "Remove \(skill)") {
                        act { try await store.editDraft(id, [.remove(["skills", .index(i)])]) }
                    }
                    .contextMenu {
                        if i > 0 { Button("Move earlier", systemImage: "arrow.left") { act { try await store.editDraft(id, [.move(["skills", .index(i)], by: -1)]) } } }
                        if i < view.draft.skills.count - 1 { Button("Move later", systemImage: "arrow.right") { act { try await store.editDraft(id, [.move(["skills", .index(i)], by: 1)]) } } }
                    }
                }
            }
            HStack(spacing: 8) {
                TextField("Add a skill you have", text: $input)
                    .submitLabel(.done)
                    .onSubmit(add)
                    .padding(.horizontal, 12)
                    .frame(minHeight: 44)
                    .overlay(RoundedRectangle(cornerRadius: 12, style: .continuous).stroke(Theme.border, lineWidth: 1))
                Button("Add", action: add)
                    .font(.system(size: 15, weight: .semibold))
                    .frame(minWidth: 56, minHeight: 44)
                    .disabled(input.trimmingCharacters(in: .whitespaces).isEmpty)
            }
            if !view.evidencedSkills.isEmpty {
                SectionLabel("You have experience with these").padding(.top, 4)
                ChipFlow {
                    ForEach(view.evidencedSkills, id: \.self) { skill in
                        Button { act { try await store.addSkill(id, skill) } } label: { Chip("+ \(skill)", kind: .required) }
                            .buttonStyle(.plain)
                    }
                }
            }
            if !view.otherSkills.isEmpty {
                DisclosureGroup("Other skills in your library (\(view.otherSkills.count))") {
                    ChipFlow {
                        ForEach(view.otherSkills, id: \.self) { skill in
                            Button { act { try await store.addSkill(id, skill) } } label: { Chip("+ \(skill)", kind: .optional) }
                                .buttonStyle(.plain)
                        }
                    }
                    .padding(.top, 8)
                }
                .font(.system(size: 14))
                .tint(Theme.muted)
            }
        }
        .card()
    }

    private func add() {
        let skill = input.trimmingCharacters(in: .whitespaces)
        guard !skill.isEmpty else { return }
        input = ""
        act { try await store.addSkill(id, skill) }
    }
}

private struct ProjectsEditor: View {
    let id: String
    let view: ResumeView
    let act: Act
    @Environment(AppStore.self) private var store

    var body: some View {
        if view.draft.projects.isEmpty {
            Text("No projects in your career library. That's fine: this section is optional. You can add projects from Career library.")
                .font(.system(size: 15)).foregroundStyle(Theme.muted).card()
        }
        ForEach(Array(zip(view.draft.projects.indices, view.draft.projects)), id: \.1.projectId) { index, project in
            VStack(alignment: .leading, spacing: 8) {
                Toggle(isOn: Binding(get: { project.include }, set: { on in
                    act { try await store.editDraft(id, [.set(["projects", .index(index), "include"], value: .bool(on))]) }
                })) {
                    Text(project.name).font(.system(size: 16, weight: .semibold))
                }
                .tint(Theme.accent)
                if project.include {
                    SectionLabel("One line about it")
                    DebouncedField(value: project.description, placeholder: "What it is and what it shows", axis: .vertical, lines: 1...5) { text in
                        act { try await store.editDraft(id, [.set(["projects", .index(index), "description"], value: .string(text))]) }
                    }
                    .font(.system(size: 15))
                }
            }
            .card()
            .opacity(project.include ? 1 : 0.7)
        }
    }
}

private struct EducationEditor: View {
    let id: String
    let view: ResumeView
    let act: Act
    @Environment(AppStore.self) private var store
    @State private var adding = false

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            if view.draft.credentials.isEmpty {
                Text("Nothing here yet. Add education or certifications if you have them.").font(.system(size: 15)).foregroundStyle(Theme.muted)
            }
            ForEach(view.draft.credentials) { c in
                Toggle(isOn: Binding(get: { c.include }, set: { on in
                    act { try await store.editDraft(id, [.set(["credentials", .id(c.id), "include"], value: .bool(on))]) }
                })) {
                    VStack(alignment: .leading, spacing: 2) {
                        Text(c.title).font(.system(size: 15, weight: .medium))
                        Text(([c.org, c.year].filter { !$0.isEmpty } + [c.kind == "education" ? "Education" : "Certification"]).joined(separator: " · "))
                            .font(.system(size: 13)).foregroundStyle(Theme.muted)
                    }
                }
                .tint(Theme.accent)
                .padding(10)
                .background(Theme.surface2, in: RoundedRectangle(cornerRadius: 10, style: .continuous))
            }
            Button { adding = true } label: {
                Label("Add education or a certification", systemImage: "plus").font(.system(size: 15))
            }
            .frame(minHeight: 44)
        }
        .card()
        .sheet(isPresented: $adding) { AddCredentialSheet(id: id, act: act) }
    }
}

private struct AddCredentialSheet: View {
    let id: String
    let act: Act
    @Environment(AppStore.self) private var store
    @Environment(\.dismiss) private var dismiss
    @State private var kind = "education"
    @State private var title = ""
    @State private var org = ""
    @State private var year = ""

    var body: some View {
        NavigationStack {
            Form {
                Picker("Type", selection: $kind) {
                    Text("Education").tag("education")
                    Text("Certification").tag("certification")
                }
                .pickerStyle(.segmented)
                TextField(kind == "education" ? "Degree or course" : "Certification", text: $title)
                TextField(kind == "education" ? "School" : "Issued by", text: $org)
                TextField("Year", text: $year).keyboardType(.numberPad)
                Section { } footer: { Text("Added to this resume and saved to your career library.") }
            }
            .navigationTitle("Add")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Add") {
                        let (kind, title, org, year) = (kind, title, org, year)
                        act { try await store.addCredential(id, kind: kind, title: title, org: org, year: year) }
                        dismiss()
                    }
                    .fontWeight(.semibold)
                    .disabled(title.trimmingCharacters(in: .whitespaces).isEmpty)
                }
            }
        }
        .presentationDetents([.medium])
    }
}

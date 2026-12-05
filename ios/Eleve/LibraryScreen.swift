import SwiftUI
import UniformTypeIdentifiers
import EleveCore
import EleveEngine
import EleveUI

/// The career library: work history kept once and reused for every
/// application. Edits here never change applications already made.
struct LibraryScreen: View {
    var startImport = false
    @Environment(AppStore.self) private var store
    @State private var view: LibraryView?
    @State private var importing = false
    @State private var roleForm: RoleFormItem?
    @State private var skill = ""
    @State private var confirm: Confirm?
    @State private var restoring = false
    @State private var pendingRestore: String?
    @State private var shareURL: URL?
    @State private var note: String?

    struct RoleFormItem: Identifiable {
        let role: LibraryView.Role?
        var id: String { role?.id ?? "new" }
    }

    struct Confirm: Identifiable {
        let title: String
        let message: String
        let action: @MainActor () async throws -> Void
        var id: String { title }
    }

    var body: some View {
        Group {
            if let view { content(view) } else { ProgressView().frame(maxWidth: .infinity, maxHeight: .infinity) }
        }
        .background(Theme.bg)
        .navigationTitle("Career library")
        .toolbar {
            ToolbarItem(placement: .primaryAction) {
                Button("Import", systemImage: "square.and.arrow.down") { importing = true }
            }
        }
        .task(id: store.revision) { view = try? await store.libraryView() }
        .onAppear { if startImport, !importing, view == nil { importing = true } }
        .sheet(isPresented: $importing) { ImportSheet { note = $0 } }
        .sheet(item: $roleForm) { RoleFormSheet(role: $0.role, act: act) }
        .sheet(item: $shareURL) { ShareSheet(url: $0).presentationDetents([.medium, .large]) }
        .confirmationDialog(confirm?.title ?? "", isPresented: Binding(get: { confirm != nil }, set: { if !$0 { confirm = nil } }), titleVisibility: .visible, presenting: confirm) { c in
            Button("Delete", role: .destructive) { act(c.action) }
        } message: { c in Text(c.message) }
        .fileImporter(isPresented: $restoring, allowedContentTypes: [.json]) { result in
            guard case .success(let url) = result else { return }
            let ok = url.startAccessingSecurityScopedResource()
            defer { if ok { url.stopAccessingSecurityScopedResource() } }
            if let text = try? String(contentsOf: url, encoding: .utf8) { pendingRestore = text } else { note = "That file couldn't be read." }
        }
        .confirmationDialog("Replace your career library with the one in this backup?", isPresented: Binding(get: { pendingRestore != nil }, set: { if !$0 { pendingRestore = nil } }), titleVisibility: .visible) {
            Button("Restore") {
                guard let text = pendingRestore else { return }
                act { note = try await store.restoreBackup(text) ?? "That file isn't an Elevé backup." }
            }
        } message: {
            Text("Applications in the backup are added alongside yours.")
        }
        .alert(note ?? "", isPresented: Binding(get: { note != nil }, set: { if !$0 { note = nil } })) {
            Button("OK", role: .cancel) {}
        }
    }

    private func act(_ work: @escaping @MainActor () async throws -> Void) {
        Task { do { try await work() } catch { note = String(describing: error) } }
    }

    private func content(_ view: LibraryView) -> some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 24) {
                Text(view.size.roles + view.size.achievements + view.size.skills > 0
                     ? "Your work history, kept in one place and reused for every application. \(plural(view.size.roles, "role")) · \(plural(view.size.achievements, "achievement")) · \(plural(view.size.skills, "skill"))"
                     : "Your work history, kept in one place and reused for every application.")
                    .font(.system(size: 15)).foregroundStyle(Theme.muted)
                if view.empty {
                    VStack(alignment: .leading, spacing: 10) {
                        Text("Start with a resume you already have").font(.system(size: 17, weight: .semibold))
                        Text("We'll read your roles, achievements, skills and education. The file is read on this iPhone and never uploaded.")
                            .font(.system(size: 15)).foregroundStyle(Theme.muted)
                        Button("Import my resume") { importing = true }.buttonStyle(.elevePrimary)
                        Button("Add a role myself") { roleForm = RoleFormItem(role: nil) }.buttonStyle(.eleveSoft)
                    }
                    .card()
                }
                contact(view.profile)
                experience(view)
                projects(view)
                if !view.loose.isEmpty {
                    section("Other achievements", hint: "Examples not linked to a role yet, such as volunteering or study.") {
                        AchievementList(items: view.loose, target: .loose, act: act).card()
                    }
                }
                skills(view)
                credentials(view)
                if !view.summaries.isEmpty || !view.headlines.isEmpty { saved(view) }
                backup
            }
            .padding(Theme.pagePadding)
        }
        .scrollDismissesKeyboard(.interactively)
    }

    // MARK: Sections

    private func section<C: View, A: View>(_ title: String, hint: String? = nil, @ViewBuilder action: () -> A = { EmptyView() }, @ViewBuilder content: () -> C) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack(alignment: .firstTextBaseline) {
                VStack(alignment: .leading, spacing: 2) {
                    Text(title).font(.system(size: 20, weight: .bold)).accessibilityAddTraits(.isHeader)
                    if let hint { Text(hint).font(.system(size: 14)).foregroundStyle(Theme.muted) }
                }
                Spacer()
                action()
            }
            content()
        }
    }

    private func contact(_ p: LibraryView.Profile) -> some View {
        section("Contact details", hint: "Shown at the top of every resume.") {
            VStack(alignment: .leading, spacing: 12) {
                Label {
                    Text("**Stored only on this iPhone.** Your contact details are never sent to us or anyone else. They only leave this device when you export or share a resume yourself.")
                } icon: { Image(systemName: "lock.fill").foregroundStyle(Theme.good) }
                .font(.system(size: 13))
                .padding(10)
                .background(Theme.goodSoft, in: RoundedRectangle(cornerRadius: 10, style: .continuous))
                field("Full name", p.name, key: "name", content: .name)
                field("Email", p.email, key: "email", content: .emailAddress, keyboard: .emailAddress)
                field("Phone", p.phone, key: "phone", content: .telephoneNumber, keyboard: .phonePad)
                field("Location", p.location, key: "location", placeholder: "City, Country or Remote")
                VStack(alignment: .leading, spacing: 4) {
                    Text("Links (one per line)").font(.system(size: 13)).foregroundStyle(Theme.muted)
                    DebouncedField(value: p.links.joined(separator: "\n"), placeholder: "linkedin.com/in/you", axis: .vertical, lines: 1...5) { text in
                        act { try await store.setProfile("links", text) }
                    }
                    .textInputAutocapitalization(.never)
                    .autocorrectionDisabled()
                    .keyboardType(.URL)
                }
            }
            .card()
        }
    }

    private func field(_ label: String, _ value: String, key: String, placeholder: String? = nil, content: UITextContentType? = nil, keyboard: UIKeyboardType = .default) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            Text(label).font(.system(size: 13)).foregroundStyle(Theme.muted)
            DebouncedField(value: value, placeholder: placeholder ?? label) { text in act { try await store.setProfile(key, text) } }
                .textContentType(content)
                .keyboardType(keyboard)
                .textInputAutocapitalization(keyboard == .default ? .words : .never)
                .font(.system(size: 16))
            Divider()
        }
    }

    private func experience(_ view: LibraryView) -> some View {
        section("Experience", hint: "Achievements are the building blocks of every resume. Write them once; Elevé picks the right ones for each job.") {
            Button("Add", systemImage: "plus") { roleForm = RoleFormItem(role: nil) }.font(.system(size: 15, weight: .semibold))
        } content: {
            if view.roles.isEmpty { Text("No roles yet. Import a resume or add one.").font(.system(size: 15)).foregroundStyle(Theme.muted) }
            ForEach(view.roles) { role in
                VStack(alignment: .leading, spacing: 8) {
                    HStack(alignment: .top) {
                        VStack(alignment: .leading, spacing: 2) {
                            Text(role.label).font(.system(size: 16, weight: .semibold))
                            if !role.dates.isEmpty { Text(role.dates).font(.system(size: 13)).foregroundStyle(Theme.muted) }
                        }
                        Spacer()
                        Menu {
                            Button("Edit", systemImage: "pencil") { roleForm = RoleFormItem(role: role) }
                            Button("Delete", systemImage: "trash", role: .destructive) {
                                confirm = Confirm(title: "Delete \(role.label)?", message: "Its achievements are removed from your library. Applications you already made keep their copy.") {
                                    try await store.removeFromLibrary("roles", role.id)
                                }
                            }
                        } label: {
                            Image(systemName: "ellipsis.circle").font(.system(size: 20)).frame(width: 44, height: 44)
                        }
                        .accessibilityLabel("Options for \(role.label)")
                    }
                    AchievementList(items: role.achievements, target: .role(role.id), act: act)
                }
                .card()
            }
        }
    }

    private func projects(_ view: LibraryView) -> some View {
        section("Projects", hint: "Personal, open-source, freelance or portfolio work.") {
            Button("Add", systemImage: "plus") { act { try await store.addProject() } }.font(.system(size: 15, weight: .semibold))
        } content: {
            if view.projects.isEmpty { Text("No projects yet.").font(.system(size: 15)).foregroundStyle(Theme.muted) }
            ForEach(view.projects) { p in
                VStack(alignment: .leading, spacing: 10) {
                    labeled("Name", p.name, placeholder: "Project name") { v in act { try await store.setInLibrary("projects", p.id, "name", v) } }
                    labeled("Link", p.link, placeholder: "github.com/you/project") { v in act { try await store.setInLibrary("projects", p.id, "link", v) } }
                    labeled("One-line description", p.description, placeholder: "What it is and what it shows") { v in act { try await store.setInLibrary("projects", p.id, "description", v) } }
                    AchievementList(items: p.achievements, target: .project(p.id), act: act)
                    Button("Delete project", role: .destructive) {
                        confirm = Confirm(title: "Delete \(p.name)?", message: "Applications you already made keep their copy.") { try await store.removeFromLibrary("projects", p.id) }
                    }
                    .font(.system(size: 14))
                }
                .card()
            }
        }
    }

    private func labeled(_ label: String, _ value: String, placeholder: String, save: @escaping (String) -> Void) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            Text(label).font(.system(size: 13)).foregroundStyle(Theme.muted)
            DebouncedField(value: value, placeholder: placeholder, axis: .vertical, lines: 1...4, save: save).font(.system(size: 15))
            Divider()
        }
    }

    private func skills(_ view: LibraryView) -> some View {
        section("Skills", hint: "Tools, technologies and strengths. Elevé puts the ones each job asks for first.") {
            VStack(alignment: .leading, spacing: 12) {
                if !view.skills.isEmpty {
                    ChipFlow {
                        ForEach(view.skills, id: \.self) { s in
                            Chip(s, kind: .role, removeLabel: "Remove \(s)") { act { try await store.removeLibrarySkill(s) } }
                        }
                    }
                }
                HStack(spacing: 8) {
                    TextField("Add skills, separated by commas", text: $skill)
                        .submitLabel(.done)
                        .onSubmit(addSkills)
                        .padding(.horizontal, 12)
                        .frame(minHeight: 44)
                        .overlay(RoundedRectangle(cornerRadius: 12, style: .continuous).stroke(Theme.border, lineWidth: 1))
                    Button("Add", action: addSkills)
                        .font(.system(size: 15, weight: .semibold))
                        .frame(minWidth: 56, minHeight: 44)
                        .disabled(skill.trimmingCharacters(in: .whitespaces).isEmpty)
                }
            }
            .card()
        }
    }

    private func addSkills() {
        let text = skill
        skill = ""
        act { try await store.addLibrarySkills(text) }
    }

    private func credentials(_ view: LibraryView) -> some View {
        section("Education and certifications") {
            VStack(alignment: .leading, spacing: 12) {
                ForEach(view.credentials) { c in
                    VStack(alignment: .leading, spacing: 8) {
                        HStack {
                            Text(c.kind == "education" ? "Education" : "Certification").font(.system(size: 12, weight: .semibold)).foregroundStyle(Theme.muted)
                            Spacer()
                            Button("Delete", systemImage: "trash", role: .destructive) {
                                act { try await store.removeFromLibrary("credentials", c.id) }
                            }
                            .labelStyle(.iconOnly)
                            .frame(width: 44, height: 32)
                            .accessibilityLabel("Delete \(c.title.isEmpty ? "this item" : c.title)")
                        }
                        labeled(c.kind == "education" ? "Degree" : "Certification", c.title, placeholder: c.kind == "education" ? "BS, Computer Science" : "AWS Certified…") { v in
                            act { try await store.setInLibrary("credentials", c.id, "title", v) }
                        }
                        labeled(c.kind == "education" ? "School" : "Issuer", c.org, placeholder: c.kind == "education" ? "State University" : "Amazon Web Services") { v in
                            act { try await store.setInLibrary("credentials", c.id, "org", v) }
                        }
                        labeled("Year", c.year, placeholder: "2024") { v in act { try await store.setInLibrary("credentials", c.id, "year", v) } }
                    }
                    .padding(12)
                    .background(Theme.surface2, in: RoundedRectangle(cornerRadius: 12, style: .continuous))
                }
                HStack(spacing: 8) {
                    Button("Education", systemImage: "plus") { act { try await store.addLibraryCredential(kind: "education") } }
                        .buttonStyle(.eleveSoft)
                    Button("Certification", systemImage: "plus") { act { try await store.addLibraryCredential(kind: "certification") } }
                        .buttonStyle(.eleveSoft)
                }
            }
            .card()
        }
    }

    private func saved(_ view: LibraryView) -> some View {
        section("Summaries and headlines", hint: "Versions written for past applications. Elevé suggests the closest one for each new job.") {
            VStack(alignment: .leading, spacing: 10) {
                ForEach(view.summaries) { s in
                    HStack(alignment: .top) {
                        VStack(alignment: .leading, spacing: 4) {
                            if !s.label.isEmpty { Text(s.label).font(.system(size: 12)).foregroundStyle(Theme.muted) }
                            Text(s.text).font(.system(size: 14))
                        }
                        Spacer()
                        Button("Delete", systemImage: "trash", role: .destructive) { act { try await store.removeFromLibrary("summaries", s.id) } }
                            .labelStyle(.iconOnly).frame(width: 44, height: 44)
                    }
                }
                if !view.headlines.isEmpty {
                    ChipFlow {
                        ForEach(view.headlines) { h in
                            Chip(h.text, kind: .role, removeLabel: "Remove \(h.text)") { act { try await store.removeFromLibrary("headlines", h.id) } }
                        }
                    }
                }
            }
            .card()
        }
    }

    private var backup: some View {
        section("Backup", hint: "Everything lives on this iPhone. Save a backup to keep it safe or move it to the web app.") {
            HStack(spacing: 8) {
                Button("Save a backup") {
                    act {
                        let json = try await store.backupJSON()
                        let day = Date().formatted(.iso8601.year().month().day())
                        let url = FileManager.default.temporaryDirectory.appending(path: "eleve-backup-\(day).json")
                        try json.write(to: url, atomically: true, encoding: .utf8)
                        shareURL = url
                    }
                }
                .buttonStyle(.eleveSoft)
                Button("Restore") { restoring = true }.buttonStyle(.eleveSoft)
            }
        }
    }
}

private func plural(_ n: Int, _ word: String) -> String { "\(n) \(word)\(n == 1 ? "" : "s")" }

/// A role's or project's achievements: edit in place, delete, add.
struct AchievementList: View {
    let items: [LibraryView.AchievementRow]
    let target: LibraryTarget
    let act: Act
    @Environment(AppStore.self) private var store
    @State private var text = ""

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            ForEach(items) { a in
                HStack(alignment: .firstTextBaseline, spacing: 8) {
                    Text("•").foregroundStyle(Theme.muted).accessibilityHidden(true)
                    VStack(alignment: .leading, spacing: 2) {
                        DebouncedField(value: a.text, placeholder: "Achievement", axis: .vertical, lines: 1...8) { t in
                            act { try await store.updateAchievement(a.id, t) }
                        }
                        .font(.system(size: 15))
                        .accessibilityLabel("Achievement")
                        if !a.meta.isEmpty { Text(a.meta).font(.system(size: 12)).foregroundStyle(Theme.muted) }
                    }
                    Button("Delete", systemImage: "xmark") { act { try await store.removeAchievement(a.id) } }
                        .labelStyle(.iconOnly)
                        .font(.system(size: 12, weight: .semibold))
                        .foregroundStyle(Theme.muted)
                        .frame(width: 32, height: 32)
                        .accessibilityLabel("Delete achievement")
                }
            }
            HStack(spacing: 8) {
                TextField("Add an achievement", text: $text, axis: .vertical)
                    .lineLimit(1...4)
                    .font(.system(size: 15))
                    .padding(.horizontal, 10)
                    .padding(.vertical, 8)
                    .overlay(RoundedRectangle(cornerRadius: 10, style: .continuous).stroke(Theme.border, lineWidth: 1))
                Button("Add") {
                    let t = text
                    text = ""
                    act { try await store.addAchievement(target, t) }
                }
                .font(.system(size: 15, weight: .semibold))
                .frame(minWidth: 44, minHeight: 40)
                .disabled(text.trimmingCharacters(in: .whitespaces).isEmpty)
            }
        }
    }
}

/// Add or edit a role. New achievements go one per line.
struct RoleFormSheet: View {
    let role: LibraryView.Role?
    let act: Act
    @Environment(AppStore.self) private var store
    @Environment(\.dismiss) private var dismiss
    @State private var fields = RoleFields()
    @State private var bullets = ""

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    TextField("Job title, e.g. Operations Analyst", text: $fields.title)
                    TextField("Company, e.g. Summit Freight", text: $fields.company)
                    TextField("Start, e.g. Mar 2021", text: $fields.start)
                    TextField("End, e.g. Present", text: $fields.end)
                    TextField("Location (optional)", text: $fields.location)
                }
                Section {
                    TextField("Reduced month-end reporting time from 3 days to 4 hours", text: $bullets, axis: .vertical)
                        .lineLimit(4...12)
                } header: {
                    Text(role == nil ? "What did you do there? One per line" : "Add achievements, one per line")
                } footer: {
                    Text("Start with what you did, then the result. Numbers help: time saved, people, money, percentages.")
                }
            }
            .navigationTitle(role == nil ? "Add a role" : "Edit role")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button(role == nil ? "Add" : "Save") {
                        let (fields, lines, id) = (fields, bullets.components(separatedBy: "\n"), role?.id)
                        act { try await store.saveRole(id, fields, lines: lines) }
                        dismiss()
                    }
                    .fontWeight(.semibold)
                    .disabled(fields.title.trimmingCharacters(in: .whitespaces).isEmpty && fields.company.trimmingCharacters(in: .whitespaces).isEmpty)
                }
            }
            .onAppear {
                guard let role else { return }
                fields = RoleFields(title: role.title, company: role.company, location: role.location, start: role.start, end: role.end)
            }
        }
    }
}

/// Import an existing resume: read on this iPhone, shown before anything is saved.
struct ImportSheet: View {
    let done: (String) -> Void
    @Environment(AppStore.self) private var store
    @Environment(\.dismiss) private var dismiss
    @State private var mode = 0
    @State private var text = ""
    @State private var picking = false
    @State private var busy = false
    @State private var error: String?
    @State private var preview: (ImportPreview, RawJSON)?

    var body: some View {
        NavigationStack {
            Group {
                if let (p, incoming) = preview { result(p, incoming) } else { start }
            }
            .navigationTitle("Import your resume")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } } }
            .fileImporter(isPresented: $picking, allowedContentTypes: [.pdf, UTType("org.openxmlformats.wordprocessingml.document") ?? .data, .plainText, UTType("net.daringfireball.markdown") ?? .plainText]) { result in
                guard case .success(let url) = result else { return }
                read(url)
            }
        }
    }

    private var start: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                Text("We'll read your roles, achievements, skills and education so you never have to type them again. The file is read on this iPhone and never uploaded.")
                    .font(.system(size: 15)).foregroundStyle(Theme.muted)
                Picker("How", selection: $mode) {
                    Text("Choose a file").tag(0)
                    Text("Paste text").tag(1)
                }
                .pickerStyle(.segmented)
                if mode == 0 {
                    VStack(spacing: 10) {
                        Image(systemName: "doc.text").font(.system(size: 34)).foregroundStyle(Theme.accent)
                        Text("PDF, Word (.docx) or text").font(.system(size: 15)).foregroundStyle(Theme.muted)
                        Button { picking = true } label: {
                            if busy { ProgressView().tint(Theme.onAccent) } else { Text("Choose a file") }
                        }
                        .buttonStyle(.elevePrimary)
                        .disabled(busy)
                    }
                    .padding(.vertical, 24)
                    .frame(maxWidth: .infinity)
                    .card()
                } else {
                    TextField("Paste the full text of your resume…", text: $text, axis: .vertical)
                        .lineLimit(10...20)
                        .font(.system(size: 14, design: .monospaced))
                        .card(padding: 12)
                    Button("Read my resume") { parse(text) }
                        .buttonStyle(.elevePrimary)
                        .disabled(text.split(whereSeparator: \.isWhitespace).count < 20 || busy)
                }
                if let error {
                    Text(error).font(.system(size: 14)).foregroundStyle(Theme.bad)
                        .padding(10).frame(maxWidth: .infinity, alignment: .leading)
                        .background(Theme.badSoft, in: RoundedRectangle(cornerRadius: 10, style: .continuous))
                }
            }
            .padding(Theme.pagePadding)
        }
    }

    private func result(_ p: ImportPreview, _ incoming: RawJSON) -> some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                Text("Here's what we found. You can edit anything later in your career library.").font(.system(size: 15))
                LazyVGrid(columns: [GridItem(.flexible()), GridItem(.flexible())], spacing: 8) {
                    count(p.counts.roles, "Roles")
                    count(p.counts.achievements, "Achievements")
                    count(p.counts.skills, "Skills")
                    count(p.counts.credentials, "Education & certs")
                }
                if !p.contact.isEmpty { Text("Contact: \(p.contact)").font(.system(size: 14)).foregroundStyle(Theme.muted) }
                if p.roles.isEmpty {
                    Text("We didn't recognize any roles. You can still save the skills and add roles yourself.")
                        .font(.system(size: 14)).foregroundStyle(Theme.warn)
                        .padding(10).frame(maxWidth: .infinity, alignment: .leading)
                        .background(Theme.warnSoft, in: RoundedRectangle(cornerRadius: 10, style: .continuous))
                }
                ForEach(p.roles) { r in
                    DisclosureGroup {
                        VStack(alignment: .leading, spacing: 6) {
                            ForEach(r.achievements, id: \.self) { Text("• \($0)").font(.system(size: 14)).foregroundStyle(Theme.muted) }
                        }
                        .padding(.top, 6)
                    } label: {
                        VStack(alignment: .leading, spacing: 2) {
                            Text(r.label).font(.system(size: 15, weight: .semibold)).foregroundStyle(Theme.text)
                            Text([r.dates, "\(r.achievements.count) achievement\(r.achievements.count == 1 ? "" : "s")"].filter { !$0.isEmpty }.joined(separator: " · "))
                                .font(.system(size: 13)).foregroundStyle(Theme.muted)
                        }
                    }
                    .tint(Theme.muted)
                    .card(padding: 12)
                }
                if !p.unplaced.isEmpty {
                    DisclosureGroup("\(p.unplaced.count) line\(p.unplaced.count == 1 ? "" : "s") we couldn't place") {
                        VStack(alignment: .leading, spacing: 4) {
                            ForEach(Array(p.unplaced.enumerated()), id: \.offset) { Text($0.element).font(.system(size: 12)).foregroundStyle(Theme.muted) }
                        }
                        .padding(.top, 6)
                    }
                    .font(.system(size: 14)).tint(Theme.muted)
                }
            }
            .padding(Theme.pagePadding)
        }
        .bottomAction {
            Button("Add to my career library") {
                Task {
                    do {
                        let message = try await store.importLibrary(incoming)
                        dismiss()
                        done(message)
                    } catch { self.error = String(describing: error) }
                }
            }
            .buttonStyle(.elevePrimary)
            Button("Try another file") { preview = nil; error = nil }
                .font(.system(size: 15)).frame(minHeight: 36)
        }
    }

    private func count(_ n: Int, _ label: String) -> some View {
        VStack(alignment: .leading, spacing: 2) {
            Text("\(n)").font(.system(size: 22, weight: .bold)).monospacedDigit()
            Text(label).font(.system(size: 12)).foregroundStyle(Theme.muted)
        }
        .padding(10)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Theme.surface2, in: RoundedRectangle(cornerRadius: 10, style: .continuous))
        .accessibilityElement(children: .combine)
    }

    private func read(_ url: URL) {
        busy = true
        error = nil
        Task {
            defer { busy = false }
            do {
                let text = try await Task.detached(priority: .userInitiated) {
                    let ok = url.startAccessingSecurityScopedResource()
                    defer { if ok { url.stopAccessingSecurityScopedResource() } }
                    return try ResumeText.extract(from: url)
                }.value
                preview = try await store.importPreview(text)
            } catch {
                self.error = (error as? ResumeText.Failure)?.description ?? "That file couldn't be read."
            }
        }
    }

    private func parse(_ text: String) {
        Task {
            do { preview = try await store.importPreview(text) } catch { self.error = String(describing: error) }
        }
    }
}

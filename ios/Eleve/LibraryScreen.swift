import SwiftUI
import UniformTypeIdentifiers
import EleveCore
import EleveEngine
import EleveUI

/// The career library: work history kept once and reused for every
/// application. Edits here never change applications already made.
struct LibraryScreen: View {
    var startImport = false
    var startRestore = false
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
    @State private var erasing = false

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
        .onAppear {
            if startImport, !importing, view == nil { importing = true }
            if startRestore, !restoring, view == nil { restoring = true }
        }
        .sheet(isPresented: $importing) { ImportSheet { note = $0 } }
        .sheet(item: $roleForm) { RoleFormSheet(role: $0.role, act: act) }
        .sheet(item: $shareURL) { ShareSheet(url: $0).presentationDetents([.medium, .large]) }
        .alert(confirm?.title ?? "", isPresented: Binding(get: { confirm != nil }, set: { if !$0 { confirm = nil } }), presenting: confirm) { c in
            Button("Delete", role: .destructive) { act(c.action) }
            Button("Cancel", role: .cancel) {}
        } message: { c in Text(c.message) }
        .fileImporter(isPresented: $restoring, allowedContentTypes: [.json]) { result in
            guard case .success(let url) = result else { return }
            let ok = url.startAccessingSecurityScopedResource()
            defer { if ok { url.stopAccessingSecurityScopedResource() } }
            if let text = try? String(contentsOf: url, encoding: .utf8) { pendingRestore = text } else { note = "That file couldn't be read." }
        }
        .alert("Add the career library and applications in this backup to the ones on this \(ThisDevice.name)?", isPresented: Binding(get: { pendingRestore != nil }, set: { if !$0 { pendingRestore = nil } })) {
            Button("Cancel", role: .cancel) {}
            Button("Restore") {
                guard let text = pendingRestore else { return }
                act { note = try await store.restoreBackup(text) ?? "That file isn't an Elevé backup." }
            }
        } message: {
            Text("Nothing here is removed. An application in both keeps whichever copy was changed most recently.")
        }
        .alert("Erase everything and start fresh?", isPresented: $erasing) {
            Button("Cancel", role: .cancel) {}
            Button("Erase everything", role: .destructive) {
                act {
                    try await store.startFresh()
                    try? FileManager.default.removeItem(at: FileManager.default.temporaryDirectory.appending(path: "Exports", directoryHint: .isDirectory))
                    note = "Everything was erased. You're starting fresh."
                }
            }
        } message: {
            Text(eraseMessage)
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
                    .scaledFont(size: 15).foregroundStyle(Theme.muted)
                if view.empty {
                    VStack(alignment: .leading, spacing: 10) {
                        Text("Start with a resume you already have").scaledFont(size: 17, weight: .semibold)
                        Text("We'll read your roles, achievements, skills and education. The file is read on this \(ThisDevice.name) and never uploaded.")
                            .scaledFont(size: 15).foregroundStyle(Theme.muted)
                        Button("Import my resume") { importing = true }.buttonStyle(.elevePrimary)
                        Button("Add a role myself") { roleForm = RoleFormItem(role: nil) }.buttonStyle(.eleveSoft)
                        Button("Restore a backup from the web app") { restoring = true }.buttonStyle(.eleveSoft)
                        Text("Already imported your resume on the web? You don't need to do it again: bring it over with a backup file. See Backup below.")
                            .scaledFont(size: 13).foregroundStyle(Theme.muted)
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
                startFresh
            }
            .pageContent()
        }
        .scrollDismissesKeyboard(.interactively)
    }

    // MARK: Sections

    private func section<C: View, A: View>(_ title: String, hint: String? = nil, @ViewBuilder action: () -> A = { EmptyView() }, @ViewBuilder content: () -> C) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack(alignment: .firstTextBaseline) {
                VStack(alignment: .leading, spacing: 2) {
                    Text(title).scaledFont(size: 20, weight: .bold).accessibilityAddTraits(.isHeader)
                    if let hint { Text(hint).scaledFont(size: 14).foregroundStyle(Theme.muted) }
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
                    Text("**Stored only on this \(ThisDevice.name).** Your contact details are never sent to us or anyone else. They only leave this device when you export or share a resume yourself.")
                } icon: { Image(systemName: "lock.fill").foregroundStyle(Theme.good) }
                .scaledFont(size: 13)
                .padding(10)
                .background(Theme.goodSoft, in: RoundedRectangle(cornerRadius: 10, style: .continuous))
                field("Full name", p.name, key: "name", content: .name)
                field("Email", p.email, key: "email", content: .emailAddress, keyboard: .emailAddress)
                field("Phone", p.phone, key: "phone", content: .telephoneNumber, keyboard: .phonePad)
                field("Location", p.location, key: "location", placeholder: "City, Country or Remote")
                VStack(alignment: .leading, spacing: 4) {
                    Text("Links (one per line)").scaledFont(size: 13).foregroundStyle(Theme.muted)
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
            Text(label).scaledFont(size: 13).foregroundStyle(Theme.muted)
            DebouncedField(value: value, placeholder: placeholder ?? label) { text in act { try await store.setProfile(key, text) } }
                .textContentType(content)
                .keyboardType(keyboard)
                .textInputAutocapitalization(keyboard == .default ? .words : .never)
                .scaledFont(size: 16)
            Divider()
        }
    }

    private func experience(_ view: LibraryView) -> some View {
        section("Experience", hint: "Achievements are the building blocks of every resume. Write them once; Elevé picks the right ones for each job.") {
            Button("Add", systemImage: "plus") { roleForm = RoleFormItem(role: nil) }.scaledFont(size: 15, weight: .semibold)
        } content: {
            if view.roles.isEmpty { Text("No roles yet. Import a resume or add one.").scaledFont(size: 15).foregroundStyle(Theme.muted) }
            ForEach(view.roles) { role in
                VStack(alignment: .leading, spacing: 8) {
                    HStack(alignment: .top) {
                        VStack(alignment: .leading, spacing: 2) {
                            Text(role.label).scaledFont(size: 16, weight: .semibold)
                            if !role.dates.isEmpty { Text(role.dates).scaledFont(size: 13).foregroundStyle(Theme.muted) }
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
                            Image(systemName: "ellipsis.circle").scaledFont(size: 20).frame(width: 44, height: 44)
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
            Button("Add", systemImage: "plus") { act { try await store.addProject() } }.scaledFont(size: 15, weight: .semibold)
        } content: {
            if view.projects.isEmpty { Text("No projects yet.").scaledFont(size: 15).foregroundStyle(Theme.muted) }
            ForEach(view.projects) { p in
                VStack(alignment: .leading, spacing: 10) {
                    labeled("Name", p.name, placeholder: "Project name") { v in act { try await store.setInLibrary("projects", p.id, "name", v) } }
                    labeled("Link", p.link, placeholder: "github.com/you/project") { v in act { try await store.setInLibrary("projects", p.id, "link", v) } }
                    labeled("One-line description", p.description, placeholder: "What it is and what it shows") { v in act { try await store.setInLibrary("projects", p.id, "description", v) } }
                    AchievementList(items: p.achievements, target: .project(p.id), act: act)
                    Button("Delete project", role: .destructive) {
                        confirm = Confirm(title: "Delete \(p.name)?", message: "Applications you already made keep their copy.") { try await store.removeFromLibrary("projects", p.id) }
                    }
                    .scaledFont(size: 14)
                }
                .card()
            }
        }
    }

    private func labeled(_ label: String, _ value: String, placeholder: String, save: @escaping (String) -> Void) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            Text(label).scaledFont(size: 13).foregroundStyle(Theme.muted)
            DebouncedField(value: value, placeholder: placeholder, axis: .vertical, lines: 1...4, save: save).scaledFont(size: 15)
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
                        .scaledFont(size: 15, weight: .semibold)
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
                            Text(c.kind == "education" ? "Education" : "Certification").scaledFont(size: 12, weight: .semibold).foregroundStyle(Theme.muted)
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
                            if !s.label.isEmpty { Text(s.label).scaledFont(size: 12).foregroundStyle(Theme.muted) }
                            Text(s.text).scaledFont(size: 14)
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
        section("Backup", hint: "Everything lives on this \(ThisDevice.name), with no account, so the web app and this \(ThisDevice.name) don't sync on their own. A backup file moves your library and applications either way.") {
            VStack(alignment: .leading, spacing: 6) {
                Text("From the web app to this \(ThisDevice.name)").scaledFont(size: 15, weight: .semibold)
                Text("1. On the web, open Career library and choose Save a backup.\n2. Get the file onto this \(ThisDevice.name): AirDrop it, email it to yourself, or save it to iCloud Drive.\n3. Tap Restore from a backup and pick the file. Nothing here is removed.")
                    .scaledFont(size: 14).foregroundStyle(Theme.muted)
                    .fixedSize(horizontal: false, vertical: true)
            }
            .washed(padding: 12)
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
                Button("Restore from a backup") { restoring = true }.buttonStyle(.eleveSoft)
            }
        }
    }

    private var startFresh: some View {
        section("Start fresh", hint: "Erase your career library and every application from this \(ThisDevice.name), as if you had never used Elevé.") {
            Button(role: .destructive) { erasing = true } label: {
                Text("Erase everything…")
                    .scaledFont(size: 16, weight: .semibold)
                    .foregroundStyle(Theme.bad)
                    .frame(maxWidth: .infinity, minHeight: 48)
                    .background(Theme.badSoft, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
            }
            .buttonStyle(.plain)
        }
    }

    private var eraseMessage: String {
        let apps = store.applications.count
        let what = apps > 0 ? "your career library and \(plural(apps, "application"))" : "your career library"
        return "This deletes \(what) from this \(ThisDevice.name). It can't be undone. Save a backup first if you might want any of it back."
    }
}

/// Runs a change and shows an alert if it fails.
typealias Act = (@escaping @MainActor () async throws -> Void) -> Void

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
                        .scaledFont(size: 15)
                        .accessibilityLabel("Achievement")
                        if !a.meta.isEmpty { Text(a.meta).scaledFont(size: 12).foregroundStyle(Theme.muted) }
                    }
                    Button("Delete", systemImage: "xmark") { act { try await store.removeAchievement(a.id) } }
                        .labelStyle(.iconOnly)
                        .scaledFont(size: 12, weight: .semibold)
                        .foregroundStyle(Theme.muted)
                        .frame(width: 32, height: 32)
                        .accessibilityLabel("Delete achievement")
                }
            }
            HStack(spacing: 8) {
                TextField("Add an achievement", text: $text, axis: .vertical)
                    .lineLimit(1...4)
                    .scaledFont(size: 15)
                    .padding(.horizontal, 10)
                    .padding(.vertical, 8)
                    .overlay(RoundedRectangle(cornerRadius: 10, style: .continuous).stroke(Theme.border, lineWidth: 1))
                Button("Add") {
                    let t = text
                    text = ""
                    act { try await store.addAchievement(target, t) }
                }
                .scaledFont(size: 15, weight: .semibold)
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
            .keyboardDoneButton()
            .navigationBarTitleDisplayMode(.inline)
            // Typed text isn't thrown away by a stray swipe or, on iPad, a tap outside the sheet.
            .interactiveDismissDisabled(!bullets.isEmpty || !fields.title.isEmpty || !fields.company.isEmpty)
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

/// Import an existing resume: read on this device, shown before anything is saved.
struct ImportSheet: View {
    let done: (String) -> Void
    @Environment(AppStore.self) private var store
    @Environment(\.dismiss) private var dismiss
    @Environment(\.dynamicTypeSize) private var typeSize
    @State private var mode = 0
    @State private var text = ""
    @State private var picking = false
    @State private var busy = false
    @State private var error: String?
    @State private var preview: (ImportPreview, RawJSON)?
    @State private var reading: Task<String, Error>?

    var body: some View {
        NavigationStack {
            Group {
                if let (p, incoming) = preview { result(p, incoming) } else { start }
            }
            .navigationTitle("Import your resume")
            .keyboardDoneButton()
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } } }
            .fileImporter(isPresented: $picking, allowedContentTypes: [.pdf, UTType("org.openxmlformats.wordprocessingml.document") ?? .data, .plainText, UTType("net.daringfireball.markdown") ?? .plainText]) { result in
                guard case .success(let url) = result else { return }
                read(url)
            }
        }
    }

    /// Pasting keeps "Read my resume" in a bar above the keyboard: at the
    /// largest text sizes a button under the field ends up behind it.
    @ViewBuilder private var start: some View {
        if mode == 1 {
            startScroll.bottomAction {
                Button("Read my resume") { parse(text) }
                    .buttonStyle(.elevePrimary)
                    .disabled(text.split(whereSeparator: \.isWhitespace).count < 20 || busy)
            }
        } else {
            startScroll
        }
    }

    private var startScroll: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                Text("We'll read your roles, achievements, skills and education so you never have to type them again. The file is read on this \(ThisDevice.name) and never uploaded.")
                    .scaledFont(size: 15).foregroundStyle(Theme.muted)
                SegmentedChoice("How", selection: $mode, options: [(0, "Choose a file"), (1, "Paste text")])
                if mode == 0 {
                    VStack(spacing: 10) {
                        Image(systemName: "doc.text").scaledFont(size: 34).foregroundStyle(Theme.accent)
                        Text("PDF, Word (.docx) or text").scaledFont(size: 15).foregroundStyle(Theme.muted)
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
                        .lineLimit(typeSize.isAccessibilitySize ? 4...8 : 10...20)
                        .scaledFont(size: 14, design: .monospaced)
                        .card(padding: 12)
                }
                if let error {
                    Text(error).scaledFont(size: 14).foregroundStyle(Theme.bad)
                        .padding(10).frame(maxWidth: .infinity, alignment: .leading)
                        .background(Theme.badSoft, in: RoundedRectangle(cornerRadius: 10, style: .continuous))
                }
            }
            .pageContent()
        }
        .scrollDismissesKeyboard(.interactively)
    }

    private func result(_ p: ImportPreview, _ incoming: RawJSON) -> some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                Text("Here's what we found. You can edit anything later in your career library.").scaledFont(size: 15)
                LazyVGrid(columns: [GridItem(.flexible()), GridItem(.flexible())], spacing: 8) {
                    count(p.counts.roles, "Roles")
                    count(p.counts.achievements, "Achievements")
                    count(p.counts.skills, "Skills")
                    count(p.counts.credentials, "Education & certs")
                }
                if !p.contact.isEmpty { Text("Contact: \(p.contact)").scaledFont(size: 14).foregroundStyle(Theme.muted) }
                if p.roles.isEmpty {
                    Text("We didn't recognize any roles. You can still save the skills and add roles yourself.")
                        .scaledFont(size: 14).foregroundStyle(Theme.warn)
                        .padding(10).frame(maxWidth: .infinity, alignment: .leading)
                        .background(Theme.warnSoft, in: RoundedRectangle(cornerRadius: 10, style: .continuous))
                }
                ForEach(p.roles) { r in
                    DisclosureGroup {
                        VStack(alignment: .leading, spacing: 6) {
                            ForEach(r.achievements, id: \.self) { Text("• \($0)").scaledFont(size: 14).foregroundStyle(Theme.muted) }
                        }
                        .padding(.top, 6)
                    } label: {
                        VStack(alignment: .leading, spacing: 2) {
                            Text(r.label).scaledFont(size: 15, weight: .semibold).foregroundStyle(Theme.text)
                            Text([r.dates, "\(r.achievements.count) achievement\(r.achievements.count == 1 ? "" : "s")"].filter { !$0.isEmpty }.joined(separator: " · "))
                                .scaledFont(size: 13).foregroundStyle(Theme.muted)
                        }
                    }
                    .tint(Theme.muted)
                    .card(padding: 12)
                }
                if !p.unplaced.isEmpty {
                    DisclosureGroup("\(p.unplaced.count) line\(p.unplaced.count == 1 ? "" : "s") we couldn't place") {
                        VStack(alignment: .leading, spacing: 4) {
                            ForEach(Array(p.unplaced.enumerated()), id: \.offset) { Text($0.element).scaledFont(size: 12).foregroundStyle(Theme.muted) }
                        }
                        .padding(.top, 6)
                    }
                    .scaledFont(size: 14).tint(Theme.muted)
                }
            }
            .pageContent()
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
                .scaledFont(size: 15).frame(minHeight: 36)
        }
    }

    private func count(_ n: Int, _ label: String) -> some View {
        VStack(alignment: .leading, spacing: 2) {
            Text("\(n)").scaledFont(size: 22, weight: .bold).monospacedDigit()
            Text(label).scaledFont(size: 12).foregroundStyle(Theme.muted)
                .lineLimit(1).minimumScaleFactor(0.6)
        }
        .padding(10)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Theme.surface2, in: RoundedRectangle(cornerRadius: 10, style: .continuous))
        .accessibilityElement(children: .combine)
    }

    /// Only the latest file counts: picking another cancels the earlier read,
    /// and a slow earlier read can't replace the newer file's result.
    private func read(_ url: URL) {
        reading?.cancel()
        let reader = Task.detached(priority: .userInitiated) {
            let ok = url.startAccessingSecurityScopedResource()
            defer { if ok { url.stopAccessingSecurityScopedResource() } }
            return try ResumeText.extract(from: url)
        }
        reading = reader
        busy = true
        error = nil
        Task {
            do {
                let text = try await reader.value
                let next = try await store.importPreview(text)
                guard reading == reader else { return }
                preview = next
            } catch {
                guard reading == reader, !(error is CancellationError) else { return }
                self.error = (error as? ResumeText.Failure)?.description ?? "That file couldn't be read."
            }
            if reading == reader {
                busy = false
                reading = nil
            }
        }
    }

    private func parse(_ text: String) {
        Task {
            do { preview = try await store.importPreview(text) } catch { self.error = String(describing: error) }
        }
    }
}

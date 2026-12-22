import SwiftUI
import UniformTypeIdentifiers
import EleveCore

/*
 * The library: what Elevé can put on a resume or letter (LibraryScreen in
 * src/app/app/Library.tsx). Tapping an item opens its menu as a sheet, as on
 * the web at phone width.
 */

/// A JSON file to save (the backup).
struct JSONFile: FileDocument {
    static let readableContentTypes: [UTType] = [.json]
    var text: String
    init(text: String) { self.text = text }
    init(configuration: ReadConfiguration) throws {
        text = String(decoding: configuration.file.regularFileContents ?? Data(), as: UTF8.self)
    }
    func fileWrapper(configuration: WriteConfiguration) throws -> FileWrapper {
        FileWrapper(regularFileWithContents: Data(text.utf8))
    }
}

private let eraseConfirm = "Erase your library, every opportunity, and your sign-in and API key from this phone? Save a backup first if you might want them back. This can't be undone."
private let partLabel = ["opening": "Opening", "body": "Body", "closing": "Closing"]

public struct LibraryScreen: View {
    @Bindable var model: LibraryModel
    @State private var skillText = ""
    @State private var picking: Picking?
    @State private var importName = ""
    @State private var readingResume = false
    @State private var exportFile: JSONFile?
    @State private var exportName = ""
    @State private var erasing = false
    @Environment(\.ev) private var ev

    private enum Picking { case importLibrary, importResume, restore }

    public init(model: LibraryModel) { self.model = model }

    public var body: some View {
        let v = model.view
        VStack(alignment: .leading, spacing: 0) {
            head(v)
            if !v.empty {
                EvFlow(spacing: EvSpace.xs) {
                    ForEach(model.filters) { f in
                        EvChip(text: f.label, count: f.n, look: model.filter == f.id ? .selected : .plain) { model.filter = f.id }
                            .accessibilityAddTraits(model.filter == f.id ? [.isSelected] : [])
                    }
                }
                .padding(.bottom, EvSpace.lg)
                .accessibilityElement(children: .contain)
                .accessibilityLabel("Show")
            }
            if model.filter == LibStatus.review.rawValue, model.filters.contains(where: { $0.id == model.filter && $0.n > 0 }) {
                VStack(alignment: .leading, spacing: EvSpace.xs) {
                    Text("Check these before Elevé uses them: tap one to edit it, or to mark it ready on its own.").evFont(EvText.md).foregroundStyle(ev.ink2)
                    Button("Mark all ready") { Task { await model.markAllReady() } }.buttonStyle(.ev)
                }
                .padding(.bottom, EvSpace.lg)
            }
            details(v)
            card("Experience") {
                if v.roles.isEmpty {
                    lead("Each job you've held, with what you did there. Press a role for its options.")
                } else {
                    VStack(alignment: .leading, spacing: EvSpace.lg) { ForEach(v.roles) { group("role", $0) } }
                }
                addButton("Add a role") { Task { await model.openForm("role") } }
            }
            if !v.unassigned.isEmpty {
                card("No employer yet", note: true) {
                    lead("These came without an employer, so Elevé won't put them under a role on its own. Choose a role for each, or leave them here.")
                    lines(v.unassigned)
                }
            }
            card("Projects") {
                if v.projects.isEmpty {
                    lead("Side projects, open source, things you built outside a job.")
                } else {
                    VStack(alignment: .leading, spacing: EvSpace.lg) { ForEach(v.projects) { group("project", $0) } }
                }
                addButton("Add a project") { Task { await model.openForm("project") } }
            }
            card("Headlines") {
                if v.headlines.isEmpty { lead("The line under your name, like Senior Backend Engineer.") } else { lines(v.headlines) }
                adder("headline", "Add a headline")
            }
            card("Summaries") {
                if v.summaries.isEmpty { lead("Two or three sentences about you. Write a few; Elevé picks the closest for each job.") } else { lines(v.summaries) }
                adder("summary", "Add a summary")
            }
            card("Cover letter paragraphs") {
                if v.letter.isEmpty { lead("Openings, stories and closings in your own words. Write {company} or {role} where the job's should go.") } else { lines(v.letter) }
                adder("letter", "Add a paragraph")
            }
            skills(v)
            card("Education and certifications") {
                if v.credentials.isEmpty {
                    lead("Degrees, courses and certificates.")
                } else {
                    ForEach(v.credentials) { c in
                        itemRow("cred:\(c.id)", text: c.text) { EvTag(c.kind == "education" ? "Education" : "Certification", .out) }
                    }
                }
                addButton("Add education or a certification") { Task { await model.openForm("credential") } }
            }
            data
        }
        .padding(.horizontal, EvSpace.gutter)
        .padding(.top, EvSpace.xl)
        .sheet(isPresented: Binding(get: { model.menu != nil }, set: { if !$0 { model.closeMenu() } })) {
            EvMenuSheet(quote: model.menuQuote, sections: model.menuSections) { action in Task { await model.act(action) } }
                .environment(\.ev, ev)
        }
        .sheet(isPresented: Binding(get: { model.form != nil }, set: { if !$0 { model.closeForm() } })) {
            if let form = model.form {
                EvFormSheet(spec: form.spec, onSubmit: { values in await model.submitForm(values); return nil }, onClose: { model.closeForm() })
                    .environment(\.ev, ev)
            }
        }
        .sheet(isPresented: $erasing) {
            EvFormSheet(spec: EvFormSpec(title: "Erase everything?", lead: eraseConfirm, submit: "Erase everything", fields: []), onSubmit: { _ in
                await model.eraseEverything()
                erasing = false
                return nil
            }, onClose: { erasing = false })
            .environment(\.ev, ev)
        }
        .sheet(isPresented: Binding(get: { model.importPreview != nil }, set: { if !$0 { model.cancelImport() } })) {
            if let preview = model.importPreview { importSheet(preview).environment(\.ev, ev) }
        }
        .fileImporter(isPresented: Binding(get: { picking != nil }, set: { if !$0 { picking = nil } }), allowedContentTypes: picking == .importResume ? Self.resumeTypes : [.json]) { result in
            let mode = picking
            picking = nil
            guard case .success(let url) = result else { return model.onToast("Elevé couldn't open that file. Try again.", false) }
            if mode == .importResume { return readResume(url) }
            guard let text = read(url) else {
                return model.onToast("Elevé couldn't read \(url.lastPathComponent). It may be damaged, or not \(mode == .restore ? "an Elevé backup" : "a career library file").", false)
            }
            Task {
                if mode == .restore {
                    await model.restore(text)
                } else {
                    importName = url.lastPathComponent
                    await model.readImport(text)
                }
            }
        }
        .fileExporter(isPresented: Binding(get: { exportFile != nil }, set: { if !$0 { exportFile = nil } }), document: exportFile, contentType: .json, defaultFilename: exportName) { result in
            switch result {
            case .success: model.onToast("Backup saved as \(exportName).", false)
            case .failure: model.onToast("The backup wasn't saved. Try again.", false)
            }
            exportFile = nil
        }
    }

    static let resumeTypes: [UTType] = [.pdf, UTType("org.openxmlformats.wordprocessingml.document") ?? .data, .plainText, UTType("net.daringfireball.markdown") ?? .plainText]

    /// Read a resume on the device (PDFKit, the bundled Word reader), then show what Elevé found.
    private func readResume(_ url: URL) {
        importName = url.lastPathComponent
        readingResume = true
        Task {
            let read = await Task.detached(priority: .userInitiated) { () -> Result<String, ResumeText.Failure> in
                let scoped = url.startAccessingSecurityScopedResource()
                defer { if scoped { url.stopAccessingSecurityScopedResource() } }
                do { return .success(try ResumeText.extract(from: url)) } catch { return .failure((error as? ResumeText.Failure) ?? .unreadable) }
            }.value
            readingResume = false
            switch read {
            case .success(let text): await model.readResume(text)
            case .failure(let failure): model.resumeProblem(failure.description)
            }
        }
    }

    private func read(_ url: URL) -> String? {
        let scoped = url.startAccessingSecurityScopedResource()
        defer { if scoped { url.stopAccessingSecurityScopedResource() } }
        return try? String(contentsOf: url, encoding: .utf8)
    }

    // MARK: Pieces

    private func head(_ v: LibView) -> some View {
        VStack(alignment: .leading, spacing: EvSpace.md) {
            VStack(alignment: .leading, spacing: EvSpace.xxs) {
                EvHeading("Your library")
                Text("Everything Elevé can put on a resume or letter. Only items marked Ready are used.").evFont(EvText.md).foregroundStyle(ev.ink2)
            }
            HStack(spacing: EvSpace.xs) {
                Menu {
                    Button("A resume or cover letter (PDF or Word)") { picking = .importResume }
                    Button("A career library file (JSON)") { picking = .importLibrary }
                } label: {
                    HStack(spacing: EvSpace.xxs) {
                        Text(readingResume ? "Reading…" : "Import")
                        Image(systemName: "chevron.down").font(.system(size: 11, weight: .bold)).accessibilityHidden(true)
                    }
                    .frame(maxWidth: .infinity)
                }
                .menuStyle(.button)
                .buttonStyle(EvButtonStyle(v.empty ? .primary : .standard))
                .frame(maxWidth: .infinity)
                .disabled(readingResume)
                .accessibilityHint("A resume, a cover letter, or a career library file")
                Button("Add a role") { Task { await model.openForm("role") } }
                    .buttonStyle(EvButtonStyle(v.empty ? .standard : .primary))
                    .frame(maxWidth: .infinity)
            }
            if v.empty {
                Text("Start by importing your resume (PDF or Word) or a career library file, or type it in below. The format guide on the Elevé website shows how to write a file.")
                    .evFont(EvText.md).foregroundStyle(ev.ink2)
            }
        }
        .padding(.bottom, EvSpace.md)
    }

    private func card<Content: View>(_ title: String, note: Bool = false, @ViewBuilder content: () -> Content) -> some View {
        VStack(alignment: .leading, spacing: 0) {
            EvHeading(title, size: EvText.lg).padding(.bottom, EvSpace.sm)
            content()
        }
        .padding(EvSpace.md)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(ev.paper2, in: RoundedRectangle(cornerRadius: EvRadius.card, style: .continuous))
        .overlay(alignment: .leading) {
            if note { ev.warn.frame(width: 3).clipShape(RoundedRectangle(cornerRadius: EvRadius.card, style: .continuous)) }
        }
        .padding(.bottom, EvSpace.md)
    }

    private func lead(_ text: String) -> some View {
        Text(text).evFont(EvText.sm).foregroundStyle(ev.muted).padding(.top, EvSpace.xxs).padding(.bottom, EvSpace.sm)
    }

    private func addButton(_ label: String, action: @escaping () -> Void) -> some View {
        Button(label, action: action).buttonStyle(.evQuiet).padding(.leading, -EvSpace.md).padding(.top, EvSpace.xs)
    }

    private func details(_ v: LibView) -> some View {
        card("Your details") {
            if v.profile.name.isEmpty {
                lead("Your name and how to reach you, for the top of every resume and letter.")
            } else {
                EvFlow(spacing: EvSpace.md) {
                    Text(v.profile.name).evFont(EvText.md, weight: .bold).foregroundStyle(ev.ink)
                    ForEach(v.profile.details, id: \.self) { Text($0).evFont(EvText.md).foregroundStyle(ev.ink2) }
                }
            }
            addButton(v.profile.name.isEmpty ? "Add your details" : "Edit your details") { Task { await model.openForm("profile") } }
        }
    }

    /// An item you can tap for its menu (`.lib-line`).
    private func itemRow<Meta: View>(_ id: String, text: String, @ViewBuilder meta: () -> Meta) -> some View {
        let open = model.menu == id
        return Button {
            Task { await model.openMenu(id) }
        } label: {
            VStack(alignment: .leading, spacing: EvSpace.xxs) {
                Text(text).evFont(EvText.md).foregroundStyle(ev.ink).multilineTextAlignment(.leading)
                EvFlow(spacing: EvSpace.xxs) { meta() }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(.horizontal, EvSpace.sm)
            .padding(.vertical, EvSpace.xs)
            .background(open ? ev.accentSoft : .clear, in: RoundedRectangle(cornerRadius: EvRadius.control, style: .continuous))
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .padding(.horizontal, -EvSpace.sm)
        .accessibilityHint("Opens its options")
    }

    @ViewBuilder private func line(_ l: LibLine) -> some View {
        if model.shows(l.status) {
            if model.editing == l.id {
                EvEditLine(text: l.text, onSave: { t in Task { await model.saveEdit(l.id, t) } }, onCancel: { model.editing = nil })
            } else {
                itemRow(l.id, text: l.text) {
                    EvTag(l.status.label, l.status.tag)
                    if let part = l.part, let label = partLabel[part] { EvTag(label, .out) }
                    if l.wordings > 1 { EvTag("\(l.wordings) wordings", .out) }
                    if l.blanks { EvTag("Has blanks to fill", .warn) }
                }
            }
        }
    }

    @ViewBuilder private func lines(_ ls: [LibLine]) -> some View {
        if ls.contains(where: { model.shows($0.status) }) {
            ForEach(ls) { line($0) }
        } else {
            Text(model.emptyNote()).evFont(EvText.sm).foregroundStyle(ev.muted).padding(.vertical, EvSpace.xs)
        }
    }

    private func group(_ kind: String, _ g: LibGroup) -> some View {
        let id = "group:\(kind):\(g.id)"
        let where_ = "\(kind):\(g.id)"
        let shown = g.lines.contains { model.shows($0.status) }
        return VStack(alignment: .leading, spacing: EvSpace.xxs) {
            Button {
                Task { await model.openMenu(id) }
            } label: {
                EvFlow(spacing: EvSpace.xs) {
                    Text(g.title).evFont(EvText.md, weight: .bold).foregroundStyle(ev.ink)
                    Text([g.org, g.dates].filter { !$0.isEmpty }.joined(separator: ", ")).evFont(EvText.sm).foregroundStyle(ev.muted)
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                .padding(.bottom, EvSpace.xs)
                .background(model.menu == id ? ev.accentSoft : .clear)
                .overlay(alignment: .bottom) { ev.rule.frame(height: 1) }
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .accessibilityLabel("\(g.title), \(g.org): options")
            if shown {
                ForEach(g.lines) { line($0) }
            } else if model.adding != where_ {
                Text(model.emptyNote()).evFont(EvText.sm).foregroundStyle(ev.muted).padding(.vertical, EvSpace.xs)
            }
            adder(where_, "Add a line")
        }
    }

    @ViewBuilder private func adder(_ where_: String, _ label: String) -> some View {
        if model.adding == where_ {
            EvEditLine(text: "", onSave: { t in Task { await model.saveNew(t) } }, onCancel: { model.adding = nil })
        } else {
            addButton(label) { model.adding = where_ }
        }
    }

    private func skills(_ v: LibView) -> some View {
        card("Skills") {
            if !v.skills.isEmpty {
                EvFlow(spacing: EvSpace.xs) {
                    ForEach(v.skills.filter { model.shows($0.status) }, id: \.name) { k in
                        let id = "skill:\(k.name)"
                        EvChip(text: k.name, look: model.menu == id ? .open : k.status == .review ? .review : k.status == .planned ? .planned : .plain) {
                            Task { await model.openMenu(id) }
                        }
                        .accessibilityLabel(k.status == .ready ? k.name : "\(k.name), \(k.status.label)")
                        .accessibilityHint("Opens its options")
                    }
                }
            }
            HStack(spacing: EvSpace.xs) {
                TextField("", text: $skillText, prompt: Text("Add skills, separated by commas").foregroundStyle(ev.muted))
                    .evFont(EvText.md)
                    .foregroundStyle(ev.ink)
                    .submitLabel(.done)
                    .onSubmit(addSkills)
                    .padding(.horizontal, EvSpace.sm)
                    .frame(minHeight: 44)
                    .background(ev.paper, in: RoundedRectangle(cornerRadius: EvRadius.control, style: .continuous))
                    .overlay { RoundedRectangle(cornerRadius: EvRadius.control, style: .continuous).strokeBorder(ev.rule, lineWidth: 1) }
                    .accessibilityLabel("Add skills")
                Button("Add", action: addSkills).buttonStyle(.ev)
            }
            .padding(.top, EvSpace.sm)
            if !v.skills.isEmpty {
                lead("Outlined skills aren't ready yet. Elevé never claims a skill that isn't.")
            }
        }
    }

    private func addSkills() {
        let text = skillText
        Task { if await model.addSkills(text) { skillText = "" } }
    }

    private var data: some View {
        card("Your data") {
            lead("Everything stays on this device. Save a backup to keep a copy or to move your library and opportunities to another device, such as Elevé on the web.")
            EvFlow(spacing: EvSpace.xs) {
                Button("Save a backup") {
                    Task {
                        guard let file = await model.backup() else { return model.onToast("Elevé couldn't make the backup. Try again.", false) }
                        exportName = file.name
                        exportFile = JSONFile(text: file.text)
                    }
                }
                .buttonStyle(.ev)
                Button("Restore from a backup") { picking = .restore }.buttonStyle(.ev)
                Button("Erase everything") { erasing = true }.buttonStyle(EvButtonStyle(.danger))
            }
        }
    }

    // MARK: Import

    private func importSheet(_ p: LibImportPreview) -> some View {
        VStack(spacing: 0) {
            HStack {
                Text(model.importingResume ? "Import a resume or cover letter" : "Import your library").evDisplay(EvText.lg).foregroundStyle(ev.ink).accessibilityAddTraits(.isHeader)
                Spacer()
                Button("Close") { model.cancelImport() }.buttonStyle(.evQuiet)
            }
            .padding(.leading, EvSpace.lg)
            .padding(.trailing, EvSpace.md)
            .padding(.vertical, EvSpace.md)
            ScrollView {
                VStack(alignment: .leading, spacing: EvSpace.sm) {
                    if !p.ok {
                        Text("\(importName) can't be imported. \(p.problem ?? "")")
                            .evFont(EvText.md)
                            .foregroundStyle(ev.ink)
                            .padding(EvSpace.sm)
                            .frame(maxWidth: .infinity, alignment: .leading)
                            .background(ev.warnSoft, in: RoundedRectangle(cornerRadius: EvRadius.control, style: .continuous))
                    } else {
                        Text("\(importName), \(p.format).").evFont(EvText.md).foregroundStyle(ev.ink2)
                        LazyVGrid(columns: [GridItem(.adaptive(minimum: 150), spacing: EvSpace.xs)], spacing: EvSpace.xs) {
                            ForEach(p.counts, id: \.label) { c in
                                VStack(alignment: .leading, spacing: 0) {
                                    Text("\(c.n)").evFont(EvText.xl, weight: .bold).foregroundStyle(ev.ink).monospacedDigit()
                                    Text(c.label).evFont(EvText.sm).foregroundStyle(ev.ink2)
                                }
                                .frame(maxWidth: .infinity, alignment: .leading)
                                .padding(.horizontal, EvSpace.sm)
                                .padding(.vertical, EvSpace.xs)
                                .background(ev.paper2, in: RoundedRectangle(cornerRadius: EvRadius.control, style: .continuous))
                                .accessibilityElement(children: .combine)
                            }
                        }
                        EvFlow(spacing: EvSpace.xxs) {
                            ForEach(p.statuses.sorted { $0.key < $1.key }, id: \.key) { s, n in
                                EvTag("\(n) \(s)", s == "ready" ? .good : s == "review" ? .warn : .out)
                            }
                        }
                        ForEach(p.notes, id: \.self) { Text($0).evFont(EvText.sm).foregroundStyle(ev.ink2) }
                    }
                    if !model.importingResume {
                        Text("How to write a file: the format guide and the JSON Schema, on the Elevé website.")
                            .evFont(EvText.sm).foregroundStyle(ev.muted).padding(.top, EvSpace.xs)
                    }
                }
                .padding(.horizontal, EvSpace.lg)
            }
            HStack(spacing: EvSpace.xs) {
                Button("Choose another") {
                    let resume = model.importingResume
                    model.cancelImport()
                    picking = resume ? .importResume : .importLibrary
                }
                .buttonStyle(.ev)
                Button("Import") { Task { await model.confirmImport() } }
                    .buttonStyle(.evPrimary)
                    .disabled(!p.ok)
            }
            .frame(maxWidth: .infinity, alignment: .trailing)
            .padding(EvSpace.md)
        }
        .background(ev.paper)
        .presentationDetents([.large])
        .presentationBackground(ev.paper)
    }
}

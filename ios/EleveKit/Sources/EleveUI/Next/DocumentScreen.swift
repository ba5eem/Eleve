import SwiftUI
import EleveCore
#if canImport(UIKit)
import UIKit
#endif

/*
 * The Resume and Cover letter screens (ResumeScreen and LetterScreen in
 * src/app/app/Packet.tsx, drawn like src/ui/DocEditor.tsx at phone width):
 * the scan card, then the white document. Tap a line for its options (a
 * sheet); press and hold to drag it somewhere new. Replace opens the library's
 * wordings in a sheet, with the pick previewed on the page.
 */

public struct DocumentScreen: View {
    @Bindable var model: DocumentModel
    @Bindable var next: NextModel
    @Environment(\.ev) private var ev
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    public init(model: DocumentModel, next: NextModel) {
        self.model = model
        self.next = next
    }

    private var lower: String { model.title.lowercased() }

    public var body: some View {
        ScrollViewReader { proxy in
            VStack(alignment: .leading, spacing: 0) {
                if next.openApp == nil {
                    notice("Open an opportunity first. Elevé builds the \(lower) for that posting from your library.", button: "Go to opportunities") {
                        next.showingOpportunity = false
                        next.screen = .jobs
                    }
                } else if next.libraryEmpty {
                    notice("Your library is empty. Elevé builds the \(lower) only from what you've put in it, so import your library or type it in first.", button: "Go to your library") {
                        next.screen = .library
                    }
                } else if model.appID == next.openID, let doc = model.doc, let page = model.page {
                    editor(doc, page, proxy)
                } else {
                    EvHeading(model.title)
                    Text(next.error ?? "Choosing lines from your library.")
                        .evFont(EvText.md).foregroundStyle(ev.ink2).padding(.top, EvSpace.xxs)
                        .accessibilityAddTraits(.updatesFrequently)
                }
            }
            .padding(.horizontal, EvSpace.gutter)
            .padding(.top, EvSpace.xl)
            .onChange(of: model.mode) { _, mode in
                // Keep the line being replaced in view, above the sheet.
                if case .replace(let id, let pick) = mode, pick == nil {
                    withAnimation(reduceMotion ? nil : .snappy) { proxy.scrollTo(id, anchor: .top) }
                }
            }
        }
        .sheet(item: Binding(get: { model.sheet }, set: { if $0 == nil, model.sheet != nil { model.closeMode() } })) { sheet in
            Group {
                switch sheet {
                case .menu(let id):
                    EvMenuSheet(quote: model.doc?.text(id) ?? "", sections: model.menuSections) { action in Task { await model.act(action) } }
                case .replace(let id):
                    if let page = model.page {
                        EvReplaceSheet(noun: page.noun, label: page.currentLabel, current: model.doc?.text(id) ?? "", alts: model.alts[id] ?? [], pick: model.replacePick, onPick: { model.pick($0) }, onConfirm: { Task { await model.confirmReplace() } }, onClose: { model.closeMode() })
                    }
                }
            }
            .environment(\.ev, ev)
        }
        .sheet(isPresented: Binding(get: { model.sharing != nil }, set: { if !$0 { model.sharing = nil } }), onDismiss: { model.shared() }) {
            if let url = model.sharing { EvShareSheet(url: url) }
        }
    }

    private func notice(_ text: String, button: String, action: @escaping () -> Void) -> some View {
        VStack(alignment: .leading, spacing: EvSpace.md) {
            EvHeading(model.title)
            Text(text).evFont(EvText.md).foregroundStyle(ev.ink2)
            Button(button, action: action).buttonStyle(.evPrimary)
        }
    }

    // MARK: The editor

    @ViewBuilder private func editor(_ doc: EvDocument, _ page: EvDocPage, _ proxy: ScrollViewProxy) -> some View {
        VStack(alignment: .leading, spacing: EvSpace.xxs) {
            EvHeading(page.title)
            Text("Tap any \(page.noun) to change it, or press and hold to move it.").evFont(EvText.md).foregroundStyle(ev.ink2)
        }
        .padding(.bottom, EvSpace.md)
        EvScanCardView(model: model, page: page, reduceMotion: reduceMotion) { id in
            withAnimation(reduceMotion ? nil : .snappy) { proxy.scrollTo(id, anchor: .center) }
            model.highlight(id)
        }
        .padding(.bottom, EvSpace.lg)
        DocPaper(model: model, doc: doc, page: page)
            .padding(.horizontal, -(EvSpace.gutter - EvSpace.xs))
    }
}

// MARK: The scan card

/// The ATS scan (ScanCard.tsx at phone width): the score, the actions, then what it found.
struct EvScanCardView: View {
    let model: DocumentModel
    let page: EvDocPage
    let reduceMotion: Bool
    let onJump: (String) -> Void
    @State private var checksOpen = false
    @State private var progress: CGFloat = 0
    @Environment(\.ev) private var ev

    var body: some View {
        VStack(alignment: .leading, spacing: EvSpace.sm) {
            if model.scanning {
                Text("Scanning your \(page.what)").evDisplay(EvText.lg).foregroundStyle(ev.ink).accessibilityAddTraits(.isHeader)
                Text("Reading it the way an applicant tracking system does: plain text, top to bottom, matched against the posting.")
                    .evFont(EvText.sm).foregroundStyle(ev.ink2)
                GeometryReader { geo in
                    ev.paper3.overlay(alignment: .leading) { ev.accent.frame(width: geo.size.width * progress) }
                }
                .frame(height: 4)
                .clipShape(Capsule())
                .accessibilityHidden(true)
                .onAppear {
                    progress = 0
                    withAnimation(.easeOut(duration: reduceMotion ? 0.3 : 1.4)) { progress = 1 }
                }
            } else if let card = model.card {
                done(card)
            } else {
                Text("Ready when you are").evDisplay(EvText.lg).foregroundStyle(ev.ink).accessibilityAddTraits(.isHeader)
                Text("Run the ATS scan to see your \(page.what) the way hiring software reads it: a score, and the \(page.noun)s worth changing, marked on the page.")
                    .evFont(EvText.sm).foregroundStyle(ev.ink2)
                Button("Run ATS scan") { run() }
                    .buttonStyle(EvButtonStyle(.primary, large: true))
                    .frame(maxWidth: .infinity)
                    .padding(.top, EvSpace.xxs)
                reviewButton
            }
        }
        .padding(EvSpace.md)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(ev.paper2, in: RoundedRectangle(cornerRadius: EvRadius.card, style: .continuous))
        .overlay { RoundedRectangle(cornerRadius: EvRadius.card, style: .continuous).strokeBorder(ev.rule, lineWidth: 1) }
        .accessibilityElement(children: .contain)
        .accessibilityLabel(model.card == nil ? "ATS scan" : "ATS scan result")
    }

    private func run() {
        Task {
            if let said = await model.runScan(reduceMotion: reduceMotion) { announce(said) }
        }
    }

    /// Owner only: Review with Claude, once signed in with a key and a model.
    @ViewBuilder private var reviewButton: some View {
        if model.canReview {
            Button(model.reviewing ? "Claude is reading…" : "Review with Claude") {
                announce("Claude is reading it.")
                Task { await model.runReview() }
            }
            .buttonStyle(EvButtonStyle(.standard))
            .frame(maxWidth: .infinity)
            .disabled(model.reviewing)
        }
    }

    @ViewBuilder private func done(_ card: EvScanCard) -> some View {
        HStack(alignment: .firstTextBaseline, spacing: EvSpace.xs) {
            Text("\(card.score)").evDisplay(EvText.xxxl).foregroundStyle(ev.ink).monospacedDigit()
            Text("of 100").evFont(EvText.xs).foregroundStyle(ev.muted)
            EvTag(card.grade, card.grade == "Strong" ? .good : card.grade == "Good" ? .inLibrary : .warn)
        }
        .padding(.bottom, EvSpace.sm)
        .frame(maxWidth: .infinity, alignment: .leading)
        .overlay(alignment: .bottom) { ev.rule.frame(height: 1) }
        .accessibilityElement(children: .combine)
        .accessibilityLabel("Score \(card.score) of 100, \(card.grade)")
        HStack(spacing: EvSpace.xs) {
            Button("Re-scan") { run() }
                .buttonStyle(EvButtonStyle(card.stale ? .primary : .standard))
                .frame(maxWidth: .infinity)
            if model.files != nil {
                Button(model.exporting ? "Making the PDF…" : "Share PDF") { Task { await model.share(.pdf) } }
                    .buttonStyle(EvButtonStyle(card.stale ? .standard : .primary))
                    .frame(maxWidth: .infinity)
                    .disabled(model.exporting)
            }
        }
        reviewButton
        VStack(alignment: .leading, spacing: EvSpace.xxs) {
            Text(card.heading).evDisplay(EvText.lg).foregroundStyle(ev.ink).accessibilityAddTraits(.isHeader)
            Text(card.body).evFont(EvText.sm).foregroundStyle(ev.ink2)
        }
        if !card.open.isEmpty {
            VStack(spacing: EvSpace.xxs) {
                ForEach(card.open) { f in
                    Button { onJump(f.id) } label: {
                        VStack(alignment: .leading, spacing: EvSpace.xxxs) {
                            Text(f.text).evFont(EvText.sm).foregroundStyle(ev.ink).lineLimit(1)
                            Text(f.note).evFont(EvText.xs).foregroundStyle(ev.muted).multilineTextAlignment(.leading)
                        }
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .padding(.horizontal, EvSpace.sm)
                        .padding(.vertical, EvSpace.xs)
                        .background(ev.paper, in: RoundedRectangle(cornerRadius: EvRadius.control, style: .continuous))
                        .overlay { RoundedRectangle(cornerRadius: EvRadius.control, style: .continuous).strokeBorder(ev.rule, lineWidth: 1) }
                        .contentShape(Rectangle())
                    }
                    .buttonStyle(.plain)
                    .accessibilityHint("Shows it on the page")
                }
            }
        }
        VStack(alignment: .leading, spacing: EvSpace.xs) {
            Button {
                checksOpen.toggle()
            } label: {
                HStack(spacing: EvSpace.xs) {
                    Image(systemName: "chevron.right").font(.system(size: 12, weight: .semibold)).rotationEffect(.degrees(checksOpen ? 90 : 0)).accessibilityHidden(true)
                    Text("All \(card.checks.count) checks").evFont(EvText.sm, weight: .semibold)
                }
                .foregroundStyle(ev.ink2)
                .frame(minHeight: 44)
            }
            .buttonStyle(.plain)
            .accessibilityValue(checksOpen ? "Shown" : "Hidden")
            if checksOpen {
                ForEach(card.checks, id: \.label) { c in
                    VStack(alignment: .leading, spacing: EvSpace.xxs) {
                        EvTag(c.statusLabel, c.status == "pass" ? .good : c.status == "warn" ? .warn : .bad)
                        (Text(c.label + ". ").bold() + Text(c.detail)).evFont(EvText.sm).foregroundStyle(ev.ink2)
                    }
                    .accessibilityElement(children: .combine)
                }
            }
        }
        if model.files != nil {
            HStack(spacing: EvSpace.xxs) {
                Text("Also as").foregroundStyle(ev.ink2)
                Button("Word") { Task { await model.share(.docx) } }.foregroundStyle(ev.accent).underline()
                Text("or").foregroundStyle(ev.ink2)
                Button("plain text") { Task { await model.share(.txt) } }.foregroundStyle(ev.accent).underline()
            }
            .evFont(EvText.sm)
            .frame(minHeight: 44)
            .disabled(model.exporting)
        }
    }
}

/// Say something to VoiceOver.
@MainActor func announce(_ text: String) {
    #if canImport(UIKit)
    UIAccessibility.post(notification: .announcement, argument: text)
    #endif
}

@MainActor var voiceOverRunning: Bool {
    #if canImport(UIKit)
    UIAccessibility.isVoiceOverRunning
    #else
    false
    #endif
}

// MARK: The document

extension EvPalette {
    /// The palette on the white document: the theme's mark colour on paper that's white in every theme.
    var onDocument: EvPalette {
        EvPalette(paper: EvDoc.paper, paper2: EvDoc.hover, paper3: EvDoc.press, ink: EvDoc.ink, ink2: EvDoc.ink2, muted: EvDoc.muted, rule: EvDoc.rule, rule2: EvDoc.rule,
                  accent: docMark, accentInk: EvDoc.paper, accentSoft: docMarkSoft, accentSoftInk: docMark, focus: docMark, good: good, warn: EvDoc.warn, warnSoft: EvDoc.warnSoft,
                  docMark: docMark, docMarkSoft: docMarkSoft, swatches: swatches, light: true, monospace: false)
    }
}

/// The resume or letter on white paper.
struct DocPaper: View {
    let model: DocumentModel
    let doc: EvDocument
    let page: EvDocPage
    @Environment(\.ev) private var theme

    var body: some View {
        let ev = theme.onDocument
        VStack(alignment: .leading, spacing: 0) {
            Text(page.name).evDisplay(26.6).foregroundStyle(ev.ink)
            if page.kind == .resume {
                resume
            } else {
                letter
            }
        }
        .padding(.horizontal, 18)
        .padding(.top, 28)
        .padding(.bottom, 36)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(EvDoc.paper, in: RoundedRectangle(cornerRadius: 4))
        .overlay { RoundedRectangle(cornerRadius: 4).strokeBorder(EvDoc.rule, lineWidth: 1) }
        .environment(\.ev, ev)
        .environment(\.colorScheme, .light)
        .accessibilityElement(children: .contain)
        .accessibilityLabel(page.kind == .resume ? "Resume" : "Cover letter")
    }

    @ViewBuilder private var resume: some View {
        let ev = theme.onDocument
        if !page.headline.isEmpty {
            Text(page.headline).evFont(14.7).foregroundStyle(ev.ink2).padding(.top, EvSpace.xxxs)
        }
        if !page.contact.isEmpty {
            EvFlow(spacing: EvSpace.xs) {
                ForEach(page.contact, id: \.self) { Text($0).evFont(11.9).foregroundStyle(ev.muted) }
            }
            .padding(.top, EvSpace.xs)
        }
        section("Summary") { DocLineRow(model: model, id: "summary", text: doc.text("summary"), bullet: false, movable: false) }
        if doc.groups.contains(where: { $0.kind == "role" }) {
            section("Experience") { groups("role") }
        }
        if doc.groups.contains(where: { $0.kind == "project" }) {
            section("Projects") { groups("project") }
        }
        section("Skills") { DocLineRow(model: model, id: "skills", text: doc.text("skills"), bullet: false, movable: false) }
        if !page.education.isEmpty {
            section("Education") {
                ForEach(page.education) { c in
                    HStack(alignment: .firstTextBaseline) {
                        Text(c.text).foregroundStyle(ev.ink)
                        Spacer(minLength: EvSpace.md)
                        Text(c.year).foregroundStyle(ev.muted)
                    }
                    .evFont(14)
                    .accessibilityElement(children: .combine)
                }
            }
        }
        if page.noPosting {
            empty("This opportunity has no posting text.").padding(.top, EvSpace.md)
        }
    }

    @ViewBuilder private var letter: some View {
        let ev = theme.onDocument
        if !page.contact.isEmpty {
            EvFlow(spacing: EvSpace.xs) {
                ForEach(page.contact, id: \.self) { Text($0).evFont(11.9).foregroundStyle(ev.muted) }
            }
            .padding(.top, EvSpace.xs)
        }
        VStack(alignment: .leading, spacing: 0) {
            ForEach(page.to, id: \.self) { Text($0) }
        }
        .evFont(14).foregroundStyle(ev.ink2).padding(.top, 28)
        Text(page.greeting).evFont(14).foregroundStyle(ev.ink).padding(.top, 22).padding(.bottom, 10)
        let paras = doc.groups.first?.bullets ?? []
        VStack(alignment: .leading, spacing: 10) {
            if paras.isEmpty {
                empty("No paragraphs left. Undo, or add one from your library.").docDrop(model, group: 0)
            } else {
                ForEach(paras) { p in DocLineRow(model: model, id: p.id, text: p.text, bullet: false, movable: true) }
            }
        }
        VStack(alignment: .leading, spacing: 0) {
            Text(page.signoff)
            Text(page.signName)
        }
        .evFont(14).foregroundStyle(ev.ink).padding(.top, 18)
        .accessibilityElement(children: .combine)
    }

    private func section<Content: View>(_ title: String, @ViewBuilder content: () -> Content) -> some View {
        let ev = theme.onDocument
        return VStack(alignment: .leading, spacing: 0) {
            Text(title).evFont(13.3, weight: .bold).foregroundStyle(ev.ink)
                .frame(maxWidth: .infinity, alignment: .leading)
                .padding(.bottom, EvSpace.xxs)
                .overlay(alignment: .bottom) { ev.ink.frame(height: 1) }
                .padding(.bottom, 10)
                .accessibilityAddTraits(.isHeader)
            content()
        }
        .padding(.top, 26)
    }

    private func groups(_ kind: String) -> some View {
        let ev = theme.onDocument
        return VStack(alignment: .leading, spacing: EvSpace.md) {
            ForEach(Array(doc.groups.enumerated()).filter { $0.element.kind == kind }, id: \.element.id) { gi, g in
                VStack(alignment: .leading, spacing: 0) {
                    HStack(alignment: .firstTextBaseline, spacing: EvSpace.md) {
                        Text(kind == "role" ? g.title : g.org).evFont(14, weight: .semibold).foregroundStyle(ev.ink)
                        Spacer(minLength: 0)
                        Text(g.dates).evFont(12.6).foregroundStyle(ev.muted).lineLimit(1).fixedSize()
                    }
                    .accessibilityElement(children: .combine)
                    .accessibilityAddTraits(.isHeader)
                    if kind == "role" {
                        Text(g.org + (g.location.map { $0.isEmpty ? "" : ", \($0)" } ?? "")).evFont(13.3).foregroundStyle(ev.ink2).padding(.bottom, EvSpace.xxs)
                    }
                    if g.bullets.isEmpty {
                        empty("No lines here. Drag one in, or this role shows as a title only.").docDrop(model, group: gi)
                    } else {
                        ForEach(g.bullets) { b in DocLineRow(model: model, id: b.id, text: b.text, bullet: true, movable: true) }
                    }
                }
            }
        }
    }

    private func empty(_ text: String) -> some View {
        let ev = theme.onDocument
        return Text(text)
            .evFont(12.6).foregroundStyle(ev.muted)
            .padding(.horizontal, 10).padding(.vertical, 6)
            .frame(maxWidth: .infinity, alignment: .leading)
            .overlay { RoundedRectangle(cornerRadius: EvRadius.item).strokeBorder(ev.rule, style: StrokeStyle(lineWidth: 1, dash: [4, 3])) }
    }
}

extension View {
    /// Lines dropped here go to the end of group `group`.
    func docDrop(_ model: DocumentModel, group: Int) -> some View {
        dropDestination(for: String.self) { items, _ in
            guard let id = items.first else { return false }
            Task { await model.drop(id, intoGroup: group) }
            return true
        }
    }
}

/// One line on the document (`.item` on the web).
struct DocLineRow: View {
    let model: DocumentModel
    let id: String
    let text: String
    let bullet: Bool
    let movable: Bool
    @State private var height: CGFloat = 0
    @State private var targeted = false
    @Environment(\.ev) private var ev

    var body: some View {
        if model.mode == .edit(id) {
            EvEditLine(text: text, onSave: { t in Task { await model.saveEdit(id, t) } }, onCancel: { model.closeMode() })
                .id(id)
        } else {
            row.id(id)
        }
    }

    private var preview: String? {
        guard model.mode.id == id, let pick = model.replacePick else { return nil }
        return model.alts[id]?.first { $0.id == pick }?.text
    }

    @ViewBuilder private var row: some View {
        let note = lineNote
        let flagged = note != nil && note?.stale == false
        let selected = model.mode.id == id && model.sheet != nil
        let shown = preview ?? text
        let base = VStack(alignment: .leading, spacing: EvSpace.xxxs) {
            HStack(alignment: .firstTextBaseline, spacing: 0) {
                if bullet {
                    Circle().fill(ev.ink).frame(width: 4, height: 4).frame(width: 18, alignment: .center).alignmentGuide(.firstTextBaseline) { $0.height / 2 + 4 }
                        .accessibilityHidden(true)
                }
                if shown.isEmpty {
                    Text("Nothing here, so it's left off your \(model.kind == .resume ? "resume" : "letter"). Edit it to write one.").evFont(14).italic().foregroundStyle(ev.muted)
                        .frame(maxWidth: .infinity, alignment: .leading)
                } else {
                    Text(shown).evFont(14).foregroundStyle(ev.ink)
                        .frame(maxWidth: .infinity, alignment: .leading)
                }
            }
            if preview != nil {
                EvTag("Preview", .inLibrary).padding(.leading, bullet ? 18 : 0)
            } else if let note {
                Text(note.text).evFont(13).foregroundStyle(note.stale ? ev.muted : EvDoc.warn).padding(.leading, bullet ? 18 : 0)
            }
        }
        .padding(.vertical, 3)
        .padding(.horizontal, EvSpace.xs)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(fill(selected: selected || preview != nil, flagged: flagged), in: RoundedRectangle(cornerRadius: EvRadius.item, style: .continuous))
        .overlay(alignment: .leading) { if flagged { EvDoc.warnLine.frame(width: 3) } }
        .overlay { if selected || preview != nil { RoundedRectangle(cornerRadius: EvRadius.item, style: .continuous).strokeBorder(ev.accent, lineWidth: 1) } }
        .clipShape(RoundedRectangle(cornerRadius: EvRadius.item, style: .continuous))
        .overlay(alignment: .top) { if targeted { ev.accent.frame(height: 2).offset(y: -2) } }
        .padding(.horizontal, -EvSpace.xs)
        .contentShape(Rectangle())
        .background { GeometryReader { g in Color.clear.onAppear { height = g.size.height }.onChange(of: g.size.height) { _, h in height = h } } }
        .onTapGesture { Task { await model.openMenu(id) } }
        .accessibilityElement(children: .combine)
        .accessibilityAddTraits(.isButton)
        .accessibilityHint("Opens its options")
        .accessibilityIdentifier("doc-line")
        .animation(.easeOut(duration: 0.3), value: model.flash == id)

        if movable {
            base
                .draggable(id) {
                    Text(text).evFont(14).foregroundStyle(EvDoc.ink).lineLimit(3)
                        .padding(EvSpace.xs)
                        .frame(maxWidth: 320, alignment: .leading)
                        .background(EvDoc.paper, in: RoundedRectangle(cornerRadius: EvRadius.item))
                }
                .dropDestination(for: String.self) { items, location in
                    guard let dragged = items.first else { return false }
                    Task { await model.drop(dragged, on: id, after: location.y > height / 2) }
                    return true
                } isTargeted: { targeted = $0 }
        } else {
            base
        }
    }

    /// The scan's note and Claude's, as DocEditor.tsx's flagOf puts them together.
    private var lineNote: (text: String, stale: Bool)? {
        let scan = model.card?.notes[id]
        guard let claude = model.claudeNotes[id] else { return scan.map { ($0.text, $0.stale) } }
        return ([scan?.stale == false ? scan?.text : nil, claude].compactMap { $0 }.joined(separator: " "), false)
    }

    private func fill(selected: Bool, flagged: Bool) -> Color {
        if selected || model.flash == id { return ev.accentSoft }
        if flagged { return EvDoc.warnSoft }
        return .clear
    }
}

// MARK: Replace

/// Pick another wording from the library (ReplacePanel.tsx as a phone sheet). The pick previews on the page; nothing changes until "Use this".
struct EvReplaceSheet: View {
    let noun: String
    let label: String
    let current: String
    let alts: [EvDocAlternative]
    let pick: String?
    let onPick: (String) -> Void
    let onConfirm: () -> Void
    let onClose: () -> Void
    @Environment(\.ev) private var ev

    var body: some View {
        VStack(spacing: 0) {
            HStack {
                Text("Replace this \(noun)").evDisplay(EvText.lg).foregroundStyle(ev.ink).accessibilityAddTraits(.isHeader)
                Spacer()
                Button("Close", action: onClose).buttonStyle(.evQuiet)
            }
            .padding(.leading, EvSpace.lg)
            .padding(.trailing, EvSpace.md)
            .padding(.top, EvSpace.md)
            .padding(.bottom, EvSpace.xs)
            ScrollView {
                VStack(alignment: .leading, spacing: EvSpace.xs) {
                    Text(label).evFont(EvText.xs, weight: .semibold).foregroundStyle(ev.muted)
                    Text(current).evFont(EvText.sm).foregroundStyle(ev.ink2)
                        .padding(EvSpace.sm)
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .background(ev.paper2, in: RoundedRectangle(cornerRadius: EvRadius.control, style: .continuous))
                    Text(alts.first?.fit == "Suggested by Claude" ? "Claude's wording, then your library, closest to this job first" : "From your library, closest to this job first")
                        .evFont(EvText.xs, weight: .semibold).foregroundStyle(ev.muted).padding(.top, EvSpace.xs)
                    if alts.isEmpty {
                        Text("Your library has nothing else for this \(noun) yet.").evFont(EvText.sm).foregroundStyle(ev.muted)
                    }
                    ForEach(alts) { a in option(a) }
                }
                .padding(.horizontal, EvSpace.lg)
                .padding(.bottom, EvSpace.md)
            }
            HStack(spacing: EvSpace.xs) {
                Button("Keep current", action: onClose).buttonStyle(.ev).frame(maxWidth: .infinity)
                Button("Use this \(noun)", action: onConfirm).buttonStyle(.evPrimary).frame(maxWidth: .infinity).disabled(pick == nil)
            }
            .padding(.horizontal, EvSpace.md)
            .padding(.vertical, EvSpace.sm)
            .overlay(alignment: .top) { ev.rule.frame(height: 1) }
        }
        .background(ev.paper)
        .presentationDetents([.medium, .large])
        .presentationDragIndicator(.visible)
        .presentationBackground(ev.paper)
        .presentationBackgroundInteraction(.enabled(upThrough: .medium))
    }

    private func option(_ a: EvDocAlternative) -> some View {
        let on = pick == a.id
        return Button { onPick(a.id) } label: {
            VStack(alignment: .leading, spacing: EvSpace.xs) {
                Text(a.text).evFont(EvText.sm).foregroundStyle(ev.ink).multilineTextAlignment(.leading)
                EvFlow(spacing: EvSpace.xxs) {
                    Text(a.source).evFont(EvText.xs).foregroundStyle(ev.muted)
                    EvTag(a.fit, a.fit == "Strong match" ? .inLibrary : .out)
                    ForEach(a.matches, id: \.self) { EvTag($0) }
                }
            }
            .padding(EvSpace.sm)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(on ? ev.accentSoft : ev.paper, in: RoundedRectangle(cornerRadius: EvRadius.control, style: .continuous))
            .overlay { RoundedRectangle(cornerRadius: EvRadius.control, style: .continuous).strokeBorder(on ? ev.accent : ev.rule, lineWidth: on ? 2 : 1) }
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityAddTraits(on ? [.isSelected] : [])
    }
}

// MARK: Share

/// The system share sheet for a file: Save to Files, Mail, Messages, AirDrop, Copy.
struct EvShareSheet: View {
    let url: URL

    var body: some View {
        #if canImport(UIKit)
        EvActivityView(url: url).ignoresSafeArea()
        #else
        ShareLink(item: url)
        #endif
    }
}

#if canImport(UIKit)
private struct EvActivityView: UIViewControllerRepresentable {
    let url: URL
    func makeUIViewController(context: Context) -> UIActivityViewController {
        UIActivityViewController(activityItems: [url], applicationActivities: nil)
    }
    func updateUIViewController(_ controller: UIActivityViewController, context: Context) {}
}
#endif

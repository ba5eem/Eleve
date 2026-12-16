import SwiftUI
import UIKit
import EleveCore
import EleveEngine
import EleveUI

/// The packet: posting, match, resume, letter and send in one screen, edited
/// on the document. The iPhone version of the web app's packet
/// (src/components/packet/Packet.tsx).
struct PacketScreen: View {
    @Environment(AppStore.self) private var store
    @Environment(Router.self) private var router
    @State private var model: PacketModel
    @State private var share: [URL]?
    @State private var mail: [URL]?

    init(request: PacketRequest) {
        _model = State(initialValue: PacketModel(request: request))
    }

    var body: some View {
        Group {
            switch model.phase {
            case .building:
                BuildingView()
            case .missing:
                ContentUnavailableView {
                    Label("That application isn't here", systemImage: "questionmark.folder")
                } description: {
                    Text("It may have been deleted. Everything lives only on the device it was made on.")
                } actions: {
                    Button("Paste a job") { router.home() }
                }
            case .failed(let message):
                ContentUnavailableView {
                    Label("Couldn't build this packet", systemImage: "exclamationmark.triangle")
                } description: {
                    Text("Something went wrong reading the posting. Go back and paste it again.\n\(message)")
                } actions: {
                    Button("Back to paste") { router.home() }
                }
            case .ready:
                if let view = model.view { content(view) }
            }
        }
        .background(Theme.bg)
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItem(placement: .primaryAction) {
                Button("New job") { router.home() }
            }
        }
        .task { await model.load(store) }
        .overlay(alignment: .bottom) { ToastView(text: $model.toast) }
        .sheet(item: Binding(get: { share.map(FileList.init) }, set: { if $0 == nil { share = nil } })) { list in
            ActivitySheet(items: list.urls) { completed in
                if completed { model.sent(list.urls.first?.pathExtension == "docx" ? .docx : .pdf) }
            }
            .presentationDetents([.medium, .large])
        }
        .sheet(item: Binding(get: { mail.map(FileList.init) }, set: { if $0 == nil { mail = nil } })) { list in
            MailSheet(subject: "Application: \(model.view?.job.title ?? "")", body: model.view?.letter ?? "", attachments: list.urls) { sent in
                if sent { model.sent(.email) }
            }
            .ignoresSafeArea()
        }
    }

    // MARK: Layout

    private func content(_ view: PacketView) -> some View {
        ScrollViewReader { scroller in
            ScrollView {
                VStack(alignment: .leading, spacing: 14) {
                    header(view)
                    if let via = model.offer { SaveOffer(via: via, existing: model.applicationID != nil, save: save, dismiss: { model.offer = nil }) }
                    StageTabs(selection: $model.stage)
                        .id("stages")
                    panel(view) { withAnimation { scroller.scrollTo("scan", anchor: .top) } }
                        .id(model.stage)
                        .transition(.opacity.combined(with: .offset(y: 4)))
                    FitTile(score: view.score, change: view.change, count: model.changeCount) {
                        withAnimation(.easeOut(duration: 0.2)) { model.stage = .match }
                        withAnimation { scroller.scrollTo("stages", anchor: .top) }
                    }
                    ShapeTile(score: view.score)
                    ScanTile(scan: view.scan)
                        .id("scan")
                    quickSend(view)
                }
                .padding(.horizontal, Theme.pagePadding)
                .padding(.bottom, 32)
                .frame(maxWidth: Theme.readableWidth + 2 * Theme.pagePadding)
                .frame(maxWidth: .infinity)
                .animation(.easeOut(duration: 0.2), value: model.stage)
            }
        }
    }

    private func header(_ view: PacketView) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            if let frozen = view.frozen {
                let status = model.applicationID.flatMap { store.application($0)?.summary.status }
                SectionLabel("\(status == .saved ? "Saved" : "Sent") \(frozen.date.formatted(.relative(presentation: .named))) · frozen as it left")
            } else {
                SectionLabel("Your packet")
            }
            (Text(view.job.title.isEmpty ? "Untitled role" : view.job.title)
                + Text(view.job.company.isEmpty ? "" : " at \(view.job.company)").foregroundStyle(Theme.muted))
                .displayFont(size: 34)
                .fixedSize(horizontal: false, vertical: true)
                .accessibilityAddTraits(.isHeader)
            if let id = model.applicationID, let app = store.application(id) {
                StatusMenu(status: app.summary.status) { status in
                    Task {
                        do { try await store.setStatus(id, status) } catch { model.toast = "Couldn't change the status: \(error)" }
                    }
                }
            }
        }
        .padding(.top, 4)
    }

    @ViewBuilder
    private func panel(_ view: PacketView, showScan: @escaping () -> Void) -> some View {
        VStack(alignment: .leading, spacing: 0) {
            switch model.stage {
            case .posting: PostingStage(view: view, posting: model.posting, url: model.url)
            case .match: MatchStage(view: view) { router.push(.library) }
            case .resume:
                if let editor = view.editor {
                    EditBar(canUndo: !model.undo.isEmpty, undoLabel: model.undo.last?.label, undo: { model.undoLast(store) }, startOver: { model.startOver(store) })
                    ResumeEditorView(editor: editor, model: model)
                } else {
                    FrozenText(title: "Resume", text: view.resumeText)
                }
            case .letter:
                if let editor = view.editor {
                    EditBar(canUndo: !model.undo.isEmpty, undoLabel: model.undo.last?.label, undo: { model.undoLast(store) }, startOver: { model.startOver(store) })
                    LetterEditorView(letter: editor.letter, model: model)
                } else {
                    FrozenText(title: "Cover letter", text: view.letter)
                }
            case .send:
                SendStage(frozen: view.frozen != nil, scan: view.scan, busy: model.busy, showScan: showScan, action: send, copy: copy(resume:))
            }
            StageFooter(stage: $model.stage)
        }
        .tile(model.stage.color, padding: 16)
    }

    private func quickSend(_ view: PacketView) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            SectionLabel("Send")
            Button { send(.pdf) } label: { Text(model.busy == .pdf ? "Making PDFs…" : "Save or share PDFs") }
                .buttonStyle(.eleveGo)
            HStack(spacing: 8) {
                Button("Word") { send(.docx) }.buttonStyle(.eleveSoft)
                Button("Email") { send(.email) }.buttonStyle(.eleveSoft)
            }
            HStack(spacing: 8) {
                Button("Copy resume") { copy(resume: true) }.buttonStyle(.eleveSoft)
                Button("Copy letter") { copy(resume: false) }.buttonStyle(.eleveSoft)
            }
        }
        .disabled(model.busy != nil)
        .tile(Theme.stSend, padding: 16)
    }

    // MARK: Actions

    private func send(_ via: SendVia) {
        guard let view = model.view, model.busy == nil else { return }
        switch via {
        case .copy: copy(resume: true)
        case .pdf, .docx, .share, .email:
            model.busy = via
            Task {
                defer { model.busy = nil }
                do {
                    let files = try await PacketFiles.make(via == .docx ? .docx : .pdf, view: view, resume: model.resume, store: store)
                    if via == .email {
                        if MailSheet.canSend {
                            mail = files
                        } else {
                            let subject = "Application: \(view.job.title)"
                            var parts = URLComponents(string: "mailto:")!
                            parts.queryItems = [URLQueryItem(name: "subject", value: subject), URLQueryItem(name: "body", value: view.letter)]
                            if let url = parts.url, await UIApplication.shared.open(url) { model.sent(.email) }
                            else { model.toast = "No mail app is set up. Use Save or share PDFs instead." }
                        }
                    } else {
                        share = files
                    }
                } catch {
                    model.toast = "That didn't work. Try again, or use another option."
                }
            }
        }
    }

    private func copy(resume: Bool) {
        guard let view = model.view else { return }
        UIPasteboard.general.string = resume ? view.resumeText : view.letter
        model.toast = resume ? "Resume copied as plain text." : "Letter copied."
        model.sent(.copy)
    }

    private func save(_ status: AppStatus) {
        Task {
            if let id = await model.save(store, status: status) { router.replaceTop(withApplication: id) }
        }
    }
}

private struct FileList: Identifiable {
    let urls: [URL]
    var id: String { urls.map(\.absoluteString).joined(separator: "|") }
}

// MARK: Building

/// What you get, while the packet is assembled: the four stages after the posting.
private struct BuildingView: View {
    @State private var grow = false
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 12) {
                SectionLabel("Building your packet")
                ForEach(Array(PacketStage.allCases.dropFirst().enumerated()), id: \.element) { i, stage in
                    HStack(spacing: 16) {
                        Text(stage.number).displayFont(size: 28).frame(width: 44, alignment: .leading)
                        VStack(alignment: .leading, spacing: 8) {
                            Text(stage.label).scaledFont(size: 16, weight: .semibold)
                            GeometryReader { geo in
                                ZStack(alignment: .leading) {
                                    Capsule().fill(Theme.rule)
                                    Capsule().fill(Theme.tangerine).frame(width: grow || reduceMotion ? geo.size.width : 0)
                                        .animation(.easeOut(duration: 0.35).delay(Double(i) * 0.12), value: grow)
                                }
                            }
                            .frame(height: 6)
                        }
                    }
                    .tile(stage.color, padding: 18)
                }
            }
            .padding(Theme.pagePadding)
            .frame(maxWidth: Theme.readableWidth + 2 * Theme.pagePadding)
            .frame(maxWidth: .infinity)
        }
        .onAppear { grow = true }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("Building your packet")
    }
}

// MARK: Stages

private struct StageTabs: View {
    @Binding var selection: PacketStage

    var body: some View {
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: 8) {
                ForEach(PacketStage.allCases) { stage in
                    let on = stage == selection
                    Button {
                        selection = stage
                    } label: {
                        HStack(spacing: 8) {
                            Text(stage.number).displayFont(size: 17)
                            Text(stage.label).scaledFont(size: 15, weight: .semibold)
                        }
                        .foregroundStyle(on ? Theme.text : Theme.muted)
                        .padding(.horizontal, 14)
                        .frame(minHeight: 44)
                        .background(on ? stage.color : Theme.text.opacity(0.06), in: RoundedRectangle(cornerRadius: Theme.controlRadius, style: .continuous))
                    }
                    .buttonStyle(.plain)
                    .accessibilityAddTraits(on ? [.isSelected, .isButton] : .isButton)
                    .accessibilityIdentifier("Stage-\(stage.rawValue)")
                }
            }
            .padding(.vertical, 2)
        }
        .sensoryFeedback(.selection, trigger: selection)
    }
}

private struct StageFooter: View {
    @Binding var stage: PacketStage

    var body: some View {
        let all = PacketStage.allCases
        let i = all.firstIndex(of: stage) ?? 0
        HStack(spacing: 8) {
            if i > 0 {
                Button("Back: \(all[i - 1].label)") { stage = all[i - 1] }.buttonStyle(.eleveSoftSmall)
            }
            Spacer(minLength: 0)
            if i < all.count - 1 {
                Button { stage = all[i + 1] } label: {
                    Text("Next: \(all[i + 1].label)")
                        .scaledFont(size: 14, weight: .semibold)
                        .foregroundStyle(Theme.onAccent)
                        .padding(.horizontal, 12)
                        .frame(minHeight: 36)
                        .background(Theme.accent, in: RoundedRectangle(cornerRadius: 10, style: .continuous))
                }
                .buttonStyle(.plain)
            }
        }
        .padding(.top, 20)
    }
}

private struct EditBar: View {
    let canUndo: Bool
    let undoLabel: String?
    let undo: () -> Void
    let startOver: () -> Void
    @State private var confirming = false

    var body: some View {
        HStack(spacing: 8) {
            Text("Tap any line to change it.").scaledFont(size: 13).foregroundStyle(Theme.muted)
            Spacer(minLength: 4)
            Button("Undo", action: undo)
                .buttonStyle(.eleveSoftSmall)
                .disabled(!canUndo)
                .accessibilityLabel(undoLabel.map { "Undo: \($0)" } ?? "Undo")
            Button("Start over") { confirming = true }
                .buttonStyle(.eleveSoftSmall)
        }
        .padding(.bottom, 14)
        .confirmationDialog("Start over from your library?", isPresented: $confirming, titleVisibility: .visible) {
            Button("Start over", action: startOver)
        } message: {
            Text("Your edits to this packet go back to what your library gives. You can undo it.")
        }
    }
}

// MARK: Posting

private struct PostingStage: View {
    let view: PacketView
    let posting: String
    let url: String
    @State private var showPosting = false

    var body: some View {
        let job = view.job
        VStack(alignment: .leading, spacing: 16) {
            Text("What they asked for").displayFont(size: 28).accessibilityAddTraits(.isHeader)
            LazyVGrid(columns: [GridItem(.flexible(), spacing: 8), GridItem(.flexible(), spacing: 8)], spacing: 8) {
                fact("Role", job.title.isEmpty ? "Not found" : job.title)
                fact("Company", job.company.isEmpty ? "Not found" : job.company)
                if !job.level.isEmpty { fact("Level", job.level.capitalized) }
                if let years = job.yearsRequired { fact("Years asked", "\(years)+") }
            }
            if !url.isEmpty, let link = URL(string: url.lowercased().hasPrefix("http") ? url : "https://\(url)") {
                HStack(spacing: 8) {
                    SectionLabel("Link")
                    Link(url, destination: link).scaledFont(size: 15).lineLimit(1)
                }
            }
            list("Required", job.required)
            list("Nice to have", job.preferred)
            list("What you'd do", job.responsibilities)
            if !job.keywords.isEmpty {
                VStack(alignment: .leading, spacing: 8) {
                    SectionLabel("Keywords")
                    ChipFlow { ForEach(job.keywords, id: \.self) { Chip($0, kind: .role) } }
                }
            }
            if !posting.isEmpty {
                DisclosureGroup(isExpanded: $showPosting) {
                    Text(posting).scaledFont(size: 14).textSelection(.enabled).washed(padding: 14, radius: 12).padding(.top, 8)
                } label: {
                    Text("The posting as pasted").scaledFont(size: 15, weight: .semibold).foregroundStyle(Theme.text)
                }
                .tint(Theme.text)
            }
        }
    }

    private func fact(_ label: String, _ value: String) -> some View {
        VStack(alignment: .leading, spacing: 2) {
            SectionLabel(label)
            Text(value).scaledFont(size: 15, weight: .semibold).lineLimit(2)
        }
        .washed(padding: 12)
    }

    @ViewBuilder
    private func list(_ title: String, _ items: [String]) -> some View {
        if !items.isEmpty {
            VStack(alignment: .leading, spacing: 6) {
                SectionLabel("\(title) · \(items.count)")
                ForEach(Array(items.enumerated()), id: \.offset) { _, item in
                    Text(item).scaledFont(size: 15).washed(padding: 10, radius: 12)
                }
            }
        }
    }
}

// MARK: Match

private struct Lane: Identifiable {
    let id: String
    let label: String
    let hint: String
    let color: Color
    let items: [PacketView.Requirement]
}

private func lanes(_ s: PacketView.Score) -> [Lane] {
    [
        Lane(id: "shown", label: "Shown", hint: "Backed by a line on the resume", color: Theme.good, items: s.shown),
        Lane(id: "partly", label: "Partly", hint: "Listed or related, not yet shown in a line", color: Theme.tangerine, items: s.partly),
        Lane(id: "missing", label: "Missing", hint: "Nothing in your library backs it", color: Theme.bad, items: s.missing),
    ]
}

private func formula(_ s: PacketView.Score) -> String {
    "\(s.weights.coverage.formatted()) × coverage \(s.coverage) + \(s.weights.keywords.formatted()) × keywords \(s.keywords)"
}

private struct MatchStage: View {
    let view: PacketView
    let openLibrary: () -> Void

    var body: some View {
        let s = view.score
        VStack(alignment: .leading, spacing: 16) {
            HStack(alignment: .lastTextBaseline, spacing: 14) {
                Text("\(s.alignment)").displayFont(size: 88).monospacedDigit()
                    .accessibilityLabel("Fit \(s.alignment)")
                VStack(alignment: .leading, spacing: 4) {
                    Text("**Fit** = \(formula(s))").scaledFont(size: 14)
                    Text("Fixed rules, shown in full. Not a prediction of how any employer ranks you.")
                        .scaledFont(size: 13).foregroundStyle(Theme.muted)
                }
            }
            ForEach(lanes(s)) { lane in
                VStack(alignment: .leading, spacing: 8) {
                    HStack(spacing: 8) {
                        Circle().fill(lane.color).frame(width: 10, height: 10).accessibilityHidden(true)
                        Text("\(lane.label) · \(lane.items.count)").scaledFont(size: 16, weight: .semibold)
                    }
                    Text(lane.hint).scaledFont(size: 13).foregroundStyle(Theme.muted)
                    if lane.items.isEmpty {
                        Text("None").scaledFont(size: 14).foregroundStyle(Theme.muted)
                    }
                    ForEach(lane.items) { r in
                        VStack(alignment: .leading, spacing: 2) {
                            Text(r.text).scaledFont(size: 14)
                            Text(r.why).scaledFont(size: 12).foregroundStyle(Theme.muted)
                        }
                    }
                }
                .washed(padding: 14, radius: 16)
            }
            if let m = view.matched {
                skills("Skills you show", m.skills)
                skills("Related", m.related)
                skills("Missing", m.missing)
            }
            VStack(alignment: .leading, spacing: 8) {
                Text("**Never invented.** Every line comes from your library. To close a gap, add real experience in the library and generate again.")
                    .scaledFont(size: 14)
                Button("Open the library", action: openLibrary).buttonStyle(.eleveSoftSmall)
            }
            .washed(padding: 14)
        }
    }

    private func skills(_ title: String, _ items: [String]) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            SectionLabel("\(title) · \(items.count)")
            if items.isEmpty {
                Text("None").scaledFont(size: 14).foregroundStyle(Theme.muted)
            } else {
                ChipFlow { ForEach(items, id: \.self) { Chip($0, kind: .role) } }
            }
        }
    }
}

// MARK: Send

private struct SendStage: View {
    let frozen: Bool
    let scan: PacketView.Scan
    let busy: SendVia?
    let showScan: () -> Void
    let action: (SendVia) -> Void
    let copy: (_ resume: Bool) -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            Text("Send it").displayFont(size: 28).accessibilityAddTraits(.isHeader)
            Text(frozen ? "This is the packet as it was sent. Sending again uses the same files." : "Once it's out, you can save it with the exact files you sent.")
                .scaledFont(size: 14).foregroundStyle(Theme.muted)
                .padding(.bottom, 6)
            ScanSummary(scan: scan, open: showScan)
            row("PDFs", "Resume and letter, to save to Files or share", .pdf, primary: true)
            row("Word", "Both as .docx, if you want to edit first", .docx)
            row("Email", "Your mail app, with the letter as the message", .email)
            HStack(spacing: 8) {
                Button("Copy resume") { copy(true) }.buttonStyle(.eleveSoft)
                Button("Copy letter") { copy(false) }.buttonStyle(.eleveSoft)
            }
        }
        .disabled(busy != nil)
    }

    private func row(_ title: String, _ hint: String, _ via: SendVia, primary: Bool = false) -> some View {
        Button { action(via) } label: {
            HStack(spacing: 12) {
                VStack(alignment: .leading, spacing: 2) {
                    Text(busy == via ? "Working…" : title).scaledFont(size: 16, weight: .semibold)
                    Text(hint).scaledFont(size: 13)
                }
                Spacer(minLength: 0)
                Image(systemName: "arrow.right").accessibilityHidden(true)
            }
            .foregroundStyle(primary ? Theme.onTangerine : Theme.text)
            .padding(.horizontal, 18)
            .frame(minHeight: 64)
            .background(primary ? Theme.tangerine : Theme.bg, in: RoundedRectangle(cornerRadius: 16, style: .continuous))
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
    }
}

/// A sent packet's resume or letter: the text exactly as it left.
private struct FrozenText: View {
    let title: String
    let text: String
    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            Text(title).displayFont(size: 28).accessibilityAddTraits(.isHeader)
            Text(text)
                .font(.custom("Helvetica", size: 14, relativeTo: .body))
                .foregroundStyle(Color(white: 0.1))
                .textSelection(.enabled)
                .padding(18)
                .frame(maxWidth: .infinity, alignment: .leading)
                .background(Color.white, in: RoundedRectangle(cornerRadius: 16, style: .continuous))
                .shadow(color: .black.opacity(0.18), radius: 20, y: 18)
        }
    }
}

// MARK: Fit and shape

private struct FitTile: View {
    let score: PacketView.Score
    let change: PacketView.Change?
    let count: Int
    let open: () -> Void

    var body: some View {
        Button(action: open) {
            VStack(alignment: .leading, spacing: 6) {
                SectionLabel("Fit for this job")
                HStack(alignment: .firstTextBaseline, spacing: 12) {
                    Text("\(score.alignment)").displayFont(size: 64).monospacedDigit().contentTransition(.numericText())
                    if let change, change.alignment != 0 {
                        Text(change.alignment > 0 ? "+\(change.alignment)" : "\(change.alignment)")
                            .scaledFont(size: 15, weight: .semibold).monospacedDigit()
                            .foregroundStyle(Theme.bg)
                            .padding(.horizontal, 9).padding(.vertical, 3)
                            .background(change.alignment > 0 ? Theme.good : Theme.bad, in: Capsule())
                            .id(count)
                            .transition(.scale.combined(with: .opacity))
                    }
                }
                Text(formula(score)).scaledFont(size: 13).foregroundStyle(Theme.muted)
                GeometryReader { geo in
                    let all = lanes(score)
                    let total = max(all.reduce(0) { $0 + $1.items.count }, 1)
                    HStack(spacing: 4) {
                        ForEach(all.filter { !$0.items.isEmpty }) { lane in
                            RoundedRectangle(cornerRadius: 3).fill(lane.color)
                                .frame(width: max((geo.size.width - 8) * CGFloat(lane.items.count) / CGFloat(total), 4))
                        }
                    }
                }
                .frame(height: 8)
                .padding(.top, 4)
                .accessibilityHidden(true)
                Text(lanes(score).map { "\($0.items.count) \($0.label.lowercased())" }.joined(separator: " · "))
                    .scaledFont(size: 13)
                if let change {
                    VStack(alignment: .leading, spacing: 2) {
                        Text("**\(change.label).** \(change.alignment == 0 && change.readiness == 0 ? "Fit unchanged." : "Fit \(signed(change.alignment)), shape \(signed(change.readiness)).")")
                        ForEach(change.reasons, id: \.self) { r in
                            Text("\(r.up ? "↑" : "↓") \(r.text)").foregroundStyle(r.up ? Theme.good : Theme.bad)
                        }
                    }
                    .scaledFont(size: 13)
                    .washed(padding: 12)
                    .padding(.top, 6)
                    .accessibilityElement(children: .combine)
                }
            }
            .foregroundStyle(Theme.text)
            .tile(Theme.stMatch, padding: 20)
            .animation(.spring(duration: 0.4), value: count)
        }
        .buttonStyle(.plain)
        .accessibilityHint("Opens the match")
        .sensoryFeedback(trigger: score.alignment) { old, new in new > old ? .increase : new < old ? .decrease : nil }
    }

    private func signed(_ n: Int) -> String { n >= 0 ? "+\(n)" : "\(n)" }
}

private struct ShapeTile: View {
    let score: PacketView.Score
    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            SectionLabel("Resume shape")
            Text("\(score.readiness)").displayFont(size: 40).monospacedDigit()
            Text("Format \(score.format) · writing \(score.quality)").scaledFont(size: 13).foregroundStyle(Theme.muted)
        }
        .tile(Theme.stResume, padding: 20)
        .accessibilityElement(children: .combine)
    }
}

// MARK: ATS scan

private func scanTone(_ status: String) -> (fg: Color, bg: Color, icon: String, word: String) {
    switch status {
    case "pass": (Theme.good, Theme.goodSoft, "checkmark.circle.fill", "Passed")
    case "warn": (Theme.warn, Theme.warnSoft, "exclamationmark.triangle.fill", "Could be better")
    default: (Theme.bad, Theme.badSoft, "xmark.circle.fill", "Needs a fix")
    }
}

private func toFix(_ scan: PacketView.Scan) -> Int { scan.checks.filter { $0.status != "pass" }.count }

/// The scan's score in one line, before sending: tap for the checks.
private struct ScanSummary: View {
    let scan: PacketView.Scan
    let open: () -> Void

    var body: some View {
        let tone = Theme.tone(for: scan.score)
        let fix = toFix(scan)
        Button(action: open) {
            HStack(spacing: 12) {
                Text("\(scan.score)").displayFont(size: 30).monospacedDigit().foregroundStyle(tone.fg)
                VStack(alignment: .leading, spacing: 2) {
                    Text("ATS scan: \(scan.grade)").scaledFont(size: 15, weight: .semibold)
                    Text(fix == 0 ? "Every check passed. Ready to send." : "\(plural(fix, "thing")) to look at before you send.")
                        .scaledFont(size: 13).foregroundStyle(Theme.muted)
                }
                Spacer(minLength: 0)
                Image(systemName: "chevron.down").accessibilityHidden(true)
            }
            .foregroundStyle(Theme.text)
            .padding(.horizontal, 14)
            .frame(minHeight: 60)
            .background(tone.bg, in: RoundedRectangle(cornerRadius: 16, style: .continuous))
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel("ATS scan \(scan.score) out of 100, \(scan.grade)")
        .accessibilityHint("Shows each check")
        .accessibilityIdentifier("ScanSummary")
        .padding(.bottom, 6)
    }
}

/// The web ATS scanner's checks, run on the resume as it will be sent.
private struct ScanTile: View {
    let scan: PacketView.Scan
    @State private var showPassed = false

    var body: some View {
        let tone = Theme.tone(for: scan.score)
        let open = scan.checks.filter { $0.status != "pass" }
        let passed = scan.checks.filter { $0.status == "pass" }
        VStack(alignment: .leading, spacing: 10) {
            SectionLabel("ATS scan")
            HStack(alignment: .firstTextBaseline, spacing: 10) {
                Text("\(scan.score)").displayFont(size: 40).monospacedDigit().contentTransition(.numericText())
                Text(scan.grade)
                    .scaledFont(size: 14, weight: .semibold)
                    .foregroundStyle(tone.fg)
                    .padding(.horizontal, 10).padding(.vertical, 3)
                    .background(tone.bg, in: Capsule())
            }
            .accessibilityElement(children: .combine)
            .accessibilityLabel("ATS scan \(scan.score) out of 100, \(scan.grade)")
            .accessibilityIdentifier("ScanScore")
            Text("The same checks as the free ATS scanner on the web, run on this resume's text as a parser reads it\(scan.keywordScore.map { ", with \($0)% of the posting's keywords found" } ?? ""). It updates as you edit.")
                .scaledFont(size: 13).foregroundStyle(Theme.muted)
            if !scan.missingKeywords.isEmpty {
                VStack(alignment: .leading, spacing: 6) {
                    SectionLabel("Keywords not on the resume · \(scan.missingKeywords.count)")
                    ChipFlow { ForEach(scan.missingKeywords, id: \.self) { Chip($0, kind: .role) } }
                    Text("Only add one if you have the experience: put it in your library and it can come in.")
                        .scaledFont(size: 12).foregroundStyle(Theme.muted)
                }
            }
            ForEach(open) { row($0) }
            if !passed.isEmpty {
                DisclosureGroup(isExpanded: $showPassed) {
                    VStack(alignment: .leading, spacing: 8) { ForEach(passed) { row($0) } }.padding(.top, 8)
                } label: {
                    Text("\(plural(passed.count, "check")) passed").scaledFont(size: 15, weight: .semibold).foregroundStyle(Theme.text)
                }
                .tint(Theme.text)
            }
            Text("Fixed rules, shown in full. Not a prediction of how any employer's system ranks you.")
                .scaledFont(size: 12).foregroundStyle(Theme.muted)
        }
        .tile(Theme.sand, padding: 20)
    }

    private func row(_ c: PacketView.ScanCheck) -> some View {
        let t = scanTone(c.status)
        return HStack(alignment: .top, spacing: 10) {
            Image(systemName: t.icon).foregroundStyle(t.fg).scaledFont(size: 16).padding(.top, 1).accessibilityHidden(true)
            VStack(alignment: .leading, spacing: 2) {
                Text(c.label).scaledFont(size: 15, weight: .semibold)
                Text(c.detail).scaledFont(size: 13).foregroundStyle(Theme.muted)
                if let tip = c.tip { Text(tip).scaledFont(size: 13).foregroundStyle(t.fg) }
            }
            Spacer(minLength: 0)
        }
        .washed(padding: 12)
        .accessibilityElement(children: .combine)
        .accessibilityLabel("\(t.word): \(c.label). \(c.detail) \(c.tip ?? "")")
    }
}

// MARK: Save offer and status

private struct SaveOffer: View {
    let via: SendVia
    let existing: Bool
    let save: (AppStatus) -> Void
    let dismiss: () -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            VStack(alignment: .leading, spacing: 4) {
                Text(existing ? "Update this application?" : "Save this application?").scaledFont(size: 17, weight: .semibold)
                Text("You \(via.pastTense) this packet. Saving freezes this exact version, so you'll always know what they received.")
                    .scaledFont(size: 14).opacity(0.85)
            }
            Button("Save as applied") { save(.applied) }.buttonStyle(.eleveGo)
            HStack(spacing: 8) {
                Button("Save, not sent yet") { save(.saved) }
                    .buttonStyle(InverseButtonStyle())
                Button("Not now", action: dismiss)
                    .buttonStyle(InverseButtonStyle())
            }
        }
        .foregroundStyle(Theme.bg)
        .tile(Theme.text, padding: 18)
        .transition(.scale(scale: 0.96).combined(with: .opacity))
        .accessibilityElement(children: .contain)
        .accessibilityLabel("Save this application")
    }
}

/// A quiet button on the ink tile: page-coloured text on a faint veil.
private struct InverseButtonStyle: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .scaledFont(size: 15, weight: .semibold)
            .foregroundStyle(Theme.bg)
            .frame(maxWidth: .infinity, minHeight: 46)
            .background(Theme.bg.opacity(configuration.isPressed ? 0.25 : 0.15), in: RoundedRectangle(cornerRadius: Theme.controlRadius, style: .continuous))
            .contentShape(Rectangle())
    }
}

private struct StatusMenu: View {
    let status: AppStatus
    let change: (AppStatus) -> Void
    var body: some View {
        Menu {
            Picker("Status", selection: Binding(get: { status }, set: change)) {
                ForEach(AppStatus.allCases, id: \.self) { Text($0.label).tag($0) }
            }
        } label: {
            HStack(spacing: 6) {
                Circle().fill(statusColor(status)).frame(width: 8, height: 8)
                Text(status.label).scaledFont(size: 14, weight: .semibold)
                Image(systemName: "chevron.down").scaledFont(size: 11, weight: .bold)
            }
            .foregroundStyle(Theme.text)
            .padding(.horizontal, 12)
            .frame(minHeight: 36)
            .background(Theme.text.opacity(0.08), in: Capsule())
        }
        .accessibilityLabel("Status: \(status.label)")
    }
}

// MARK: Toast

struct ToastView: View {
    @Binding var text: String?

    var body: some View {
        if let text {
            Text(text)
                .scaledFont(size: 14, weight: .medium)
                .foregroundStyle(Theme.bg)
                .padding(.horizontal, 16)
                .padding(.vertical, 12)
                .background(Theme.text, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
                .padding(.horizontal, 24)
                .padding(.bottom, 12)
                .transition(.move(edge: .bottom).combined(with: .opacity))
                .task(id: text) {
                    UIAccessibility.post(notification: .announcement, argument: text)
                    try? await Task.sleep(for: .seconds(3))
                    withAnimation { self.text = nil }
                }
                .onTapGesture { withAnimation { self.text = nil } }
        }
    }
}

import SwiftUI
import EleveCore
import EleveEngine
import EleveUI

/// Step 5: check the scores, preview the resume, see what's still worth
/// adding, and export it.
struct ReviewStepView: View {
    @Environment(\.dynamicTypeSize) private var typeSize
    let id: String
    let act: Act
    @Environment(AppStore.self) private var store
    @Environment(Router.self) private var router
    @State private var review: ReviewView?
    @State private var resume: RawJSON?
    @State private var format = ExportFormat.pdf
    @State private var exporting = false
    @State private var preview: String?
    @State private var shareURL: URL?
    @State private var note: String?

    var body: some View {
        Group {
            if let review {
                content(review)
            } else {
                ProgressView().frame(maxWidth: .infinity, maxHeight: .infinity)
            }
        }
        .task(id: store.revision) {
            if let (view, raw) = try? await store.reviewView(id) {
                review = view
                resume = raw
            }
        }
    }

    private func content(_ review: ReviewView) -> some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                Text("Review and export").scaledFont(size: 26, weight: .bold).tracking(-0.4).accessibilityAddTraits(.isHeader)
                scores(review)
                previewRow(review)
                if !review.gains.isEmpty { gains(review) }
                checks(review)
                requirements(review)
                revisit(review)
                if !review.versions.isEmpty { versions(review) }
                status
            }
            .pageContent()
        }
        .bottomAction {
            FormatPicker(format: $format)
            Button {
                export(review)
            } label: {
                HStack(spacing: 8) {
                    if exporting { ProgressView().tint(Theme.onAccent) } else { Image(systemName: "arrow.down.to.line") }
                    Text(exporting ? "Preparing…" : "Export \(format.label)")
                }
            }
            .buttonStyle(.elevePrimary)
            .disabled(exporting || resume == nil)
            Button("Save as a version") {
                act {
                    try await store.saveVersion(id, label: "Saved version")
                    note = "Saved. You'll find it under Saved versions."
                }
            }
            .scaledFont(size: 16)
            .frame(minHeight: 36)
        }
        .sheet(item: Binding(get: { preview.map(PreviewItem.init) }, set: { preview = $0?.html })) { item in
            NavigationStack {
                ResumePreview(html: item.html)
                    .ignoresSafeArea(edges: .bottom)
                    .navigationTitle("Preview")
                    .navigationBarTitleDisplayMode(.inline)
                    .toolbar { ToolbarItem(placement: .confirmationAction) { Button("Done") { preview = nil } } }
            }
        }
        .sheet(item: $shareURL) { ShareSheet(url: $0).presentationDetents([.medium, .large]) }
        .alert(note ?? "", isPresented: Binding(get: { note != nil }, set: { if !$0 { note = nil } })) {
            Button("OK", role: .cancel) {}
        }
    }

    private struct PreviewItem: Identifiable {
        let html: String
        var id: Int { html.hashValue }
    }

    // MARK: Sections

    private func scores(_ review: ReviewView) -> some View {
        let pair = typeSize.isAccessibilitySize ? AnyLayout(VStackLayout(alignment: .leading, spacing: 12)) : AnyLayout(HStackLayout(alignment: .top))
        return VStack(alignment: .leading, spacing: 12) {
            pair {
                VStack(alignment: .leading, spacing: 4) {
                    SectionLabel("Job alignment")
                    HStack(alignment: .firstTextBaseline, spacing: 6) {
                        if let start = review.baseline.map({ Int($0.alignment.rounded()) }), start != Int(review.score.alignment.rounded()) {
                            Text("\(start) →").scaledFont(size: 18).foregroundStyle(Theme.muted)
                        }
                        Text("\(Int(review.score.alignment.rounded()))").scaledFont(size: 36, weight: .bold).foregroundStyle(Theme.tone(for: Int(review.score.alignment.rounded())).fg)
                    }
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                VStack(alignment: .leading, spacing: 4) {
                    SectionLabel("Readiness")
                    Text("\(Int(review.score.readiness.rounded()))").scaledFont(size: 36, weight: .bold)
                }
                .frame(maxWidth: .infinity, alignment: .leading)
            }
            .accessibilityElement(children: .combine)
            DisclosureGroup("What's behind the numbers") {
                VStack(alignment: .leading, spacing: 10) {
                    bar("Requirement coverage", review.score.coverage, hint: "\(review.supported.count) of \(review.supported.count + review.partial.count + review.missing.count) requirements fully backed, \(review.partial.count) partly")
                    bar("Evidence-backed keywords", review.score.keywords, hint: "Keywords in your experience count fully; skills-list only counts half")
                    bar("Formatting and parsing", review.score.format, hint: nil)
                    bar("Content quality", review.score.quality, hint: nil)
                }
                .padding(.top, 8)
            }
            .scaledFont(size: 14)
            .tint(Theme.accent)
            Text("Estimates from fixed rules, not a prediction of how an employer will rank you.").scaledFont(size: 13).foregroundStyle(Theme.muted)
        }
        .card()
    }

    private func bar(_ label: String, _ value: Double, hint: String?) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            HStack {
                Text(label).scaledFont(size: 14)
                Spacer()
                Text("\(Int(value.rounded()))").scaledFont(size: 14, weight: .semibold).monospacedDigit()
            }
            GeometryReader { geo in
                ZStack(alignment: .leading) {
                    Capsule().fill(Theme.surface2)
                    Capsule().fill(Theme.tone(for: Int(value)).fg).frame(width: geo.size.width * min(max(value, 0), 100) / 100)
                }
            }
            .frame(height: 6)
            if let hint { Text(hint).scaledFont(size: 12).foregroundStyle(Theme.muted) }
        }
        .accessibilityElement(children: .combine)
    }

    private func previewRow(_ review: ReviewView) -> some View {
        Button {
            guard let resume else { return }
            act { preview = try await store.resumeHTML(resume) }
        } label: {
            HStack(spacing: 14) {
                VStack(alignment: .leading, spacing: 3) {
                    Capsule().fill(Theme.text).frame(width: 26, height: 4)
                    ForEach([0.8, 0.9, 0.7, 0.85, 0.6], id: \.self) { w in
                        Capsule().fill(Theme.border).frame(width: 36 * w, height: 2)
                    }
                }
                .padding(6)
                .frame(width: 48, height: 62, alignment: .topLeading)
                .background(Color.white, in: RoundedRectangle(cornerRadius: 4))
                .overlay(RoundedRectangle(cornerRadius: 4).stroke(Theme.border, lineWidth: 1))
                .accessibilityHidden(true)
                VStack(alignment: .leading, spacing: 2) {
                    Text("Preview your resume").scaledFont(size: 16, weight: .semibold)
                    Text("\(review.stats.roles) role\(review.stats.roles == 1 ? "" : "s") · \(review.stats.skills) skills").scaledFont(size: 14).foregroundStyle(Theme.muted)
                }
                Spacer()
                Image(systemName: "chevron.right").scaledFont(size: 14, weight: .semibold).foregroundStyle(Theme.muted).accessibilityHidden(true)
            }
            .foregroundStyle(Theme.text)
            .card(padding: 12)
        }
        .buttonStyle(.plain)
    }

    private func gains(_ review: ReviewView) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            SectionLabel("Where your score could still grow")
            Text("Only act on these if they're true for you.").scaledFont(size: 13).foregroundStyle(Theme.muted).padding(.bottom, 4)
            ForEach(Array(review.gains.enumerated()), id: \.element.id) { index, gain in
                if index > 0 { Divider() }
                Button {
                    act {
                        if gain.addsExample {
                            try await store.revisit(id, step: .story, requirement: gain.requirementId)
                            router.back(to: .story)
                        } else {
                            try await store.revisit(id, step: .resume, section: .experience)
                            router.back(to: .resume)
                        }
                    }
                } label: {
                    HStack(alignment: .top, spacing: 10) {
                        VStack(alignment: .leading, spacing: 2) {
                            Text(gain.text).scaledFont(size: 15).foregroundStyle(Theme.text).multilineTextAlignment(.leading)
                            Text(gain.advice).scaledFont(size: 13).foregroundStyle(Theme.muted).multilineTextAlignment(.leading)
                        }
                        Spacer()
                        Text("+\(gain.points)").scaledFont(size: 13, weight: .semibold).foregroundStyle(Theme.good)
                    }
                    .frame(minHeight: 44)
                    .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .accessibilityHint(gain.addsExample ? "Add an example in Build your story" : "Edit your experience")
            }
        }
        .card(padding: 14)
    }

    @ViewBuilder private func checks(_ review: ReviewView) -> some View {
        if review.issues.isEmpty && review.warnings.isEmpty {
            Label("No formatting or content issues found.", systemImage: "checkmark.circle.fill")
                .scaledFont(size: 15)
                .foregroundStyle(Theme.good)
        } else {
            VStack(alignment: .leading, spacing: 8) {
                SectionLabel("Things to check")
                ForEach(review.warnings, id: \.self) { w in
                    Text(w).scaledFont(size: 14).padding(10).frame(maxWidth: .infinity, alignment: .leading)
                        .background(Theme.warnSoft, in: RoundedRectangle(cornerRadius: 10, style: .continuous))
                }
                ForEach(review.issues) { issue in
                    VStack(alignment: .leading, spacing: 2) {
                        HStack(spacing: 6) {
                            Circle().fill(issue.failed ? Theme.bad : Theme.warn).frame(width: 8, height: 8)
                            Text(issue.label).scaledFont(size: 14, weight: .medium)
                        }
                        if !issue.tip.isEmpty { Text(issue.tip).scaledFont(size: 13).foregroundStyle(Theme.muted) }
                    }
                    .padding(10)
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .background(Theme.surface2, in: RoundedRectangle(cornerRadius: 10, style: .continuous))
                }
            }
        }
    }

    private func requirements(_ review: ReviewView) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            SectionLabel("Requirements")
            reqGroup("Supported", review.supported, mark: "✓", color: Theme.good)
            reqGroup("Partly supported", review.partial, mark: "◐", color: Theme.warn)
            reqGroup("Remaining gaps", review.missing, mark: "○", color: Theme.muted)
            if !review.missing.isEmpty {
                Text("Gaps are normal. If you have experience with any of these, add an example in Build your story. Otherwise leave them out: honesty reads better than a stretch.")
                    .scaledFont(size: 13).foregroundStyle(Theme.muted)
            }
        }
        .card(padding: 14)
    }

    @ViewBuilder private func reqGroup(_ title: String, _ items: [ReviewView.Requirement], mark: String, color: Color) -> some View {
        if !items.isEmpty {
            DisclosureGroup("\(title) (\(items.count))") {
                VStack(alignment: .leading, spacing: 8) {
                    ForEach(items, id: \.text) { r in
                        HStack(alignment: .firstTextBaseline, spacing: 8) {
                            Text(mark).foregroundStyle(color).accessibilityHidden(true)
                            VStack(alignment: .leading, spacing: 2) {
                                Text(r.text).scaledFont(size: 14)
                                if !r.why.isEmpty { Text(r.why).scaledFont(size: 12).foregroundStyle(Theme.muted) }
                            }
                        }
                    }
                }
                .padding(.top, 6)
            }
            .scaledFont(size: 15)
            .foregroundStyle(Theme.text)
            .tint(Theme.muted)
        }
    }

    private func revisit(_ review: ReviewView) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            SectionLabel("Revisit a section")
            ChipFlow(spacing: 8) {
                ForEach(review.sections, id: \.self) { section in
                    Button {
                        act {
                            try await store.revisit(id, step: .resume, section: section)
                            router.back(to: .resume)
                        }
                    } label: {
                        Text(section.label).scaledFont(size: 14).foregroundStyle(Theme.text)
                            .padding(.horizontal, 12).frame(height: 36)
                            .background(Theme.surface, in: Capsule())
                            .overlay(Capsule().stroke(Theme.border, lineWidth: 1))
                    }
                    .buttonStyle(.plain)
                }
            }
        }
    }

    private func versions(_ review: ReviewView) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            SectionLabel("Saved versions")
            ForEach(review.versions) { v in
                HStack {
                    VStack(alignment: .leading, spacing: 2) {
                        Text(v.label).scaledFont(size: 15)
                        Text("\(v.date.formatted(.relative(presentation: .named))) · alignment \(Int(v.alignment.rounded()))").scaledFont(size: 13).foregroundStyle(Theme.muted)
                    }
                    Spacer()
                    Button("PDF") {
                        act {
                            let resume = try await store.versionResume(id, version: v.id)
                            shareURL = try await ResumeFiles.make(.pdf, resume: resume, baseName: review.fileBase, store: store)
                        }
                    }
                    .scaledFont(size: 14, weight: .semibold)
                    .frame(minWidth: 44, minHeight: 44)
                    .accessibilityLabel("Share \(v.label) as PDF")
                }
            }
        }
        .card(padding: 14)
    }

    private var status: some View {
        HStack {
            Text("Status").scaledFont(size: 15)
            Spacer()
            Picker("Status", selection: Binding(get: { store.application(id)?.summary.status ?? .draft }, set: { s in act { try await store.setStatus(id, s) } })) {
                ForEach(AppStatus.allCases, id: \.self) { Text($0.label).tag($0) }
            }
            .pickerStyle(.menu)
        }
        .card(padding: 12)
    }

    // MARK: Export

    private func export(_ review: ReviewView) {
        guard let resume, !exporting else { return }
        exporting = true
        let format = format
        act {
            defer { exporting = false }
            let url = try await ResumeFiles.make(format, resume: resume, baseName: review.fileBase, store: store)
            let label = switch format {
            case .pdf: "PDF export"
            case .docx: "Word (.docx) export"
            case .txt: "Plain text export"
            }
            try await store.finishExport(id, label: label)
            router.push(.done(id: id, file: url))
        }
    }
}

/// PDF, Word or Text. Like a segmented control, but its labels grow with the
/// reader's text size (the system segmented control's don't).
private struct FormatPicker: View {
    @Binding var format: ExportFormat

    var body: some View {
        HStack(spacing: 4) {
            ForEach(ExportFormat.allCases) { option in
                let on = option == format
                Button { format = option } label: {
                    Text(option.label)
                        .scaledFont(size: 14, weight: on ? .semibold : .regular)
                        .lineLimit(1)
                        .minimumScaleFactor(0.8)
                        .foregroundStyle(Theme.text)
                        .frame(maxWidth: .infinity, minHeight: 36)
                        .background(on ? Theme.surface : .clear, in: RoundedRectangle(cornerRadius: 8, style: .continuous))
                        .shadow(color: on ? .black.opacity(0.08) : .clear, radius: 2, y: 1)
                        .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .accessibilityAddTraits(on ? .isSelected : [])
            }
        }
        .padding(3)
        .background(Theme.surface2, in: RoundedRectangle(cornerRadius: 10, style: .continuous))
        .accessibilityElement(children: .contain)
        .accessibilityLabel("File type")
        .sensoryFeedback(.selection, trigger: format)
    }
}

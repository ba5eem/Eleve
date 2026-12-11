import SwiftUI
import EleveCore
import EleveUI

/// Step 2: what in the career library fits this job. Check the examples one at a time.
struct MatchesStepView: View {
    @Environment(\.dynamicTypeSize) private var typeSize
    let id: String
    let flow: FlowView
    let act: Act
    @Environment(AppStore.self) private var store
    @Environment(Router.self) private var router
    @State private var skillList: SkillList?
    @State private var showAll = false

    private var report: MatchReport { flow.report }

    var body: some View {
        if flow.libraryEmpty {
            emptyLibrary
        } else {
            ScrollView {
                VStack(alignment: .leading, spacing: 14) {
                    VStack(alignment: .leading, spacing: 6) {
                        Text("Your matches").scaledFont(size: 26, weight: .bold).tracking(-0.4).accessibilityAddTraits(.isHeader)
                        summary.scaledFont(size: 15).foregroundStyle(Theme.muted)
                    }
                    skillsCard
                    exampleSection
                        .animation(.snappy, value: flow.examplesToCheck.first?.id)
                    Button { showAll = true } label: {
                        HStack {
                            Text("See all \(report.requirements.count) requirements")
                            Spacer()
                            Image(systemName: "chevron.right").scaledFont(size: 14, weight: .semibold).foregroundStyle(Theme.muted).accessibilityHidden(true)
                        }
                        .scaledFont(size: 16)
                        .foregroundStyle(Theme.text)
                        .card(padding: 14)
                    }
                    .buttonStyle(.plain)
                }
                .pageContent()
            }
            .sheet(item: $skillList) { SkillListSheet(list: $0, report: report) }
            .sheet(isPresented: $showAll) { AllRequirementsSheet(id: id, act: act) }
        }
    }

    // MARK: Summary

    private var summary: Text {
        let nSkills = report.matchingSkills.count
        let nExp = report.experiences.count + report.projects.count
        let strong = report.requirements(.strong).count
        let lowFit = !report.requirements.isEmpty && Double(strong) / Double(report.requirements.count) < 0.25
        let found: Text = nSkills + nExp > 0
            ? Text("**\(nSkills) skill\(nSkills == 1 ? "" : "s")** and **\(nExp) experience\(nExp == 1 ? "" : "s")** fit this role.")
            : Text("We didn't find direct matches in your career library yet.")
        if lowFit {
            return found + Text(" This role asks for a different background from what's in your library so far. You can still continue: next, we'll ask about anything relevant you may have left out.")
        }
        return flow.examplesToCheck.isEmpty ? found : found + Text(" Confirm the examples that fit.")
    }

    // MARK: Skills

    @ViewBuilder private var skillsCard: some View {
        let rows: [(SkillList, Int, String, Color, Color)] = [
            (.have, report.matchingSkills.count, preview(report.matchingSkills), Theme.good, Theme.goodSoft),
            (.related, report.relatedSkills.count, report.relatedSkills.first.map { "\($0.via) → \($0.skill)" } ?? "", Theme.warn, Theme.warnSoft),
            (.missing, report.missingSkills.count, preview(report.missingSkills), Theme.muted, Theme.surface2),
            (.experiences, report.experiences.count + report.projects.count, (report.experiences + report.projects).first?.label ?? "", Theme.accentText, Theme.accentSoft),
        ].filter { $0.1 > 0 }
        if !rows.isEmpty {
            VStack(spacing: 0) {
                ForEach(Array(rows.enumerated()), id: \.element.0) { index, row in
                    let (list, count, hint, fg, bg) = row
                    if index > 0 { Divider().padding(.leading, 56) }
                    Button { skillList = list } label: {
                        HStack(spacing: 12) {
                            Text("\(count)")
                                .scaledFont(size: 14, weight: .bold)
                                .foregroundStyle(fg)
                                .lineLimit(1)
                                .fixedSize()
                                .padding(.horizontal, 6)
                                .frame(minWidth: 28, minHeight: 28)
                                .background(bg, in: RoundedRectangle(cornerRadius: 8, style: .continuous))
                            Text(list.title).scaledFont(size: 15).foregroundStyle(Theme.text).lineLimit(typeSize.isAccessibilitySize ? 2 : 1).layoutPriority(1)
                            Spacer(minLength: 8)
                            if !typeSize.isAccessibilitySize {
                                Text(hint).scaledFont(size: 13).foregroundStyle(Theme.muted).lineLimit(1)
                            }
                            Image(systemName: "chevron.right").scaledFont(size: 12, weight: .semibold).foregroundStyle(Theme.muted).accessibilityHidden(true)
                        }
                        .padding(.horizontal, 16)
                        .frame(minHeight: 50)
                        .contentShape(Rectangle())
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel("\(count) \(list.title)")
                }
            }
            .background(Theme.surface, in: RoundedRectangle(cornerRadius: Theme.cornerRadius, style: .continuous))
            .overlay(RoundedRectangle(cornerRadius: Theme.cornerRadius, style: .continuous).stroke(Theme.border, lineWidth: 1))
        }
    }

    private func preview(_ skills: [String]) -> String {
        skills.prefix(2).joined(separator: ", ") + (skills.count > 2 ? "…" : "")
    }

    // MARK: One example at a time

    @ViewBuilder private var exampleSection: some View {
        let examples = flow.examplesToCheck
        if let example = examples.first {
            SectionLabel("Check this example · \(examples.count) left")
                .padding(.top, 4)
            ExampleCard(example: example) {
                act { try await store.confirmEvidence(id, requirement: example.match.id, evidence: example.evidence.id) }
            } reject: {
                act { try await store.rejectEvidence(id, evidence: example.evidence.id) }
            }
            .id(example.id)
            .transition(.asymmetric(insertion: .move(edge: .trailing).combined(with: .opacity), removal: .move(edge: .leading).combined(with: .opacity)))
        } else if !report.requirements.isEmpty {
            HStack(spacing: 10) {
                Image(systemName: "checkmark.circle.fill").foregroundStyle(Theme.good)
                Text(flow.detail.confirmed.isEmpty ? "No examples to check for this job." : "All examples checked. Nice.")
                    .scaledFont(size: 15)
            }
            .card(padding: 14)
        }
    }

    // MARK: Empty library

    private var emptyLibrary: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                StepTitle("First, a little about you")
                Text("To find your matches, Elevé needs your work history. The quickest way is to import a resume you already have. You only do this once: it's saved in your career library for every future application.")
                    .scaledFont(size: 16)
                    .foregroundStyle(Theme.muted)
                Button("Import my resume") { router.push(.importResume) }
                    .buttonStyle(.eleveSoft)
                Button("Enter it myself") { router.push(.library) }
                    .buttonStyle(.eleveSoft)
            }
            .pageContent()
        }
    }
}

/// A requirement and the library achievement that could back it.
private struct ExampleCard: View {
    let example: ExampleToCheck
    let use: () -> Void
    let reject: () -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            TitleWithTag(kind: example.match.requirement.kind) {
                Text(example.match.requirement.text)
                    .scaledFont(size: 16, weight: .semibold)
                    .frame(maxWidth: .infinity, alignment: .leading)
            }
            VStack(alignment: .leading, spacing: 6) {
                Text("“\(example.evidence.text)”").scaledFont(size: 15)
                Text("\(example.evidence.where) · \(example.evidence.reason.lowercasedFirst)")
                    .scaledFont(size: 13)
                    .foregroundStyle(Theme.muted)
            }
            .padding(12)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(Theme.bg, in: RoundedRectangle(cornerRadius: 12, style: .continuous))
            HStack(spacing: 8) {
                Button("Use this", action: use)
                    .scaledFont(size: 15, weight: .semibold)
                    .frame(maxWidth: .infinity, minHeight: 44)
                    .foregroundStyle(Theme.onAccent)
                    .background(Theme.accent, in: RoundedRectangle(cornerRadius: 12, style: .continuous))
                Button("Not this", action: reject)
                    .scaledFont(size: 15)
                    .frame(maxWidth: .infinity, minHeight: 44)
                    .foregroundStyle(Theme.text)
                    .overlay(RoundedRectangle(cornerRadius: 12, style: .continuous).stroke(Theme.border, lineWidth: 1))
            }
            .buttonStyle(.plain)
        }
        .card()
        // The next example replaces this one after either answer.
        .sensoryFeedback(.impact(weight: .light), trigger: example.evidence.id)
    }
}

/// A requirement's text with its Required/Preferred tag beside it, or above
/// it at accessibility text sizes, where beside it would split words.
struct TitleWithTag<Title: View>: View {
    let kind: RequirementKind
    @ViewBuilder let title: Title
    @Environment(\.dynamicTypeSize) private var typeSize

    var body: some View {
        if typeSize.isAccessibilitySize {
            VStack(alignment: .leading, spacing: 6) {
                KindTag(kind: kind)
                title
            }
        } else {
            HStack(alignment: .top, spacing: 10) {
                title
                KindTag(kind: kind)
            }
        }
    }
}

struct KindTag: View {
    let kind: RequirementKind
    var body: some View {
        Text(kind.label)
            .scaledFont(size: 12)
            .foregroundStyle(Theme.muted)
            .padding(.horizontal, 8)
            .padding(.vertical, 3)
            .background(Theme.surface2, in: RoundedRectangle(cornerRadius: 6, style: .continuous))
            .fixedSize()
    }
}

// MARK: Sheets

enum SkillList: String, Identifiable {
    case have, related, missing, experiences
    var id: String { rawValue }
    var title: String {
        switch self {
        case .have: "Skills you have"
        case .related: "Transferable"
        case .missing: "Not in your library yet"
        case .experiences: "Experiences that help"
        }
    }
}

private struct SkillListSheet: View {
    let list: SkillList
    let report: MatchReport
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 12) {
                    Text(explanation).scaledFont(size: 15).foregroundStyle(Theme.muted)
                    switch list {
                    case .have:
                        ChipFlow { ForEach(report.matchingSkills, id: \.self) { Chip("✓ \($0)", kind: .have) } }
                    case .related:
                        ChipFlow { ForEach(report.relatedSkills, id: \.skill) { Chip("\($0.via) → \($0.skill)", kind: .related) } }
                    case .missing:
                        ChipFlow { ForEach(report.missingSkills, id: \.self) { Chip($0, kind: .role) } }
                    case .experiences:
                        VStack(spacing: 0) {
                            ForEach(report.experiences + report.projects) { helper in
                                HStack {
                                    Text(helper.label).scaledFont(size: 15)
                                    Spacer()
                                    Text("supports \(helper.supports)").scaledFont(size: 13).foregroundStyle(Theme.muted)
                                }
                                .frame(minHeight: 44)
                            }
                        }
                        .card(padding: 12)
                    }
                }
                .pageContent()
            }
            .background(Theme.bg)
            .navigationTitle(list.title)
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .confirmationAction) { Button("Done") { dismiss() } } }
        }
        .presentationDetents([.medium, .large])
    }

    private var explanation: String {
        switch list {
        case .have: "The job asks for these and your career library shows them."
        case .related: "You have a closely related skill. We'll show it as related experience, never claim the skill itself."
        case .missing: "The job mentions these, but your library doesn't yet. Next, we'll ask whether you've done anything close."
        case .experiences: "Roles and projects with examples that back the job's requirements."
        }
    }
}

/// Every requirement grouped by how well the library covers it, with the
/// evidence and the examples marked as not relevant.
private struct AllRequirementsSheet: View {
    let id: String
    let act: Act
    @Environment(AppStore.self) private var store
    @Environment(\.dismiss) private var dismiss
    @State private var flow: FlowView?

    var body: some View {
        NavigationStack {
            Group {
                if let flow {
                    List {
                        ForEach(Coverage.allCases, id: \.self) { coverage in
                            let items = flow.report.requirements(coverage)
                            if !items.isEmpty {
                                Section {
                                    ForEach(items) { RequirementRow(id: id, match: $0, confirmed: Set(flow.detail.confirmed[$0.id] ?? []), act: act) }
                                } header: {
                                    HStack(spacing: 8) {
                                        Circle().fill(dot(coverage)).frame(width: 9, height: 9)
                                        Text("\(coverage.label) (\(items.count))")
                                    }
                                }
                            }
                        }
                        if !flow.hidden.isEmpty {
                            Section("Marked as not relevant") {
                                ForEach(flow.hidden) { item in
                                    HStack(alignment: .top) {
                                        Text(item.text).scaledFont(size: 14).foregroundStyle(Theme.muted)
                                        Spacer()
                                        Button("Restore") { act { try await store.restoreEvidence(id, evidence: item.id) } }
                                            .scaledFont(size: 14, weight: .semibold)
                                            .buttonStyle(.borderless)
                                    }
                                }
                            }
                        }
                    }
                } else {
                    ProgressView()
                }
            }
            .navigationTitle("All requirements")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .confirmationAction) { Button("Done") { dismiss() } } }
            .task(id: store.revision) { flow = try? await store.flowView(id) }
        }
    }

    private func dot(_ coverage: Coverage) -> Color {
        switch coverage {
        case .strong: Theme.good
        case .partial: Theme.warn
        case .gap: Theme.border
        }
    }
}

private struct RequirementRow: View {
    let id: String
    let match: RequirementMatch
    let confirmed: Set<String>
    let act: Act
    @Environment(AppStore.self) private var store
    @State private var expanded = false

    /// Years only shows when it is the only evidence, like the web app.
    private var evidence: [Evidence] { match.evidence.filter { $0.kind != "years" || match.evidence.count == 1 } }

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            TitleWithTag(kind: match.requirement.kind) {
                Text(match.requirement.text).scaledFont(size: 15, weight: .medium)
                    .frame(maxWidth: .infinity, alignment: .leading)
            }
            Text(match.summary).scaledFont(size: 13).foregroundStyle(Theme.muted)
            if expanded {
                ForEach(evidence, id: \.self) { e in evidenceRow(e) }
            }
            if !evidence.isEmpty {
                Button(expanded ? "Hide the evidence" : "See the evidence (\(evidence.count))") {
                    withAnimation(.snappy) { expanded.toggle() }
                }
                .scaledFont(size: 13)
                .buttonStyle(.borderless)
            }
        }
        .padding(.vertical, 4)
        .onAppear { expanded = match.coverage != .strong || !confirmed.isEmpty }
    }

    private func evidenceRow(_ e: Evidence) -> some View {
        let isConfirmed = confirmed.contains(e.id)
        return VStack(alignment: .leading, spacing: 6) {
            Text(e.text).scaledFont(size: 14)
            Text("\(e.strength.label) · \(e.where)").scaledFont(size: 12).foregroundStyle(Theme.muted)
            if e.isActionable {
                HStack(spacing: 16) {
                    if isConfirmed {
                        Button("✓ Using this · Undo") { act { try await store.unconfirmEvidence(id, requirement: match.id, evidence: e.id) } }
                            .foregroundStyle(Theme.good)
                    } else {
                        Button("Use this") { act { try await store.confirmEvidence(id, requirement: match.id, evidence: e.id) } }
                        Button("Not relevant") { act { try await store.rejectEvidence(id, evidence: e.id) } }
                            .foregroundStyle(Theme.muted)
                    }
                }
                .scaledFont(size: 13, weight: .semibold)
                .buttonStyle(.borderless)
            }
        }
        .padding(10)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(isConfirmed ? Theme.goodSoft : Theme.surface2, in: RoundedRectangle(cornerRadius: 10, style: .continuous))
    }
}

private extension String {
    var lowercasedFirst: String { prefix(1).lowercased() + dropFirst() }
}

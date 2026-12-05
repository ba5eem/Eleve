import SwiftUI
import EleveCore
import EleveUI

/// Step 1: what we understood from the posting. Fix anything wrong, or continue.
struct JobStepView: View {
    @Environment(\.dynamicTypeSize) private var typeSize
    let id: String
    let flow: FlowView
    let act: Act
    @Environment(AppStore.self) private var store
    @State private var title = ""
    @State private var company = ""
    @State private var loaded = false
    @State private var showRequirements = false
    @State private var showPosting = false

    private var job: JobProfile { flow.job }
    private var ignored: [String] { flow.detail.ignored }

    /// Skills from the role's responsibilities that aren't already listed as required or nice to have.
    private var roleSkills: [String] {
        let listed = Set(job.requiredSkills + job.preferredSkills + ignored)
        var seen = Set<String>()
        return job.requirements.filter { $0.kind == .responsibility }.flatMap(\.skills).filter { !listed.contains($0) && seen.insert($0).inserted }
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                StepTitle("Check the job", subtitle: "Here's what we understood from the job description. Fix anything that looks wrong, or just continue.")

                VStack(spacing: 0) {
                    field("Role", text: $title, placeholder: "e.g. Platform Engineer")
                    Divider().padding(.leading, 16)
                    field("Company", text: $company, placeholder: "e.g. Brightwave")
                }
                .background(Theme.surface, in: RoundedRectangle(cornerRadius: Theme.cornerRadius, style: .continuous))
                .overlay(RoundedRectangle(cornerRadius: Theme.cornerRadius, style: .continuous).stroke(Theme.border, lineWidth: 1))

                lookingFor

                Button { showPosting = true } label: {
                    HStack {
                        Text("View or edit the job description")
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
        .scrollDismissesKeyboard(.interactively)
        .onAppear {
            guard !loaded else { return }
            title = flow.detail.job.title
            company = flow.detail.job.company
            loaded = true
        }
        // Typing pauses for half a second before saving; leaving the screen saves at once.
        .task(id: title) { await save(.title, title, after: .milliseconds(500)) }
        .task(id: company) { await save(.company, company, after: .milliseconds(500)) }
        .onDisappear {
            Task {
                await save(.title, title)
                await save(.company, company)
            }
        }
        .sheet(isPresented: $showRequirements) { RequirementsSheet(job: job) }
        .sheet(isPresented: $showPosting) { PostingSheet(id: id, job: flow.detail.job, act: act) }
    }

    private func save(_ field: JobField, _ value: String, after delay: Duration? = nil) async {
        guard loaded else { return }
        if let delay {
            do { try await Task.sleep(for: delay) } catch { return }
        }
        let current = field == .title ? store.application(id)?.summary.job.title : store.application(id)?.summary.job.company
        guard value != current else { return }
        act { try await store.setJobField(id, field, to: value) }
    }

    private func field(_ label: String, text: Binding<String>, placeholder: String) -> some View {
        let stacked = typeSize.isAccessibilitySize
        let row = stacked ? AnyLayout(VStackLayout(alignment: .leading, spacing: 2)) : AnyLayout(HStackLayout(spacing: 12))
        return row {
            Text(label).foregroundStyle(Theme.muted)
            TextField(placeholder, text: text)
                .multilineTextAlignment(stacked ? .leading : .trailing)
                .fontWeight(.semibold)
                .submitLabel(.done)
                .accessibilityLabel(label)
        }
        .scaledFont(size: 16)
        .padding(.horizontal, 16)
        .padding(.vertical, stacked ? 8 : 0)
        .frame(minHeight: 50)
    }

    @ViewBuilder private var lookingFor: some View {
        VStack(alignment: .leading, spacing: 14) {
            Text("What they're looking for").scaledFont(size: 17, weight: .semibold)
            if job.isEmpty {
                Text("We couldn't find a clear list of requirements. That's fine: we'll still compare the wording with your experience.")
                    .scaledFont(size: 15)
                    .foregroundStyle(Theme.muted)
            } else {
                chipGroup(RequirementKind.required.label, job.requiredSkills, kind: .required, extra: job.yearsRequired.map { "\(Int($0))+ years" })
                chipGroup(RequirementKind.responsibility.label, roleSkills, kind: .role)
                chipGroup(RequirementKind.preferred.label, job.preferredSkills, kind: .optional)
                facts
                if !job.requirements.isEmpty {
                    Button("See all \(job.requirements.count) requirements") { showRequirements = true }
                        .scaledFont(size: 15)
                        .frame(minHeight: 44)
                }
            }
            if !ignored.isEmpty {
                HStack(alignment: .firstTextBaseline, spacing: 6) {
                    Text("Ignoring: \(ignored.joined(separator: ", ")).")
                        .foregroundStyle(Theme.muted)
                    Button("Undo") { act { try await store.setIgnored(id, []) } }
                }
                .scaledFont(size: 14)
            }
        }
        .card()
    }

    @ViewBuilder private func chipGroup(_ title: String, _ skills: [String], kind: Chip.Kind, extra: String? = nil) -> some View {
        if !skills.isEmpty || extra != nil {
            VStack(alignment: .leading, spacing: 8) {
                (Text(title).foregroundStyle(Theme.text) + Text(" · \(skills.count)").foregroundStyle(Theme.muted).fontWeight(.regular))
                    .scaledFont(size: 13, weight: .semibold)
                    .accessibilityAddTraits(.isHeader)
                ChipFlow {
                    ForEach(skills, id: \.self) { skill in
                        Chip(skill, kind: kind, removeLabel: "Ignore \(skill)") {
                            act { try await store.setIgnored(id, ignored + [skill]) }
                        }
                    }
                    if let extra { Chip(extra, kind: kind) }
                }
            }
        }
    }

    @ViewBuilder private var facts: some View {
        let items: [(String, String)] = [
            job.education.first.map { ("Education", $0) },
            job.certifications.isEmpty ? nil : ("Certifications", job.certifications.joined(separator: "; ")),
        ].compactMap { $0 }
        if !items.isEmpty {
            VStack(alignment: .leading, spacing: 8) {
                ForEach(items, id: \.0) { label, value in
                    VStack(alignment: .leading, spacing: 2) {
                        Text(label).scaledFont(size: 12).foregroundStyle(Theme.muted)
                        Text(value).scaledFont(size: 14).lineLimit(3)
                    }
                    .padding(.horizontal, 12)
                    .padding(.vertical, 8)
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .background(Theme.surface2, in: RoundedRectangle(cornerRadius: 10, style: .continuous))
                    .accessibilityElement(children: .combine)
                }
            }
        }
    }
}

/// Every requirement found in the posting, grouped like the web app.
private struct RequirementsSheet: View {
    let job: JobProfile
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        NavigationStack {
            List {
                ForEach([RequirementKind.required, .responsibility, .preferred], id: \.self) { kind in
                    let items = job.requirements.filter { $0.kind == kind }
                    if !items.isEmpty {
                        Section(kind == .responsibility ? "What you'll do" : kind.label) {
                            ForEach(items) { Text($0.text).scaledFont(size: 15) }
                        }
                    }
                }
            }
            .navigationTitle("\(job.requirements.count) requirements")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .confirmationAction) { Button("Done") { dismiss() } } }
        }
    }
}

/// The posting as pasted, editable, and the job link. Saved when closed.
private struct PostingSheet: View {
    let id: String
    let job: FlowView.Detail.Job
    let act: Act
    @Environment(AppStore.self) private var store
    @Environment(\.dismiss) private var dismiss
    @State private var posting = ""
    @State private var url = ""

    var body: some View {
        NavigationStack {
            Form {
                Section("Job link (optional)") {
                    TextField("https://…", text: $url)
                        .keyboardType(.URL)
                        .textInputAutocapitalization(.never)
                        .autocorrectionDisabled()
                }
                Section {
                    TextEditor(text: $posting)
                        .scaledFont(size: 15)
                        .frame(minHeight: 360)
                        .accessibilityLabel("Job description")
                } header: {
                    Text("Job description")
                } footer: {
                    Text("Changing the description updates what we look for.")
                }
            }
            .navigationTitle("Job description")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Save") {
                        let (posting, url) = (posting, url)
                        if posting != job.posting { act { try await store.setJobField(id, .posting, to: posting) } }
                        if url != job.url { act { try await store.setJobField(id, .url, to: url) } }
                        dismiss()
                    }
                    .fontWeight(.semibold)
                }
            }
            .onAppear {
                posting = job.posting
                url = job.url
            }
        }
    }
}

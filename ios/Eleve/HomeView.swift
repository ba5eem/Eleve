import SwiftUI
import UIKit
import EleveCore
import EleveUI

/// One step from posting to packet, as on the web (src/components/packet/PasteHome.tsx):
/// paste the job, tap Generate, and the whole packet opens.
struct HomeView: View {
    @Environment(AppStore.self) private var store
    @Environment(Router.self) private var router
    @State private var posting = ""
    @State private var url = ""
    @State private var tooShort = false
    @State private var duplicate: AppRecord?
    @State private var needLibrary = false
    @State private var note: String?
    @FocusState private var editorFocused: Bool

    /// A posting shorter than this is almost certainly not the whole description.
    static let minWords = 15

    private var words: Int { posting.split(whereSeparator: \.isWhitespace).count }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                header
                if let note = store.importNote {
                    noteTile(note) { store.dismissImportNote() }
                }
                postingTile
                if store.librarySummary.isEmpty {
                    emptyLibraryTile
                } else {
                    libraryTile
                }
                if !store.applications.isEmpty { recentTile }
                Text("Everything stays on this \(ThisDevice.name). No account, works offline.")
                    .scaledFont(size: 13)
                    .foregroundStyle(Theme.muted)
                    .padding(.horizontal, 4)
            }
            .padding(.horizontal, Theme.pagePadding)
            .padding(.top, 4)
            .padding(.bottom, 24)
            .frame(maxWidth: Theme.readableWidth + 2 * Theme.pagePadding)
            .frame(maxWidth: .infinity)
        }
        .scrollDismissesKeyboard(.interactively)
        .background(Theme.bg)
        .toolbar(.hidden, for: .navigationBar)
        .alert("Couldn't do that", isPresented: Binding(get: { note != nil }, set: { if !$0 { note = nil } })) {
            Button("OK", role: .cancel) {}
        } message: { Text(note ?? "") }
        #if DEBUG
        .task {
            if DemoLaunch.prefill, posting.isEmpty,
               let postings = try? await store.engine.call("samplePostings", as: [String: String].self) {
                posting = postings["sample"] ?? ""
            }
        }
        #endif
    }

    /// The name on the left, Applications and Library on the right, as the web app's header.
    private var header: some View {
        HStack(spacing: 4) {
            Text("Elevé")
                .displayFont(size: 26)
                .accessibilityAddTraits(.isHeader)
            Spacer()
            Button("Applications") { router.push(.applications) }
                .buttonStyle(.eleveSoftSmall)
            Button("Library") { router.push(.library) }
                .buttonStyle(.eleveSoftSmall)
                .accessibilityLabel("Career library")
        }
        .foregroundStyle(Theme.text)
        .padding(.vertical, 6)
    }

    // MARK: Posting

    private var postingTile: some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack(alignment: .firstTextBaseline) {
                HStack(alignment: .firstTextBaseline, spacing: 6) {
                    Text("01").displayFont(size: 15)
                    Text("Posting").scaledFont(size: 15, weight: .semibold)
                }
                Spacer()
                Text("Nothing you paste leaves this \(ThisDevice.name)")
                    .scaledFont(size: 12, weight: .semibold)
                    .foregroundStyle(Theme.muted)
                    .multilineTextAlignment(.trailing)
            }
            Text("Paste a job.\nGet the packet.")
                .displayFont(size: 42)
                .fixedSize(horizontal: false, vertical: true)
                .accessibilityAddTraits(.isHeader)
                .padding(.bottom, 4)

            ZStack(alignment: .topLeading) {
                TextEditor(text: $posting)
                    .focused($editorFocused)
                    .scaledFont(size: 16)
                    .scrollContentBackground(.hidden)
                    .padding(.horizontal, 10)
                    .padding(.vertical, 8)
                    .accessibilityLabel("Job description")
                    .accessibilityIdentifier("Posting")
                    .onChange(of: posting) {
                        tooShort = false
                        duplicate = nil
                    }
                if posting.isEmpty {
                    Text("Paste the full job posting here")
                        .scaledFont(size: 16)
                        .foregroundStyle(Theme.muted)
                        .padding(.horizontal, 15)
                        .padding(.vertical, 16)
                        .allowsHitTesting(false)
                        .accessibilityHidden(true)
                }
            }
            .frame(minHeight: 220)
            .background(Theme.wash, in: RoundedRectangle(cornerRadius: Theme.controlRadius, style: .continuous))
            .overlay(RoundedRectangle(cornerRadius: Theme.controlRadius, style: .continuous).stroke(Theme.accent.opacity(editorFocused ? 0.4 : 0), lineWidth: 2))

            Text(help)
                .scaledFont(size: 14, weight: tooShort ? .medium : .regular)
                .foregroundStyle(tooShort ? Theme.bad : Theme.muted)
                .accessibilityIdentifier("PostingHelp")

            HStack(spacing: 10) {
                Text("Link, for reference").scaledFont(size: 12, weight: .semibold).foregroundStyle(Theme.muted)
                TextField("example.com/careers/123", text: $url)
                    .scaledFont(size: 15)
                    .keyboardType(.URL)
                    .textInputAutocapitalization(.never)
                    .autocorrectionDisabled()
            }
            .padding(.horizontal, 14)
            .frame(minHeight: 46)
            .background(Theme.wash, in: RoundedRectangle(cornerRadius: Theme.controlRadius, style: .continuous))

            HStack(spacing: 10) {
                Button {
                    if let text = UIPasteboard.general.string?.trimmingCharacters(in: .whitespacesAndNewlines), !text.isEmpty {
                        posting = text
                    } else {
                        note = "Your clipboard is empty. Copy the job posting first."
                    }
                } label: {
                    Label("Paste", systemImage: "doc.on.clipboard")
                }
                .buttonStyle(.eleveSoft)

                Button {
                    generate()
                } label: {
                    Label("Generate", systemImage: "arrow.right")
                        .labelStyle(TrailingIcon())
                }
                .buttonStyle(.eleveGo)
                .accessibilityIdentifier("Generate")
            }

            Text("A link alone can't be read offline. The posting text is what gets matched.")
                .scaledFont(size: 13)
                .foregroundStyle(Theme.muted)

            if let duplicate {
                VStack(alignment: .leading, spacing: 10) {
                    Text("You already have this posting: **\(duplicate.summary.label)**, \(duplicate.summary.status.label.lowercased()) \(duplicate.summary.updated.formatted(.relative(presentation: .named))).")
                        .scaledFont(size: 15)
                    HStack(spacing: 8) {
                        Button("Open it") { router.open(duplicate.id) }
                            .buttonStyle(.elevePrimary)
                        Button("Generate a new one") { generate(force: true) }
                            .buttonStyle(.eleveSoft)
                    }
                }
                .washed(padding: 14)
            }
        }
        .tile(Theme.stPosting)
    }

    private var help: String {
        let min = Self.minWords
        if tooShort { return "That's \(words) word\(words == 1 ? "" : "s"). Paste the whole description, at least \(min) words, including what they're looking for." }
        if words > 0 && words < min { return "\(words) of \(min) words. Paste the whole description so the requirements can be read." }
        return "Paste the whole posting: the title, what you'd do and what they're looking for."
    }

    private func generate(force: Bool = false) {
        guard words >= Self.minWords else {
            tooShort = true
            editorFocused = true
            return
        }
        if store.librarySummary.isEmpty {
            needLibrary = true
            return
        }
        if !force, let existing = store.savedApplication(withPosting: posting) {
            duplicate = existing
            return
        }
        editorFocused = false
        let text = posting.trimmingCharacters(in: .whitespacesAndNewlines)
        router.generate(posting: text, url: url.trimmingCharacters(in: .whitespacesAndNewlines))
        posting = ""
        url = ""
        duplicate = nil
    }

    // MARK: Library and applications

    private var emptyLibraryTile: some View {
        VStack(alignment: .leading, spacing: 8) {
            Text("Your library is empty").scaledFont(size: 17, weight: .semibold)
            Text(needLibrary
                 ? "Add your experience first. Every line in a packet comes from your library, so there's nothing to match yet. Your posting stays here."
                 : "Every line in a packet comes from your library. Import a resume once; each posting after that takes seconds.")
                .scaledFont(size: 15)
                .foregroundStyle(Theme.muted)
            HStack(spacing: 8) {
                Button("Import my resume") { router.push(.importResume) }
                    .buttonStyle(.elevePrimary)
                Button("Add by hand") { router.push(.library) }
                    .buttonStyle(.eleveSoft)
            }
            .padding(.top, 4)
            Button("Set up on the web? Restore its backup") { router.push(.restoreBackup) }
                .scaledFont(size: 14, weight: .semibold)
                .foregroundStyle(Theme.accent)
                .frame(minHeight: 44)
                .accessibilityHint("Brings over a career library saved as a backup file from the web app")
            Button("Try the sample profile") {
                Task {
                    do { try await store.useSampleLibrary() } catch { note = String(describing: error) }
                }
            }
            .scaledFont(size: 14, weight: .semibold)
            .foregroundStyle(Theme.accent)
            .frame(minHeight: 44)
        }
        .tile(needLibrary ? Theme.stSend : Theme.sand)
        .accessibilityElement(children: .contain)
    }

    private var libraryTile: some View {
        let lib = store.librarySummary
        return Button { router.push(.library) } label: {
            VStack(alignment: .leading, spacing: 4) {
                SectionLabel("Library")
                HStack(alignment: .firstTextBaseline, spacing: 6) {
                    Text("\(lib.lineCount)").displayFont(size: 40)
                    Text(lib.lineCount == 1 ? "line" : "lines").displayFont(size: 18)
                }
                Text("\(plural(lib.roles.count, "role")) · \(plural(lib.skills.count, "skill"))")
                    .scaledFont(size: 13, weight: .semibold)
                    .foregroundStyle(Theme.muted)
            }
            .foregroundStyle(Theme.text)
            .card(padding: 20)
        }
        .buttonStyle(.plain)
        .accessibilityLabel("Career library, \(plural(lib.lineCount, "line")), \(plural(lib.roles.count, "role"))")
    }

    private var recentTile: some View {
        let apps = store.applications
        let sent = apps.compactMap(\.summary.sent)
        let average = sent.isEmpty ? nil : Int((Double(sent.map(\.alignment).reduce(0, +)) / Double(sent.count)).rounded())
        return VStack(alignment: .leading, spacing: 4) {
            Button { router.push(.applications) } label: {
                VStack(alignment: .leading, spacing: 4) {
                    SectionLabel(average != nil ? "Average fit · \(sent.count) sent" : plural(apps.count, "application"))
                    if let average { Text("\(average)").displayFont(size: 40).monospacedDigit() }
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            ForEach(apps.prefix(4)) { app in
                Button { router.open(app.id) } label: {
                    HStack(spacing: 10) {
                        Circle().fill(statusColor(app.summary.status)).frame(width: 10, height: 10).accessibilityHidden(true)
                        Text(app.summary.job.company.isEmpty ? (app.summary.job.title.isEmpty ? "Untitled" : app.summary.job.title) : app.summary.job.company)
                            .scaledFont(size: 15, weight: .semibold)
                            .lineLimit(1)
                        Spacer(minLength: 8)
                        Text(app.summary.status.label).scaledFont(size: 14).foregroundStyle(Theme.muted)
                    }
                    .frame(minHeight: 36)
                    .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .accessibilityLabel("\(app.summary.label), \(app.summary.status.label)")
            }
        }
        .foregroundStyle(Theme.text)
        .card(padding: 20)
    }

    private func noteTile(_ text: String, dismiss: @escaping () -> Void) -> some View {
        HStack(alignment: .top, spacing: 10) {
            Text(text).scaledFont(size: 15)
            Spacer(minLength: 0)
            Button("Dismiss", action: dismiss).buttonStyle(.eleveSoftSmall)
        }
        .tile(Theme.accentSoft, padding: 16)
    }
}

/// A status's dot colour, as the web app's applications list.
func statusColor(_ status: AppStatus) -> Color {
    switch status {
    case .saved: Theme.muted
    case .applied: Theme.accent
    case .interviewing: Theme.tangerine
    case .offer: Theme.good
    case .rejected, .withdrawn: Theme.bad.opacity(0.6)
    }
}

func plural(_ n: Int, _ word: String) -> String { "\(n) \(word)\(n == 1 ? "" : "s")" }

/// Text first, then the icon, as the web app's Generate button.
struct TrailingIcon: LabelStyle {
    func makeBody(configuration: Configuration) -> some View {
        HStack(spacing: 8) {
            configuration.title
            configuration.icon
        }
    }
}

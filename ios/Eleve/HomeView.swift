import SwiftUI
import EleveCore
import EleveUI

/// One question: found your next opportunity? Paste the job and go.
struct HomeView: View {
    @Environment(AppStore.self) private var store
    @Environment(Router.self) private var router
    @State private var posting = ""
    @State private var creating = false
    @State private var error: String?
    @FocusState private var editorFocused: Bool

    private var canStart: Bool { !posting.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty && !creating }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                header
                if let note = store.importNote {
                    HStack(alignment: .top, spacing: 10) {
                        Image(systemName: "checkmark.circle.fill").foregroundStyle(Theme.good)
                        Text(note).scaledFont(size: 15).foregroundStyle(Theme.text)
                        Spacer(minLength: 0)
                        Button("Dismiss", systemImage: "xmark") { store.dismissImportNote() }
                            .labelStyle(.iconOnly)
                            .foregroundStyle(Theme.muted)
                            .frame(minWidth: 44, minHeight: 44)
                    }
                    .card(padding: 12)
                }

                VStack(alignment: .leading, spacing: 8) {
                    Text("Found your next opportunity?")
                        .scaledFont(size: 30, weight: .bold)
                        .tracking(-0.5)
                        .accessibilityAddTraits(.isHeader)
                    Text("Paste the job description. We'll find the experience you already have that fits.")
                        .scaledFont(size: 16)
                        .foregroundStyle(Theme.muted)
                }

                VStack(alignment: .leading, spacing: 8) {
                    SectionLabel("Job description")
                    ZStack(alignment: .topLeading) {
                        TextEditor(text: $posting)
                            .focused($editorFocused)
                            .scaledFont(size: 16)
                            .scrollContentBackground(.hidden)
                            .padding(.horizontal, 11)
                            .padding(.vertical, 8)
                            .accessibilityLabel("Job description")
                        if posting.isEmpty {
                            Text("Paste the posting here…")
                                .scaledFont(size: 16)
                                .foregroundStyle(Theme.muted)
                                .padding(.horizontal, 16)
                                .padding(.vertical, 16)
                                .allowsHitTesting(false)
                                .accessibilityHidden(true)
                        }
                    }
                    .frame(height: 200)
                    .background(Theme.surface, in: RoundedRectangle(cornerRadius: Theme.cornerRadius, style: .continuous))
                    .overlay(RoundedRectangle(cornerRadius: Theme.cornerRadius, style: .continuous).stroke(editorFocused ? Theme.accent : Theme.border, lineWidth: editorFocused ? 1.5 : 1))
                }

                if let app = store.inProgress {
                    VStack(alignment: .leading, spacing: 8) {
                        SectionLabel("Pick up where you left off")
                        Button { router.open(app.summary) } label: {
                            HStack(spacing: 12) {
                                VStack(alignment: .leading, spacing: 2) {
                                    Text(app.summary.job.title.isEmpty ? "Untitled application" : app.summary.job.title)
                                        .scaledFont(size: 16, weight: .semibold)
                                        .foregroundStyle(Theme.text)
                                    Text([app.summary.job.company, "Step \(app.summary.step.number) of 5, \(app.summary.step.label)"].filter { !$0.isEmpty }.joined(separator: " · "))
                                        .scaledFont(size: 14)
                                        .foregroundStyle(Theme.muted)
                                }
                                Spacer(minLength: 0)
                                Image(systemName: "chevron.right").scaledFont(size: 14, weight: .semibold).foregroundStyle(Theme.muted).accessibilityHidden(true)
                            }
                            .card(padding: 14)
                        }
                        .buttonStyle(.plain)
                    }
                }

                if let error {
                    Text(error).scaledFont(size: 14).foregroundStyle(Theme.bad)
                }
            }
            .padding(.horizontal, Theme.pagePadding)
            .padding(.top, 8)
            .frame(maxWidth: Theme.readableWidth + 2 * Theme.pagePadding)
            .frame(maxWidth: .infinity)
        }
        .scrollDismissesKeyboard(.interactively)
        .background(Theme.bg)
        .toolbar(.hidden, for: .navigationBar)
        #if DEBUG
        .task {
            if DemoLaunch.prefill, posting.isEmpty,
               let postings = try? await store.engine.call("samplePostings", as: [String: String].self) {
                posting = postings["sample"] ?? ""
            }
        }
        #endif
        .bottomAction {
            Button {
                Task { await start() }
            } label: {
                if creating { ProgressView().tint(Theme.onAccent) } else { Text("Find my matches") }
            }
            .buttonStyle(.elevePrimary)
            .disabled(!canStart)
            Text("Everything stays on this \(ThisDevice.name).")
                .scaledFont(size: 13)
                .foregroundStyle(Theme.muted)
        }
    }

    /// Logo and name on the left, Applications and Career library on the right.
    private var header: some View {
        HStack(spacing: 10) {
            LogoMark()
            Text("Elevé").scaledFont(size: 20, weight: .bold)
                .accessibilityAddTraits(.isHeader)
            Spacer()
            Button { router.push(.applications) } label: {
                Image(systemName: "list.bullet.rectangle").scaledFont(size: 20)
                    .frame(width: 44, height: 44)
            }
            .accessibilityLabel("Applications")
            Button { router.push(.library) } label: {
                Image(systemName: "books.vertical").scaledFont(size: 20)
                    .frame(width: 44, height: 44)
            }
            .accessibilityLabel("Career library")
        }
        .foregroundStyle(Theme.text)
    }

    private func start() async {
        creating = true
        defer { creating = false }
        do {
            let id = try await store.createApplication(posting: posting)
            posting = ""
            editorFocused = false
            error = nil
            router.push(.step(id: id, step: .job))
        } catch {
            self.error = "Couldn't read that posting. \(error)"
        }
    }
}

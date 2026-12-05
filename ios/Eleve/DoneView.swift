import SwiftUI
import EleveCore
import EleveUI

/// After exporting: the file to share, the application's status, and "I applied".
struct DoneView: View {
    let id: String
    let file: URL
    @Environment(AppStore.self) private var store
    @Environment(Router.self) private var router
    @State private var sharing = false
    @State private var shownShare = false
    @State private var failure: String?

    private var app: ApplicationSummary? { store.application(id)?.summary }
    private var applied: Bool { app?.status == .applied }

    @State private var arrived = false

    var body: some View {
        ScrollView {
            VStack(spacing: 16) {
                Image(systemName: "checkmark")
                    .scaledFont(size: 36, weight: .bold)
                    .foregroundStyle(Theme.good)
                    .padding(24)
                    .background(Theme.goodSoft, in: Circle())
                    .accessibilityHidden(true)
                    .padding(.top, 40)
                VStack(spacing: 8) {
                    Text("Ready to apply").scaledFont(size: 30, weight: .bold).tracking(-0.5).accessibilityAddTraits(.isHeader)
                    Text("Your resume for \(app?.label ?? "this job") is exported and saved with the application.")
                        .scaledFont(size: 16)
                        .foregroundStyle(Theme.muted)
                        .multilineTextAlignment(.center)
                }
                card
            }
            .pageContent()
        }
        .background(Theme.bg)
        .navigationBarBackButtonHidden()
        .onAppear { arrived = true }
        .sensoryFeedback(.success, trigger: arrived)
        .sensoryFeedback(trigger: applied) { _, now in now ? .success : nil }
        .toolbar(.hidden, for: .navigationBar)
        .bottomAction {
            Button(applied ? "Marked as applied ✓" : "I applied") {
                let next: AppStatus = applied ? .ready : .applied
                Task {
                    do { try await store.setStatus(id, next) } catch { failure = String(describing: error) }
                }
            }
            .buttonStyle(.elevePrimary)
            Button("Back to home") { router.home() }
                .scaledFont(size: 16)
                .frame(minHeight: 44)
        }
        .sheet(isPresented: $sharing) { ShareSheet(url: file).presentationDetents([.medium, .large]) }
        .onAppear {
            guard !shownShare else { return }
            shownShare = true
            sharing = true
        }
        .alert("That didn't save", isPresented: Binding(get: { failure != nil }, set: { if !$0 { failure = nil } })) {
            Button("OK", role: .cancel) {}
        } message: { Text(failure ?? "") }
    }

    private var card: some View {
        VStack(spacing: 0) {
            HStack(spacing: 12) {
                Text(file.pathExtension.uppercased())
                    .scaledFont(size: 11, weight: .bold)
                    .foregroundStyle(Theme.bad)
                    .frame(width: 36, height: 44)
                    .background(Theme.badSoft, in: RoundedRectangle(cornerRadius: 6, style: .continuous))
                    .accessibilityHidden(true)
                VStack(alignment: .leading, spacing: 2) {
                    Text(file.lastPathComponent).scaledFont(size: 15, weight: .semibold).lineLimit(1).truncationMode(.middle)
                    Text(size).scaledFont(size: 13).foregroundStyle(Theme.muted)
                }
                Spacer()
                Button { sharing = true } label: {
                    Image(systemName: "square.and.arrow.up")
                        .scaledFont(size: 18, weight: .semibold)
                        .frame(width: 44, height: 44)
                        .background(Theme.accentSoft, in: RoundedRectangle(cornerRadius: 12, style: .continuous))
                }
                .accessibilityLabel("Share \(file.lastPathComponent)")
            }
            .padding(.horizontal, 16)
            .padding(.vertical, 12)
            Divider()
            HStack {
                Text("Status").scaledFont(size: 15)
                Spacer()
                Text(applied ? "Applied" : app?.status.label ?? "")
                    .scaledFont(size: 13, weight: .semibold)
                    .foregroundStyle(applied ? Theme.accentText : Theme.good)
                    .padding(.horizontal, 10)
                    .padding(.vertical, 4)
                    .background(applied ? Theme.accentSoft : Theme.goodSoft, in: Capsule())
            }
            .padding(.horizontal, 16)
            .padding(.vertical, 12)
            Divider()
            HStack(alignment: .top, spacing: 10) {
                Image(systemName: "books.vertical").foregroundStyle(Theme.muted)
                Text("The examples you used and your tailored summary were saved to your career library, so the next application starts further ahead.")
                    .scaledFont(size: 14)
                    .foregroundStyle(Theme.muted)
            }
            .padding(.horizontal, 16)
            .padding(.vertical, 12)
        }
        .background(Theme.surface, in: RoundedRectangle(cornerRadius: Theme.cornerRadius, style: .continuous))
        .overlay(RoundedRectangle(cornerRadius: Theme.cornerRadius, style: .continuous).stroke(Theme.border, lineWidth: 1))
    }

    private var size: String {
        let bytes = (try? file.resourceValues(forKeys: [.fileSizeKey]).fileSize) ?? 0
        return ByteCountFormatter.string(fromByteCount: Int64(bytes), countStyle: .file)
    }
}

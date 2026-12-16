import SwiftUI
import EleveCore
import EleveUI

/// Every job prepared for, newest first, with status and follow-up nudges.
struct ApplicationsScreen: View {
    @Environment(\.dynamicTypeSize) private var typeSize
    @Environment(AppStore.self) private var store
    @Environment(Router.self) private var router
    @State private var rows: [String: ApplicationRow] = [:]
    @State private var filter: AppStatus?
    @State private var deleting: AppRecord?
    @State private var failure: String?

    private var list: [AppRecord] { store.applications.filter { filter == nil || $0.summary.status == filter } }

    var body: some View {
        List {
            if !store.applications.isEmpty {
                filters
                    .listRowInsets(EdgeInsets())
                    .listRowBackground(Color.clear)
                    .listRowSeparator(.hidden)
            }
            if list.isEmpty {
                ContentUnavailableView {
                    Label(store.applications.isEmpty ? "No applications yet" : "Nothing with this status", systemImage: "tray")
                } description: {
                    Text(store.applications.isEmpty ? "Paste a job description on Home to start one." : "Pick another status above.")
                } actions: {
                    if store.applications.isEmpty { Button("Paste a job description") { router.home() } }
                }
                .listRowBackground(Color.clear)
            } else {
                Section {
                    ForEach(list) { app in row(app).listRowBackground(Theme.sand) }
                }
            }
        }
        .scrollContentBackground(.hidden)
        .frame(maxWidth: Theme.readableWidth + 2 * Theme.pagePadding)
        .frame(maxWidth: .infinity)
        .background(Theme.bg)
        .navigationTitle("Applications")
        .toolbar {
            ToolbarItem(placement: .primaryAction) {
                Button("New application", systemImage: "plus") { router.home() }
            }
        }
        .task(id: store.revision) {
            rows = Dictionary(uniqueKeysWithValues: ((try? await store.applicationRows()) ?? []).map { ($0.id, $0) })
        }
        .alert("Delete this application?", isPresented: Binding(get: { deleting != nil }, set: { if !$0 { deleting = nil } }), presenting: deleting) { app in
            Button("Delete", role: .destructive) { run { try await store.deleteApplication(app.id) } }
            Button("Cancel", role: .cancel) {}
        } message: { _ in
            Text("Your career library is not affected.")
        }
        .alert("That didn't save", isPresented: Binding(get: { failure != nil }, set: { if !$0 { failure = nil } })) {
            Button("OK", role: .cancel) {}
        } message: { Text(failure ?? "") }
    }

    private var filters: some View {
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: 6) {
                chip("All", count: nil, on: filter == nil) { filter = nil }
                ForEach(AppStatus.allCases, id: \.self) { status in
                    let n = store.applications.filter { $0.summary.status == status }.count
                    chip(status.label, count: n > 0 ? n : nil, on: filter == status) { filter = status }
                }
            }
            .padding(.vertical, 4)
        }
    }

    private func chip(_ label: String, count: Int?, on: Bool, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Text(label + (count.map { " · \($0)" } ?? ""))
                .scaledFont(size: 14, weight: on ? .semibold : .regular)
                .foregroundStyle(on ? Theme.bg : Theme.muted)
                .padding(.horizontal, 12)
                .frame(height: 34)
                .background(on ? Theme.text : Theme.text.opacity(0.07), in: Capsule())
        }
        .buttonStyle(.plain)
        .accessibilityAddTraits(on ? .isSelected : [])
    }

    private func row(_ app: AppRecord) -> some View {
        let s = app.summary
        let info = rows[app.id]
        // At accessibility text sizes the status goes under the title, so the title can wrap.
        let layout = typeSize.isAccessibilitySize
            ? AnyLayout(VStackLayout(alignment: .leading, spacing: 8))
            : AnyLayout(HStackLayout(alignment: .top, spacing: 12))
        return layout {
            Button { router.open(s.id) } label: {
                VStack(alignment: .leading, spacing: 3) {
                    Text(s.job.title.isEmpty ? "Untitled role" : s.job.title).scaledFont(size: 16, weight: .semibold).lineLimit(typeSize.isAccessibilitySize ? nil : 2)
                    Text([info?.detail ?? "", "updated \(s.updated.formatted(.relative(presentation: .named)))"].filter { !$0.isEmpty }.joined(separator: " · "))
                        .scaledFont(size: 14).foregroundStyle(Theme.muted).lineLimit(2)
                    if s.status != .saved, let since = info?.statusDate {
                        Text("\(s.status.label) \(since.formatted(.relative(presentation: .named)))").scaledFont(size: 13).foregroundStyle(Theme.muted)
                    }
                    if let hint = info?.followUp {
                        Text(hint).scaledFont(size: 13).foregroundStyle(Theme.warn)
                    }
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            Menu {
                Picker("Status", selection: Binding(get: { s.status }, set: { status in run { try await store.setStatus(s.id, status) } })) {
                    ForEach(AppStatus.allCases, id: \.self) { Text($0.label).tag($0) }
                }
            } label: {
                Text(s.status.label)
                    .scaledFont(size: 13, weight: .semibold)
                    .lineLimit(1)
                    .fixedSize()
                    .padding(.horizontal, 10)
                    .frame(minHeight: 30)
                    .background(Theme.text.opacity(0.08), in: Capsule())
            }
            .accessibilityLabel("Status: \(s.status.label)")
            .sensoryFeedback(.selection, trigger: s.status)
        }
        .padding(.vertical, 4)
        .swipeActions {
            Button("Delete", systemImage: "trash", role: .destructive) { deleting = app }
        }
        .contextMenu {
            Button("Delete", systemImage: "trash", role: .destructive) { deleting = app }
        }
    }

    private func run(_ work: @escaping @MainActor () async throws -> Void) {
        Task { do { try await work() } catch { failure = String(describing: error) } }
    }
}

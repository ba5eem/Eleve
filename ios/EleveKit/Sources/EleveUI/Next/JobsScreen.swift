import SwiftUI
import EleveCore

/*
 * Opportunities: paste a posting, or open a saved one (src/app/app/Jobs.tsx).
 */

extension NextSavedItem {
    /// "today", or the month and day it was added.
    var day: String {
        let date = Date(timeIntervalSince1970: createdAt / 1000)
        return Calendar.current.isDateInToday(date) ? "today" : date.formatted(.dateTime.month(.abbreviated).day())
    }
}

/// The posting's text with its skills underlined (`.term`).
struct HighlightedText: View {
    let segments: [NextSegment]
    @Environment(\.ev) private var ev

    var body: some View {
        var out = AttributedString()
        for part in segments {
            var piece = AttributedString(part.text)
            if part.term {
                piece.inlinePresentationIntent = .stronglyEmphasized
                piece.foregroundColor = ev.ink
                piece.underlineStyle = Text.LineStyle(pattern: .solid, color: ev.accent)
            }
            out += piece
        }
        return Text(out)
    }
}

/// A heading on the new screens (`.ev h1`, `h2`).
struct EvHeading: View {
    let text: String
    var size: CGFloat = EvText.xxl
    @Environment(\.ev) private var ev

    init(_ text: String, size: CGFloat = EvText.xxl) {
        self.text = text
        self.size = size
    }

    var body: some View {
        Text(text).evDisplay(size).foregroundStyle(ev.ink).accessibilityAddTraits(.isHeader)
    }
}

public struct JobsScreen: View {
    @Bindable var model: NextModel
    @State private var note = ""
    @State private var reading = false
    @FocusState private var pasteFocused: Bool
    @Environment(\.ev) private var ev

    public init(model: NextModel) { self.model = model }

    public var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            EvHeading("Opportunities").padding(.bottom, EvSpace.md)
            if model.libraryEmpty {
                Text(emptyNote)
                .evFont(EvText.md)
                .foregroundStyle(ev.ink2)
                .padding(.bottom, EvSpace.md)
                .onTapGesture { model.screen = .library }
                .accessibilityAddTraits(.isLink)
                .accessibilityHint("Opens the library")
            }
            paste
            if !model.saved.isEmpty {
                EvHeading("Saved", size: EvText.lg)
                    .padding(.top, EvSpace.xl)
                    .padding(.bottom, EvSpace.sm)
                VStack(spacing: EvSpace.xs) {
                    ForEach(model.saved) { item in row(item) }
                }
            }
        }
        .padding(.horizontal, EvSpace.gutter)
        .padding(.top, EvSpace.xl)
    }

    private var emptyNote: AttributedString {
        var link = AttributedString("Add your experience")
        link.foregroundColor = ev.accent
        link.underlineStyle = Text.LineStyle(pattern: .solid, color: ev.accent)
        return AttributedString("Your library is empty, so there's nothing to build a resume from yet. ") + link + AttributedString(" first, or paste a posting now and come back to it.")
    }

    private var paste: some View {
        VStack(alignment: .leading, spacing: EvSpace.xs) {
            Text("Paste a job posting").evFont(EvText.md, weight: .semibold).foregroundStyle(ev.ink)
            ZStack(alignment: .topLeading) {
                if model.pasteText.isEmpty {
                    Text("The whole posting: title, company, what they're looking for.")
                        .evFont(EvText.md)
                        .foregroundStyle(ev.muted)
                        .padding(EvSpace.sm)
                        .allowsHitTesting(false)
                }
                TextEditor(text: $model.pasteText)
                    .evFont(EvText.md)
                    .foregroundStyle(ev.ink)
                    .scrollContentBackground(.hidden)
                    .padding(.horizontal, EvSpace.xs)
                    .padding(.vertical, EvSpace.xxs)
                    .focused($pasteFocused)
                    .accessibilityLabel("Paste a job posting")
                    .onChange(of: model.pasteText) { note = "" }
            }
            .frame(minHeight: 120)
            .background(ev.paper, in: RoundedRectangle(cornerRadius: EvRadius.control, style: .continuous))
            .overlay {
                RoundedRectangle(cornerRadius: EvRadius.control, style: .continuous)
                    .strokeBorder(pasteFocused ? ev.focus : ev.rule, lineWidth: pasteFocused ? 2 : 1)
            }
            Text(note.isEmpty ? "Copy the whole posting from the job's page. It's read on this device." : note)
                .evFont(EvText.sm)
                .foregroundStyle(ev.muted)
                .accessibilityAddTraits(.updatesFrequently)
            Button("Read posting") {
                reading = true
                Task {
                    defer { reading = false }
                    if let problem = await model.pasteProblem(model.pasteText) {
                        note = problem
                        announce(problem)
                        return
                    }
                    pasteFocused = false
                    await model.start(posting: model.pasteText)
                }
            }
            .buttonStyle(.evPrimary)
            .disabled(reading)
            .frame(maxWidth: .infinity)
        }
        .padding(EvSpace.md)
        .background(ev.paper2, in: RoundedRectangle(cornerRadius: EvRadius.card, style: .continuous))
        .overlay { RoundedRectangle(cornerRadius: EvRadius.card, style: .continuous).strokeBorder(ev.rule, lineWidth: 1) }
    }

    private func score(_ label: String, _ n: Int?) -> EvTag {
        guard let n else { return EvTag("\(label) not scanned", .out) }
        return EvTag("\(label) \(n)", n >= 90 ? .good : .inLibrary)
    }

    private func row(_ item: NextSavedItem) -> some View {
        let current = item.id == model.openID
        return ZStack(alignment: .topTrailing) {
            Button {
                Task { await model.open(item.id) }
            } label: {
                VStack(alignment: .leading, spacing: EvSpace.xxxs) {
                    Text(item.title).evFont(EvText.lg, weight: .semibold).foregroundStyle(ev.ink)
                    Text(item.company.isEmpty ? "Company not found in the posting" : item.company)
                        .evFont(EvText.md).foregroundStyle(ev.ink2)
                    EvFlow(spacing: EvSpace.xs) {
                        Text("\(item.source), \(item.day)").evFont(EvText.sm).foregroundStyle(ev.muted).padding(.trailing, EvSpace.xxs)
                        score("Resume", item.resume)
                        score("Letter", item.letter)
                    }
                    .padding(.top, EvSpace.xxs)
                }
                .multilineTextAlignment(.leading)
                .frame(maxWidth: .infinity, alignment: .leading)
                .padding(EvSpace.md)
                .padding(.trailing, 96)
                .background(ev.paper, in: RoundedRectangle(cornerRadius: EvRadius.card, style: .continuous))
                .overlay {
                    RoundedRectangle(cornerRadius: EvRadius.card, style: .continuous)
                        .strokeBorder(current ? ev.accent : ev.rule, lineWidth: current ? 2 : 1)
                }
            }
            .buttonStyle(.plain)
            .accessibilityAddTraits(current ? [.isSelected] : [])
            Button("Remove") { Task { await model.remove(item.id) } }
                .buttonStyle(.evQuiet)
                .padding(EvSpace.sm)
                .accessibilityLabel("Remove \(item.title)\(item.company.isEmpty ? "" : " at \(item.company)")")
        }
    }
}

/// Lays its children out in rows, wrapping like `flex-wrap`.
struct EvFlow: Layout {
    var spacing: CGFloat = EvSpace.xs

    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
        let rows = arrange(proposal.width ?? .infinity, subviews)
        return CGSize(width: rows.width, height: rows.height)
    }

    func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
        let rows = arrange(bounds.width, subviews)
        for (i, point) in rows.points.enumerated() {
            subviews[i].place(at: CGPoint(x: bounds.minX + point.x, y: bounds.minY + point.y), proposal: ProposedViewSize(rows.sizes[i]))
        }
    }

    private func arrange(_ width: CGFloat, _ subviews: Subviews) -> (points: [CGPoint], sizes: [CGSize], width: CGFloat, height: CGFloat) {
        var points: [CGPoint] = []
        var sizes: [CGSize] = []
        var x: CGFloat = 0, y: CGFloat = 0, rowHeight: CGFloat = 0, widest: CGFloat = 0
        for view in subviews {
            let size = view.sizeThatFits(ProposedViewSize(width: width, height: nil))
            if x > 0, x + size.width > width {
                x = 0
                y += rowHeight + spacing
                rowHeight = 0
            }
            points.append(CGPoint(x: x, y: y))
            sizes.append(size)
            x += size.width + spacing
            rowHeight = max(rowHeight, size.height)
            widest = max(widest, x - spacing)
        }
        return (points, sizes, widest, y + rowHeight)
    }
}

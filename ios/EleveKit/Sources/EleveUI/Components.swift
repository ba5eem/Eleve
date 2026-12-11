import SwiftUI
import EleveCore

// MARK: Buttons

/// The one blue button at the bottom of each step.
public struct PrimaryButtonStyle: ButtonStyle {
    @Environment(\.isEnabled) private var isEnabled
    public init() {}
    public func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .scaledFont(size: 17, weight: .semibold)
            .frame(maxWidth: .infinity, minHeight: 54)
            .foregroundStyle(Theme.onAccent)
            .background(Theme.accent.opacity(isEnabled ? (configuration.isPressed ? 0.85 : 1) : 0.4), in: RoundedRectangle(cornerRadius: Theme.cornerRadius, style: .continuous))
            .contentShape(Rectangle())
    }
}

/// A light-blue button for secondary actions such as "Improve this section".
public struct SoftButtonStyle: ButtonStyle {
    public init() {}
    public func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .scaledFont(size: 16, weight: .semibold)
            .frame(maxWidth: .infinity, minHeight: 48)
            .foregroundStyle(Theme.accentText)
            .background(Theme.accentSoft.opacity(configuration.isPressed ? 0.7 : 1), in: RoundedRectangle(cornerRadius: 14, style: .continuous))
    }
}

extension ButtonStyle where Self == PrimaryButtonStyle {
    public static var elevePrimary: PrimaryButtonStyle { PrimaryButtonStyle() }
}

extension ButtonStyle where Self == SoftButtonStyle {
    public static var eleveSoft: SoftButtonStyle { SoftButtonStyle() }
}

// MARK: Layout

extension View {
    /// Pins content (usually the primary button) to the bottom, above the home indicator.
    public func bottomAction<Content: View>(@ViewBuilder _ content: () -> Content) -> some View {
        safeAreaInset(edge: .bottom, spacing: 0) {
            VStack(spacing: 8) { content() }
                .frame(maxWidth: Theme.readableWidth)
                .padding(.horizontal, Theme.pagePadding)
                .frame(maxWidth: .infinity)
                .padding(.top, 12)
                .padding(.bottom, 8)
                .background(Theme.surface)
                .overlay(alignment: .top) { Theme.border.frame(height: 1) }
                .accessibilityElement(children: .contain)
                .accessibilityIdentifier("BottomAction")
        }
    }

    /// A screen's scrolling content: page padding, and on iPad a readable
    /// column in the middle instead of lines the width of the screen.
    public func pageContent() -> some View {
        self.padding(Theme.pagePadding)
            .frame(maxWidth: Theme.readableWidth + 2 * Theme.pagePadding)
            .frame(maxWidth: .infinity)
    }

    /// A white card with a hairline border, the web app's `.card`.
    public func card(padding: CGFloat = 16) -> some View {
        self.padding(padding)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(Theme.surface, in: RoundedRectangle(cornerRadius: Theme.cornerRadius, style: .continuous))
            .overlay(RoundedRectangle(cornerRadius: Theme.cornerRadius, style: .continuous).stroke(Theme.border, lineWidth: 1))
    }
}

/// Small uppercase heading above a group, such as "JOB DESCRIPTION".
public struct SectionLabel: View {
    let text: String
    public init(_ text: String) { self.text = text }
    public var body: some View {
        Text(text.uppercased())
            .scaledFont(size: 13, weight: .semibold)
            .tracking(0.5)
            .foregroundStyle(Theme.muted)
            .accessibilityAddTraits(.isHeader)
    }
}

/// A step's heading and the line under it.
public struct StepTitle: View {
    let title: String
    let subtitle: String?
    public init(_ title: String, subtitle: String? = nil) {
        self.title = title
        self.subtitle = subtitle
    }
    public var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            Text(title)
                .scaledFont(size: 26, weight: .bold)
                .tracking(-0.4)
                .foregroundStyle(Theme.text)
                .accessibilityAddTraits(.isHeader)
            if let subtitle {
                Text(subtitle).scaledFont(size: 15).foregroundStyle(Theme.muted)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }
}

// MARK: Chips

public struct Chip: View {
    public enum Kind: Sendable {
        /// Required by the job.
        case required
        /// Part of the role.
        case role
        /// Nice to have.
        case optional
        /// You have it.
        case have
        /// Transferable from a related skill.
        case related
    }

    let text: String
    let kind: Kind
    let onRemove: (() -> Void)?
    let removeLabel: String
    /// With `onRemove`, the chip shows an × that calls it (for example to ignore a skill).
    public init(_ text: String, kind: Kind, removeLabel: String? = nil, onRemove: (() -> Void)? = nil) {
        self.text = text
        self.kind = kind
        self.onRemove = onRemove
        self.removeLabel = removeLabel ?? "Remove \(text)"
    }

    public var body: some View {
        let (fg, bg, stroke): (Color, Color, Color?) = switch kind {
        case .required: (Theme.accentText, Theme.accentSoft, nil)
        case .role: (Theme.text, Theme.surface2, nil)
        case .optional: (Theme.text, .clear, Theme.border)
        case .have: (Theme.good, Theme.goodSoft, nil)
        case .related: (Theme.warn, Theme.warnSoft, nil)
        }
        HStack(spacing: 4) {
            Text(text)
            if let onRemove {
                Button(action: onRemove) {
                    Image(systemName: "xmark")
                        .scaledFont(size: 10, weight: .bold)
                        .frame(width: 18, height: 18)
                        // Bigger to tap than it looks.
                        .padding(8)
                        .contentShape(Rectangle())
                        .padding(-8)
                }
                .buttonStyle(.plain)
                .accessibilityLabel(removeLabel)
            }
        }
            .scaledFont(size: 14)
            .foregroundStyle(fg)
            .padding(.leading, 10)
            .padding(.trailing, onRemove == nil ? 10 : 6)
            .padding(.vertical, 6)
            .background(bg, in: Capsule())
            .overlay { if let stroke { Capsule().stroke(stroke, lineWidth: 1) } }
    }
}

/// Lays chips out in rows that wrap.
public struct ChipFlow: Layout {
    var spacing: CGFloat = 6
    public init(spacing: CGFloat = 6) { self.spacing = spacing }

    public func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
        let rows = arrange(width: proposal.width ?? .infinity, subviews: subviews)
        let height = rows.map(\.height).reduce(0, +) + spacing * CGFloat(max(rows.count - 1, 0))
        return CGSize(width: proposal.width ?? rows.map(\.width).max() ?? 0, height: height)
    }

    public func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
        var y = bounds.minY
        for row in arrange(width: bounds.width, subviews: subviews) {
            var x = bounds.minX
            for index in row.indices {
                let size = subviews[index].sizeThatFits(.unspecified)
                subviews[index].place(at: CGPoint(x: x, y: y), proposal: ProposedViewSize(size))
                x += size.width + spacing
            }
            y += row.height + spacing
        }
    }

    private struct Row { var indices: [Int] = []; var width: CGFloat = 0; var height: CGFloat = 0 }

    private func arrange(width: CGFloat, subviews: Subviews) -> [Row] {
        var rows: [Row] = [Row()]
        for (i, view) in subviews.enumerated() {
            let size = view.sizeThatFits(.unspecified)
            let needed = rows[rows.count - 1].indices.isEmpty ? size.width : rows[rows.count - 1].width + spacing + size.width
            if needed > width, !rows[rows.count - 1].indices.isEmpty {
                rows.append(Row())
            }
            var row = rows[rows.count - 1]
            row.width = row.indices.isEmpty ? size.width : row.width + spacing + size.width
            row.height = max(row.height, size.height)
            row.indices.append(i)
            rows[rows.count - 1] = row
        }
        return rows.filter { !$0.indices.isEmpty }
    }
}

// MARK: Steps

/// The fit score in a step's navigation bar. Tapping it explains the score.
public struct ScoreBadge: View {
    let score: Int
    let action: () -> Void
    public init(score: Int, action: @escaping () -> Void = {}) {
        self.score = score
        self.action = action
    }
    public var body: some View {
        let tone = Theme.tone(for: score)
        Button(action: action) {
            VStack(spacing: 2) {
                Text("\(score)").scaledFont(size: 17, weight: .bold).contentTransition(.numericText())
                Text("FIT").scaledFont(size: 10, weight: .semibold)
            }
            .foregroundStyle(tone.fg)
            .lineLimit(1)
            .fixedSize()
            .frame(minWidth: 52, minHeight: 40)
            .background(tone.bg, in: RoundedRectangle(cornerRadius: 12, style: .continuous))
        }
        .buttonStyle(.plain)
        .accessibilityLabel("Job alignment \(score)")
        .accessibilityHint("Explains how the score is worked out")
        // It sits in the fixed-height bar: a long press shows it large.
        .accessibilityShowsLargeContentViewer {
            Text("Job alignment \(score)")
        }
        .animation(.snappy, value: score)
        .sensoryFeedback(trigger: score) { old, new in new > old ? .increase : nil }
    }
}

/// Five bars with labels: done steps light blue, the current one solid.
public struct StepProgress: View {
    let current: Step
    let furthest: Step
    public init(current: Step, furthest: Step) {
        self.current = current
        self.furthest = furthest
    }
    public var body: some View {
        HStack(spacing: 6) {
            ForEach(Step.allCases, id: \.self) { step in
                let isCurrent = step == current
                let reached = step.number <= furthest.number
                VStack(alignment: .leading, spacing: 5) {
                    Capsule()
                        .fill(isCurrent ? Theme.accent : reached ? Theme.accent.opacity(0.45) : Theme.border)
                        .frame(height: 4)
                    Text(step.label)
                        .scaledFont(size: 11, weight: isCurrent ? .semibold : .regular)
                        .foregroundStyle(reached ? Theme.accent : Theme.muted)
                        .lineLimit(1)
                        .minimumScaleFactor(0.8)
                }
                .frame(maxWidth: .infinity)
            }
        }
        .padding(.horizontal, Theme.pagePadding)
        .padding(.top, 4)
        .padding(.bottom, 10)
        .background(Theme.surface)
        .overlay(alignment: .bottom) { Theme.border.frame(height: 1) }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("Step \(current.number) of 5, \(current.label)")
        .accessibilityShowsLargeContentViewer {
            Text("Step \(current.number) of 5: \(current.label)")
        }
    }
}

extension View {
    /// The navigation bar and progress for a step: title and "Step n of 5",
    /// the fit score on the right, progress bars underneath.
    public func stepChrome(title: String, step: Step, furthest: Step, score: Int?, onScore: @escaping () -> Void = {}) -> some View {
        self
            .navigationBarTitleDisplayModeInline()
            .toolbar {
                ToolbarItem(placement: .principal) {
                    VStack(spacing: 1) {
                        Text(title).scaledFont(size: 16, weight: .semibold).lineLimit(1)
                        Text("Step \(step.number) of 5 · saved automatically").scaledFont(size: 12).foregroundStyle(Theme.muted)
                    }
                    .accessibilityElement(children: .combine)
                    // The bar has a fixed height, so larger titles would be
                    // cut off; a long press shows it full size instead.
                    .dynamicTypeSize(...DynamicTypeSize.xxLarge)
                    .accessibilityShowsLargeContentViewer {
                        Text("\(title), step \(step.number) of 5")
                    }
                }
                if let score {
                    if #available(iOS 26, macOS 26, *) {
                        // The badge has its own colour; the bar's glass would tint it.
                        ToolbarItem(placement: .primaryAction) { ScoreBadge(score: score, action: onScore) }
                            .sharedBackgroundVisibility(.hidden)
                    } else {
                        ToolbarItem(placement: .primaryAction) { ScoreBadge(score: score, action: onScore) }
                    }
                }
            }
            .safeAreaInset(edge: .top, spacing: 0) {
                StepProgress(current: step, furthest: furthest).dynamicTypeSize(...DynamicTypeSize.xxxLarge)
            }
            .background(Theme.bg)
    }

    @ViewBuilder func navigationBarTitleDisplayModeInline() -> some View {
        #if os(iOS)
        self.navigationBarTitleDisplayMode(.inline)
        #else
        self
        #endif
    }
}

/// A segmented choice whose labels grow with the reader's text size (the
/// system segmented control's don't). Each option is a button, so VoiceOver
/// and UI tests find it by its label.
public struct SegmentedChoice<Value: Hashable>: View {
    let title: String
    @Binding var selection: Value
    let options: [(Value, String)]

    public init(_ title: String, selection: Binding<Value>, options: [(Value, String)]) {
        self.title = title
        self._selection = selection
        self.options = options
    }

    public var body: some View {
        HStack(spacing: 4) {
            ForEach(options.indices, id: \.self) { i in
                let (value, label) = options[i]
                let on = value == selection
                Button { selection = value } label: {
                    Text(label)
                        .scaledFont(size: 14, weight: on ? .semibold : .regular)
                        .lineLimit(1)
                        .minimumScaleFactor(0.7)
                        .foregroundStyle(Theme.text)
                        .padding(.horizontal, 6)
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
        .accessibilityLabel(title)
        .sensoryFeedback(.selection, trigger: selection)
    }
}

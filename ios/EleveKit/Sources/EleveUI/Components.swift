import SwiftUI
import EleveCore

// MARK: Buttons

/// Ink green, the steady action: Tint's `.btn-primary`.
public struct PrimaryButtonStyle: ButtonStyle {
    @Environment(\.isEnabled) private var isEnabled
    public init() {}
    public func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .scaledFont(size: 17, weight: .semibold)
            .frame(maxWidth: .infinity, minHeight: 52)
            .foregroundStyle(Theme.onAccent)
            .background(Theme.accent.opacity(isEnabled ? (configuration.isPressed ? 0.85 : 1) : 0.4), in: RoundedRectangle(cornerRadius: Theme.controlRadius, style: .continuous))
            .contentShape(Rectangle())
    }
}

/// Tangerine: the one action that starts something, such as Generate. Text on it is ink.
public struct GoButtonStyle: ButtonStyle {
    @Environment(\.isEnabled) private var isEnabled
    public init() {}
    public func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .scaledFont(size: 17, weight: .semibold)
            .frame(maxWidth: .infinity, minHeight: 52)
            .foregroundStyle(Theme.onTangerine)
            .background(Theme.tangerine.opacity(isEnabled ? (configuration.isPressed ? 0.85 : 1) : 0.45), in: RoundedRectangle(cornerRadius: Theme.controlRadius, style: .continuous))
            .contentShape(Rectangle())
    }
}

/// A quiet button: Tint's `.btn`, a faint ink veil that works on any stage colour.
public struct SoftButtonStyle: ButtonStyle {
    @Environment(\.isEnabled) private var isEnabled
    var compact: Bool
    public init(compact: Bool = false) { self.compact = compact }
    public func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .scaledFont(size: compact ? 14 : 16, weight: .semibold)
            .padding(.horizontal, compact ? 12 : 16)
            .frame(maxWidth: compact ? nil : .infinity, minHeight: compact ? 36 : 46)
            .foregroundStyle(Theme.text.opacity(isEnabled ? 1 : 0.45))
            .background(Theme.text.opacity(configuration.isPressed ? 0.14 : 0.08), in: RoundedRectangle(cornerRadius: compact ? 10 : Theme.controlRadius, style: .continuous))
            .contentShape(Rectangle())
    }
}

extension ButtonStyle where Self == PrimaryButtonStyle {
    public static var elevePrimary: PrimaryButtonStyle { PrimaryButtonStyle() }
}

extension ButtonStyle where Self == GoButtonStyle {
    public static var eleveGo: GoButtonStyle { GoButtonStyle() }
}

extension ButtonStyle where Self == SoftButtonStyle {
    public static var eleveSoft: SoftButtonStyle { SoftButtonStyle() }
    public static var eleveSoftSmall: SoftButtonStyle { SoftButtonStyle(compact: true) }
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
                .background(Theme.bg)
                .overlay(alignment: .top) { Theme.rule.frame(height: 1) }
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

    /// A sand tile, Tint's `.card`: filled, no border, no shadow.
    public func card(padding: CGFloat = 16) -> some View {
        tile(Theme.sand, padding: padding)
    }

    /// A tile filled with a stage colour, Tint's `.tile`. No border or shadow.
    public func tile(_ color: Color, padding: CGFloat = 20) -> some View {
        self.padding(padding)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(color, in: RoundedRectangle(cornerRadius: Theme.cornerRadius, style: .continuous))
    }

    /// A field or row inside a tile: Tint's `.input`, a light wash over the tile's colour.
    public func washed(padding: CGFloat = 12, radius: CGFloat = 14) -> some View {
        self.padding(padding)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(Theme.wash, in: RoundedRectangle(cornerRadius: radius, style: .continuous))
    }
}

/// A quiet label above a group: Tint's `.label-quiet`, 12 pt semibold, muted.
public struct SectionLabel: View {
    let text: String
    public init(_ text: String) { self.text = text }
    public var body: some View {
        Text(text)
            .scaledFont(size: 13, weight: .semibold)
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
                .displayFont(size: 30)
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
        case .required: (Theme.text, Theme.stMatch, nil)
        case .role: (Theme.text, Theme.surface2, nil)
        case .optional: (Theme.text, .clear, Theme.rule)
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
            .padding(.vertical, 5)
            .background(bg, in: RoundedRectangle(cornerRadius: 8, style: .continuous))
            .overlay { if let stroke { RoundedRectangle(cornerRadius: 8, style: .continuous).stroke(stroke, lineWidth: 1) } }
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

// MARK: Navigation

extension View {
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
                        .foregroundStyle(on ? Theme.bg : Theme.muted)
                        .padding(.horizontal, 6)
                        .frame(maxWidth: .infinity, minHeight: 36)
                        .background(on ? Theme.text : .clear, in: Capsule())
                        .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .accessibilityAddTraits(on ? .isSelected : [])
            }
        }
        .padding(3)
        .background(Theme.text.opacity(0.07), in: Capsule())
        .accessibilityElement(children: .contain)
        .accessibilityLabel(title)
        .sensoryFeedback(.selection, trigger: selection)
    }
}

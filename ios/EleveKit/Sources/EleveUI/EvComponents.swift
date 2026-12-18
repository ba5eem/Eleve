import SwiftUI

/*
 * The design system's shared pieces (src/ui/components.css, TabBar.tsx,
 * ThemePicker.tsx) in SwiftUI: icons, tags, buttons, the toast, the
 * floating tab bar and the theme cards.
 */

// MARK: Icons

/// The tab bar's icons, drawn from the same paths as the web's (24-point grid, 1.8 stroke).
public enum EvIconName: String, Sendable {
    case opportunity, resume, letter, library, theme
}

public struct EvIcon: View {
    let name: EvIconName
    var size: CGFloat = 22

    public init(_ name: EvIconName, size: CGFloat = 22) {
        self.name = name
        self.size = size
    }

    public var body: some View {
        Canvas { ctx, canvas in
            let s = canvas.width / 24
            let stroke = StrokeStyle(lineWidth: 1.8 * s, lineCap: .round, lineJoin: .round)
            let ink = GraphicsContext.Shading.foreground
            func rect(_ x: CGFloat, _ y: CGFloat, _ w: CGFloat, _ h: CGFloat, r: CGFloat = 0) -> Path {
                Path(roundedRect: CGRect(x: x * s, y: y * s, width: w * s, height: h * s), cornerRadius: r * s)
            }
            func lines(_ points: [[CGFloat]]) -> Path {
                var p = Path()
                for line in points {
                    p.move(to: CGPoint(x: line[0] * s, y: line[1] * s))
                    var i = 2
                    while i + 1 < line.count {
                        p.addLine(to: CGPoint(x: line[i] * s, y: line[i + 1] * s))
                        i += 2
                    }
                }
                return p
            }
            switch name {
            case .opportunity:
                ctx.stroke(rect(3, 7, 18, 13, r: 2), with: ink, style: stroke)
                var handle = Path()
                handle.move(to: CGPoint(x: 9 * s, y: 7 * s))
                handle.addLine(to: CGPoint(x: 9 * s, y: 5 * s))
                handle.addArc(center: CGPoint(x: 11 * s, y: 5 * s), radius: 2 * s, startAngle: .degrees(180), endAngle: .degrees(270), clockwise: false)
                handle.addLine(to: CGPoint(x: 13 * s, y: 3 * s))
                handle.addArc(center: CGPoint(x: 13 * s, y: 5 * s), radius: 2 * s, startAngle: .degrees(270), endAngle: .degrees(0), clockwise: false)
                handle.addLine(to: CGPoint(x: 15 * s, y: 7 * s))
                ctx.stroke(handle, with: ink, style: stroke)
                ctx.stroke(lines([[3, 13, 21, 13]]), with: ink, style: stroke)
            case .resume:
                ctx.stroke(lines([[6, 3, 15, 3, 19, 7, 19, 21, 6, 21, 6, 3]]), with: ink, style: stroke)
                ctx.stroke(lines([[9, 12, 16, 12], [9, 16, 16, 16], [9, 8, 12, 8]]), with: ink, style: stroke)
            case .letter:
                ctx.stroke(rect(3, 5, 18, 14, r: 2), with: ink, style: stroke)
                ctx.stroke(lines([[4, 7, 12, 13, 20, 7]]), with: ink, style: stroke)
            case .library:
                ctx.stroke(rect(5, 4, 4, 16), with: ink, style: stroke)
                ctx.stroke(rect(10, 4, 4, 16), with: ink, style: stroke)
                ctx.stroke(lines([[15.5, 5.2, 19.3, 4.2, 22.5, 18.8, 18.7, 19.8, 15.5, 5.2]]), with: ink, style: stroke)
            case .theme:
                let r = 8.5 * s
                let c = CGPoint(x: 12 * s, y: 12 * s)
                ctx.stroke(Path(ellipseIn: CGRect(x: c.x - r, y: c.y - r, width: 2 * r, height: 2 * r)), with: ink, style: stroke)
                var half = Path()
                half.move(to: CGPoint(x: c.x, y: c.y - r))
                half.addArc(center: c, radius: r, startAngle: .degrees(-90), endAngle: .degrees(90), clockwise: false)
                half.closeSubpath()
                ctx.fill(half, with: ink)
            }
        }
        .frame(width: size, height: size)
        .accessibilityHidden(true)
    }
}

// MARK: Tags

public enum EvTagKind: Sendable {
    /// Plain, on paper-3.
    case plain
    /// In your library: the accent.
    case inLibrary
    /// Not in your library: an outline.
    case out
    case good
    case warn
    case bad
}

/// A small label (`.tag` on the web).
public struct EvTag: View {
    let text: String
    let kind: EvTagKind
    @Environment(\.ev) private var ev

    public init(_ text: String, _ kind: EvTagKind = .plain) {
        self.text = text
        self.kind = kind
    }

    public var body: some View {
        let (fg, bg): (Color, Color) = switch kind {
        case .plain: (ev.ink2, ev.paper3)
        case .inLibrary: (ev.accentSoftInk, ev.accentSoft)
        case .out: (ev.muted, .clear)
        case .good: (ev.good, ev.good.opacity(0.18))
        case .warn: (ev.warn, ev.warn.opacity(0.18))
        case .bad: (ev.paper, ev.warn)
        }
        Text(text)
            .evFont(EvText.xs, weight: .semibold)
            .lineLimit(1)
            .foregroundStyle(fg)
            .padding(.horizontal, EvSpace.xs)
            .padding(.vertical, 1)
            .background(bg, in: Capsule())
            .overlay { if kind == .out { Capsule().strokeBorder(ev.rule, lineWidth: 1) } }
    }
}

// MARK: Buttons

/// `.btn`, `.btn--primary` and `.btn--quiet`.
public struct EvButtonStyle: ButtonStyle {
    /// `danger` is a quiet button in the warning colour (Erase everything).
    public enum Kind: Sendable { case standard, primary, quiet, danger }
    let kind: Kind
    let large: Bool
    @Environment(\.ev) private var ev
    @Environment(\.isEnabled) private var enabled

    public init(_ kind: Kind = .standard, large: Bool = false) {
        self.kind = kind
        self.large = large
    }

    public func makeBody(configuration: Configuration) -> some View {
        let pressed = configuration.isPressed
        let (fg, bg, border): (Color, Color, Color) = switch kind {
        case .standard: (ev.ink, pressed ? ev.paper3 : ev.paper2, ev.rule)
        case .primary: (ev.paper, pressed ? ev.ink2 : ev.ink, pressed ? ev.ink2 : ev.ink)
        case .quiet: (ev.ink, pressed ? ev.paper3 : .clear, .clear)
        case .danger: (ev.warn, pressed ? ev.paper3 : .clear, .clear)
        }
        configuration.label
            .evFont(large ? EvText.md : EvText.sm, weight: .semibold)
            .lineLimit(1)
            .foregroundStyle(fg)
            .padding(.horizontal, large ? EvSpace.lg : EvSpace.md)
            .frame(minHeight: large ? 48 : 44)
            .background(bg, in: RoundedRectangle(cornerRadius: EvRadius.control, style: .continuous))
            .overlay { RoundedRectangle(cornerRadius: EvRadius.control, style: .continuous).strokeBorder(border, lineWidth: 1) }
            .offset(y: pressed ? 1 : 0)
            .opacity(enabled ? 1 : 0.45)
            .contentShape(Rectangle())
    }
}

public extension ButtonStyle where Self == EvButtonStyle {
    static var ev: EvButtonStyle { EvButtonStyle() }
    static var evPrimary: EvButtonStyle { EvButtonStyle(.primary) }
    static var evQuiet: EvButtonStyle { EvButtonStyle(.quiet) }
}

// MARK: Toast

/// A message at the bottom of the screen, with Undo when there's something to undo.
public struct EvToast: View {
    let text: String
    let undo: (() -> Void)?
    @Environment(\.ev) private var ev

    public init(_ text: String, undo: (() -> Void)? = nil) {
        self.text = text
        self.undo = undo
    }

    public var body: some View {
        HStack(spacing: EvSpace.md) {
            Text(text).evFont(EvText.sm).foregroundStyle(ev.paper).fixedSize(horizontal: false, vertical: true)
            if let undo {
                Button("Undo", action: undo)
                    .evFont(EvText.sm, weight: .semibold)
                    .foregroundStyle(ev.paper)
                    .padding(.horizontal, EvSpace.sm)
                    .frame(minHeight: 36)
                    .overlay { RoundedRectangle(cornerRadius: EvRadius.control).strokeBorder(ev.paper.opacity(0.3), lineWidth: 1) }
            }
        }
        .padding(.leading, EvSpace.md)
        .padding(.trailing, undo == nil ? EvSpace.md : EvSpace.xs)
        .padding(.vertical, EvSpace.xs)
        .background(ev.ink, in: RoundedRectangle(cornerRadius: EvRadius.control, style: .continuous))
        .accessibilityElement(children: .combine)
        .accessibilityAddTraits(.updatesFrequently)
    }
}

// MARK: Tab bar

public struct EvTab: Identifiable, Sendable {
    public let id: String
    public let short: String
    public let icon: EvIconName

    public init(id: String, short: String, icon: EvIconName) {
        self.id = id
        self.short = short
        self.icon = icon
    }
}

/// The floating tab bar: icons, and the open tab gets a soft highlight and its name.
public struct EvTabBar: View {
    let tabs: [EvTab]
    @Binding var current: String
    @Environment(\.ev) private var ev

    public init(tabs: [EvTab], current: Binding<String>) {
        self.tabs = tabs
        _current = current
    }

    public var body: some View {
        HStack(spacing: 0) {
            ForEach(tabs) { tab in
                let on = tab.id == current
                Button {
                    current = tab.id
                } label: {
                    VStack(spacing: EvSpace.xxxs) {
                        EvIcon(tab.icon)
                            .frame(width: 46, height: 30)
                            .background(on ? ev.accentSoft : .clear, in: Capsule())
                            .foregroundStyle(on ? ev.accentSoftInk : ev.muted)
                        if on {
                            Text(tab.short).evFont(EvText.xs, weight: .bold).foregroundStyle(ev.ink).lineLimit(1)
                        }
                    }
                    .frame(maxWidth: .infinity, minHeight: 54)
                    .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .accessibilityLabel(tab.short)
                .accessibilityAddTraits(on ? [.isSelected, .isButton] : [.isButton])
            }
        }
        .padding(EvSpace.xxs)
        .frame(minHeight: 62)
        .background(ev.paper2, in: RoundedRectangle(cornerRadius: EvRadius.tabBar, style: .continuous))
        .overlay { RoundedRectangle(cornerRadius: EvRadius.tabBar, style: .continuous).strokeBorder(ev.rule, lineWidth: 1) }
        .shadow(color: .black.opacity(ev.light ? 0.14 : 0.28), radius: 20, y: 20)
        .padding(.horizontal, EvSpace.md)
        .animation(.easeOut(duration: 0.22), value: current)
    }
}

// MARK: Theme cards

/// One theme's card, drawn in its own colours (`.swatch-card`).
public struct EvThemeCard: View {
    let theme: EvThemeID
    let on: Bool
    let sample: String
    let choose: () -> Void

    public init(theme: EvThemeID, on: Bool, sample: String, choose: @escaping () -> Void) {
        self.theme = theme
        self.on = on
        self.sample = sample
        self.choose = choose
    }

    public var body: some View {
        let p = theme.palette
        Button(action: choose) {
            VStack(alignment: .leading, spacing: EvSpace.sm) {
                HStack(spacing: 0) {
                    ForEach(Array(p.swatches.enumerated()), id: \.offset) { _, c in c }
                }
                .frame(height: 16)
                .clipShape(RoundedRectangle(cornerRadius: EvRadius.item, style: .continuous))
                VStack(alignment: .leading, spacing: EvSpace.xs) {
                    Text(sample).evFont(EvText.sm, weight: .semibold).foregroundStyle(p.ink)
                    HStack(spacing: EvSpace.xxs) {
                        EvTag("In your library", .inLibrary)
                        EvTag("Flagged", .warn)
                        EvTag("Not in library", .out)
                    }
                }
                .padding(EvSpace.sm)
                .frame(maxWidth: .infinity, alignment: .leading)
                .background(p.paper2, in: RoundedRectangle(cornerRadius: EvRadius.control, style: .continuous))
                HStack {
                    Text(theme.name).evFont(EvText.lg, weight: .bold).foregroundStyle(p.ink)
                    Spacer()
                    if on {
                        Image(systemName: "checkmark.circle.fill")
                            .font(.system(size: 20))
                            .symbolRenderingMode(.palette)
                            .foregroundStyle(p.accentInk, p.accent)
                            .accessibilityHidden(true)
                    }
                }
                Text(theme.note).evFont(EvText.sm).foregroundStyle(p.muted).multilineTextAlignment(.leading)
            }
            .padding(EvSpace.md)
            .background(p.paper, in: RoundedRectangle(cornerRadius: EvRadius.card, style: .continuous))
            .overlay {
                RoundedRectangle(cornerRadius: EvRadius.card, style: .continuous)
                    .strokeBorder(on ? p.accent : p.rule, lineWidth: on ? 2 : 1)
            }
        }
        .buttonStyle(.plain)
        .environment(\.ev, p)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("\(theme.name). \(theme.note)")
        .accessibilityAddTraits(on ? [.isSelected, .isButton] : [.isButton])
    }
}

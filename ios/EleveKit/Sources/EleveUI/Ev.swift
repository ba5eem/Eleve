import SwiftUI

/*
 * The new design system (src/ui on the web): seven themes, one spacing and
 * type scale, and white document paper. Colours come from Palettes.swift,
 * generated from src/ui/tokens.css, so the iPhone and the web use the same
 * values. Names follow the web's tokens: --color-paper-2 is `paper2`.
 */

/// One theme's colours.
public struct EvPalette: Sendable {
    public let paper, paper2, paper3: Color
    public let ink, ink2, muted: Color
    public let rule, rule2: Color
    public let accent, accentInk, accentSoft, accentSoftInk: Color
    public let focus, good, warn, warnSoft: Color
    /// Marks on the white document (the replace preview, a moved line).
    public let docMark, docMarkSoft: Color
    /// The nine swatches on the theme's card.
    public let swatches: [Color]
    /// Paper and Glacier are light; the rest are dark.
    public let light: Bool
    /// Terminal sets everything in monospace.
    public let monospace: Bool
}

/// The themes, in the order the Theme screen lists them.
public enum EvThemeID: String, CaseIterable, Identifiable, Sendable {
    case nightShift = "night-shift"
    case departures
    case blueprint
    case islandDusk = "island-dusk"
    case terminal
    case paper
    case glacier

    public var id: String { rawValue }

    public var name: String {
        switch self {
        case .nightShift: "Night Shift"
        case .departures: "Departures"
        case .blueprint: "Blueprint"
        case .islandDusk: "Island Dusk"
        case .terminal: "Terminal"
        case .paper: "Paper"
        case .glacier: "Glacier"
        }
    }

    /// The line under the name on the theme's card (src/ui/themes.ts).
    public var note: String {
        switch self {
        case .nightShift: "The original: deep navy, built for long sessions"
        case .departures: "An airport board at night: black and flap-board amber"
        case .blueprint: "Cobalt drafting paper with chalk-white lines"
        case .islandDusk: "Plum sky, coral and mango, the hour after sunset"
        case .terminal: "Green phosphor, monospace everything"
        case .paper: "Light. Warm newsprint and black ink"
        case .glacier: "Light. White ice, slate ink, deep-water blue"
        }
    }

    public var palette: EvPalette {
        switch self {
        case .nightShift: .nightShift
        case .departures: .departures
        case .blueprint: .blueprint
        case .islandDusk: .islandDusk
        case .terminal: .terminal
        case .paper: .paper
        case .glacier: .glacier
        }
    }

    /// The web's default.
    public static let standard: EvThemeID = .nightShift
    /// Where the choice is kept on this device.
    public static let storageKey = "eleve.next.theme"
}

/// The spacing scale (--space-*), in points.
public enum EvSpace {
    public static let xxxs: CGFloat = 2
    public static let xxs: CGFloat = 4
    public static let xs: CGFloat = 8
    public static let sm: CGFloat = 12
    public static let md: CGFloat = 16
    public static let lg: CGFloat = 24
    public static let xl: CGFloat = 40
    public static let xxl: CGFloat = 64
    /// Side margin on phones (--gutter under 40rem).
    public static let gutter: CGFloat = 16
    /// Widest reading column on iPad (--doc-width, plus a gutter each side).
    public static let wideColumn: CGFloat = 820
}

/// Corner radii (--radius-*).
public enum EvRadius {
    public static let card: CGFloat = 12
    public static let control: CGFloat = 10
    public static let item: CGFloat = 6
    public static let tabBar: CGFloat = 28
}

/// Type sizes (--text-*), in points at the default text size.
public enum EvText {
    public static let xs: CGFloat = 12
    public static let sm: CGFloat = 14
    public static let md: CGFloat = 16
    public static let lg: CGFloat = 18
    public static let xl: CGFloat = 21.6
    public static let xxl: CGFloat = 25.9
    public static let xxxl: CGFloat = 32.8
}

private struct EvPaletteKey: EnvironmentKey {
    static let defaultValue: EvPalette = EvThemeID.standard.palette
}

public extension EnvironmentValues {
    /// The current theme's colours.
    var ev: EvPalette {
        get { self[EvPaletteKey.self] }
        set { self[EvPaletteKey.self] = newValue }
    }
}

/// Text in the design's type: Instrument Sans (the system monospace in
/// Terminal), scaled with the reader's text size. Headings use `display`,
/// which tracks in like the web's headings.
public struct EvFont: ViewModifier {
    let size: CGFloat
    let weight: Font.Weight
    let display: Bool
    @Environment(\.ev) private var ev
    @Environment(\.dynamicTypeSize) private var typeSize

    public func body(content: Content) -> some View {
        let scaled = ScaledFont.scaled(size, typeSize)
        let font: Font = ev.monospace
            ? .system(size: scaled, weight: weight, design: .monospaced)
            : (TintFont.font(TintFont.text, size: scaled, weight: weight) ?? .system(size: scaled, weight: weight))
        content
            .font(font)
            .tracking(display && !ev.monospace ? -scaled * 0.025 : 0)
    }
}

public extension View {
    /// The design's text at `size` (use the `EvText` sizes).
    func evFont(_ size: CGFloat = EvText.md, weight: Font.Weight = .regular) -> some View {
        modifier(EvFont(size: size, weight: weight, display: false))
    }

    /// A heading at `size`.
    func evDisplay(_ size: CGFloat = EvText.xxl, weight: Font.Weight = .bold) -> some View {
        modifier(EvFont(size: size, weight: weight, display: true))
    }

    /// Apply a theme to this view and everything in it.
    func evTheme(_ id: EvThemeID) -> some View {
        environment(\.ev, id.palette)
            .preferredColorScheme(id.palette.light ? .light : .dark)
            .tint(id.palette.accent)
    }
}

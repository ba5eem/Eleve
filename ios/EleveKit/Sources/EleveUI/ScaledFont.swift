import SwiftUI

/// The design's point sizes, in Tint's fonts, scaled with the reader's text
/// size setting the way iOS scales body text. Titles grow less than body
/// text so large settings stay readable without pushing content off screen.
public struct ScaledFont: ViewModifier {
    let size: CGFloat
    let weight: Font.Weight
    let design: Font.Design
    let display: Bool
    @Environment(\.dynamicTypeSize) private var typeSize

    public func body(content: Content) -> some View {
        let scaled = Self.scaled(size, typeSize)
        content.font(Self.font(size: scaled, weight: weight, design: design, display: display))
    }

    static func font(size: CGFloat, weight: Font.Weight, design: Font.Design, display: Bool) -> Font {
        if design == .default, let font = TintFont.font(display ? TintFont.display : TintFont.text, size: size, weight: weight) { return font }
        return .system(size: size, weight: weight, design: design)
    }

    /// `size` at `typeSize`. Large (the default) leaves it unchanged.
    public static func scaled(_ size: CGFloat, _ typeSize: DynamicTypeSize) -> CGFloat {
        let factor: CGFloat = switch typeSize {
        case .xSmall: 14 / 17
        case .small: 15 / 17
        case .medium: 16 / 17
        case .large: 1
        case .xLarge: 19 / 17
        case .xxLarge: 21 / 17
        case .xxxLarge: 23 / 17
        case .accessibility1: 28 / 17
        case .accessibility2: 33 / 17
        case .accessibility3: 40 / 17
        case .accessibility4: 47 / 17
        case .accessibility5: 53 / 17
        @unknown default: 1
        }
        // Headings (24 pt and up) grow at most 60%.
        let capped = size >= 24 ? min(factor, 1.6) : factor
        return (size * capped).rounded()
    }
}

/// Display type: Bricolage Grotesque, bold, tracked in, as the web app's `.display`.
public struct DisplayFont: ViewModifier {
    let size: CGFloat
    let weight: Font.Weight
    @Environment(\.dynamicTypeSize) private var typeSize

    public func body(content: Content) -> some View {
        let scaled = ScaledFont.scaled(size, typeSize)
        content
            .font(ScaledFont.font(size: scaled, weight: weight, design: .default, display: true))
            .tracking(-scaled * (size >= 40 ? 0.03 : 0.02))
    }
}

public extension View {
    /// Instrument Sans at the design's `size`, scaled with Dynamic Type. A
    /// `design` other than default uses the system font (such as monospaced).
    func scaledFont(size: CGFloat, weight: Font.Weight = .regular, design: Font.Design = .default) -> some View {
        modifier(ScaledFont(size: size, weight: weight, design: design, display: false))
    }

    /// Bricolage Grotesque at `size`, scaled with Dynamic Type: headings and big numbers.
    func displayFont(size: CGFloat, weight: Font.Weight = .bold) -> some View {
        modifier(DisplayFont(size: size, weight: weight))
    }
}

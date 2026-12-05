import SwiftUI

/// The design's point sizes (from the M1 mockups), scaled with the reader's
/// text size setting the way iOS scales body text. Titles grow less than body
/// text so large settings stay readable without pushing content off screen.
public struct ScaledFont: ViewModifier {
    let size: CGFloat
    let weight: Font.Weight
    let design: Font.Design
    @Environment(\.dynamicTypeSize) private var typeSize

    public func body(content: Content) -> some View {
        content.font(.system(size: Self.scaled(size, typeSize), weight: weight, design: design))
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

public extension View {
    /// A system font at the design's `size`, scaled with Dynamic Type.
    func scaledFont(size: CGFloat, weight: Font.Weight = .regular, design: Font.Design = .default) -> some View {
        modifier(ScaledFont(size: size, weight: weight, design: design))
    }
}

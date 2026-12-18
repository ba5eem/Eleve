import SwiftUI

/// The design's point sizes scaled with the reader's text size setting the
/// way iOS scales body text. Titles grow less than body text so large
/// settings stay readable without pushing content off screen.
public enum ScaledFont {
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

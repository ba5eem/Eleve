import SwiftUI
import CoreText
#if canImport(UIKit)
import UIKit
#endif

/// The app's type: Instrument Sans, bundled (SIL Open Font License,
/// Resources/OFL-instrumentsans.txt) and registered for this process on first
/// use. It's a variable font, so a weight is a value on the font's weight
/// axis. Falls back to the system font if it can't be loaded.
public enum TintFont {
    static let text = "Instrument Sans"

    private static let registered: Bool = {
        if let url = Bundle.module.url(forResource: "InstrumentSans", withExtension: "ttf") {
            CTFontManagerRegisterFontsForURL(url as CFURL, .process, nil)
        }
        return true
    }()

    /// Register the fonts now (at launch), so the first screen doesn't wait.
    public static func register() { _ = registered }

    /// Variation axis tag: 'wght'.
    private static var wghtAxis: NSNumber { NSNumber(value: 0x7767_6874) }

    static func weightValue(_ weight: Font.Weight) -> CGFloat {
        switch weight {
        case .ultraLight: 200
        case .thin: 250
        case .light: 300
        case .medium: 500
        case .semibold: 600
        case .bold: 700
        case .heavy, .black: 800
        default: 400
        }
    }

    /// A font of `family` at `size` and `weight`, or nil if it isn't available.
    static func font(_ family: String, size: CGFloat, weight: Font.Weight) -> Font? {
        _ = registered
        let variations: [NSNumber: NSNumber] = [wghtAxis: NSNumber(value: Double(weightValue(weight)))]
        let attributes: [CFString: Any] = [kCTFontFamilyNameAttribute: family, kCTFontVariationAttribute: variations]
        let descriptor = CTFontDescriptorCreateWithAttributes(attributes as CFDictionary)
        let ct = CTFontCreateWithFontDescriptor(descriptor, size, nil)
        guard (CTFontCopyFamilyName(ct) as String) == family else { return nil }
        return Font(ct)
    }
}

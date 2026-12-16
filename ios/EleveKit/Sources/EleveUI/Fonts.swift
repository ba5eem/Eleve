import SwiftUI
import CoreText
#if canImport(UIKit)
import UIKit
#endif

/// Tint's type: Bricolage Grotesque for display, Instrument Sans for text,
/// bundled (SIL Open Font License, Resources/OFL-*.txt) and registered for
/// this process on first use. Both are variable fonts, so a weight is a
/// value on the font's weight axis. Falls back to the system font if a font
/// can't be loaded.
public enum TintFont {
    static let display = "Bricolage Grotesque"
    static let text = "Instrument Sans"

    private static let registered: Bool = {
        for name in ["BricolageGrotesque", "InstrumentSans"] {
            guard let url = Bundle.module.url(forResource: name, withExtension: "ttf") else { continue }
            CTFontManagerRegisterFontsForURL(url as CFURL, .process, nil)
        }
        return true
    }()

    /// Register the fonts now (at launch), so the first screen doesn't wait.
    public static func register() { _ = registered }

    /// Variation axis tags: 'wght' and 'opsz'.
    private static var wghtAxis: NSNumber { NSNumber(value: 0x7767_6874) }
    private static var opszAxis: NSNumber { NSNumber(value: 0x6F70_737A) }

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
        var variations: [NSNumber: NSNumber] = [wghtAxis: NSNumber(value: Double(weightValue(weight)))]
        if family == display { variations[opszAxis] = NSNumber(value: Double(min(max(size, 12), 96))) }
        let attributes: [CFString: Any] = [kCTFontFamilyNameAttribute: family, kCTFontVariationAttribute: variations]
        let descriptor = CTFontDescriptorCreateWithAttributes(attributes as CFDictionary)
        let ct = CTFontCreateWithFontDescriptor(descriptor, size, nil)
        guard (CTFontCopyFamilyName(ct) as String) == family else { return nil }
        return Font(ct)
    }
}

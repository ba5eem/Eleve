import SwiftUI

/// The web app's colours (src/app/globals.css), light and dark.
public enum Theme {
    public static let bg = Color(light: 0xF6F7F9, dark: 0x0F1115)
    public static let surface = Color(light: 0xFFFFFF, dark: 0x171A20)
    public static let surface2 = Color(light: 0xF1F3F6, dark: 0x1E222A)
    public static let border = Color(light: 0xE2E5EA, dark: 0x2B3039)
    public static let text = Color(light: 0x16181D, dark: 0xE8EAEE)
    public static let muted = Color(light: 0x5F6673, dark: 0x9AA2B1)
    public static let accent = Color(light: 0x2F5BEA, dark: 0x7C9BFF)
    /// Accent for text on `accentSoft` (meets 4.5:1 in both themes).
    public static let accentText = Color(light: 0x1F45C4, dark: 0xA9BCFF)
    public static let accentSoft = Color(light: 0xE8EEFF, dark: 0x1D2647)
    public static let good = Color(light: 0x1A7F4B, dark: 0x4CC488)
    public static let goodSoft = Color(light: 0xE3F5EA, dark: 0x15301F)
    public static let warn = Color(light: 0xA35C00, dark: 0xF0A945)
    public static let warnSoft = Color(light: 0xFDF1DF, dark: 0x33260F)
    public static let bad = Color(light: 0xC42B2B, dark: 0xFF7676)
    public static let badSoft = Color(light: 0xFDE8E8, dark: 0x3A1717)
    /// Text on the accent button.
    public static let onAccent = Color(light: 0xFFFFFF, dark: 0x0F1115)

    public static let cornerRadius: CGFloat = 16
    public static let pagePadding: CGFloat = 20
    /// Widest a column of content gets (iPad).
    public static let readableWidth: CGFloat = 640

    /// Score colours, as on the web: 75 and up good, 50 and up a warning, below that bad.
    public static func tone(for score: Int) -> (fg: Color, bg: Color) {
        score >= 75 ? (good, goodSoft) : score >= 50 ? (warn, warnSoft) : (bad, badSoft)
    }
}

extension Color {
    init(light: UInt32, dark: UInt32) {
        #if canImport(UIKit)
        self.init(uiColor: UIColor { $0.userInterfaceStyle == .dark ? UIColor(hex: dark) : UIColor(hex: light) })
        #else
        self.init(hex: light)
        #endif
    }

    init(hex: UInt32) {
        self.init(red: Double((hex >> 16) & 0xFF) / 255, green: Double((hex >> 8) & 0xFF) / 255, blue: Double(hex & 0xFF) / 255)
    }
}

#if canImport(UIKit)
extension UIColor {
    convenience init(hex: UInt32) {
        self.init(red: CGFloat((hex >> 16) & 0xFF) / 255, green: CGFloat((hex >> 8) & 0xFF) / 255, blue: CGFloat(hex & 0xFF) / 255, alpha: 1)
    }
}
#endif

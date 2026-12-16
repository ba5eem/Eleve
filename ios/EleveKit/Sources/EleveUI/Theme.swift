import SwiftUI

/// Tint, the web app's design (DESIGN.md, the `.tint` tokens in
/// src/app/globals.css), light and dark. Each stage of an application has its
/// own colour; a tile is filled with it and has no border or shadow.
public enum Theme {
    public static let bg = Color(light: 0xF6F4EF, dark: 0x15140F)
    public static let surface = Color(light: 0xFFFFFF, dark: 0x1F1E19)
    public static let surface2 = Color(light: 0xECE8DF, dark: 0x2A2822)
    public static let border = Color(light: 0xE0DBD0, dark: 0x36332B)
    public static let text = Color(light: 0x1C1B19, dark: 0xF2EFE7)
    public static let muted = Color(light: 0x56534D, dark: 0xB6B1A5)
    /// Ink green: the steady action colour.
    public static let accent = Color(light: 0x1F3A2E, dark: 0xA6D9BB)
    /// Accent for text on `accentSoft`.
    public static let accentText = Color(light: 0x1F3A2E, dark: 0xA6D9BB)
    public static let accentSoft = Color(light: 0xDDE8E1, dark: 0x23362B)
    public static let good = Color(light: 0x1F6B45, dark: 0x7FD3A2)
    public static let goodSoft = Color(light: 0xD8EEDF, dark: 0x1C3426)
    public static let warn = Color(light: 0x8A5300, dark: 0xF0B765)
    public static let warnSoft = Color(light: 0xF8E9CF, dark: 0x3A2C12)
    public static let bad = Color(light: 0x9B2C1F, dark: 0xFF9A8A)
    public static let badSoft = Color(light: 0xF6DDD8, dark: 0x3D1C17)
    /// Text on the accent button.
    public static let onAccent = Color(light: 0xF6F4EF, dark: 0x10160F)

    /// Quiet surfaces.
    public static let sand = Color(light: 0xEBE7DE, dark: 0x24221C)
    /// Tangerine marks the one action that starts something (Generate). Text on it is always ink.
    public static let tangerine = Color(light: 0xE8622C, dark: 0xF07A47)
    public static let tangerineInk = Color(light: 0xA83F14, dark: 0xFFA47B)
    public static let onTangerine = Color(light: 0x1C1B19, dark: 0x15140F)
    /// A light veil over a stage colour, for fields and rows inside a tile.
    public static let wash = Color(light: 0xFFFFFF, dark: 0xFFFFFF, lightAlpha: 0.6, darkAlpha: 0.07)
    public static let rule = Color(light: 0x1C1B19, dark: 0xF2EFE7, lightAlpha: 0.12, darkAlpha: 0.14)

    /// The five stage colours.
    public static let stPosting = Color(light: 0xF6E7A8, dark: 0x3D3718)
    public static let stMatch = Color(light: 0xDCD8EE, dark: 0x2D2A40)
    public static let stResume = Color(light: 0xFFFFFF, dark: 0x1F1E19)
    public static let stLetter = Color(light: 0xCFE5F2, dark: 0x1B3341)
    public static let stSend = Color(light: 0xFBD8C3, dark: 0x44261A)

    /// Tiles in the app.
    public static let cornerRadius: CGFloat = 20
    /// Buttons and fields.
    public static let controlRadius: CGFloat = 14
    public static let pagePadding: CGFloat = 16
    /// Widest a column of content gets (iPad).
    public static let readableWidth: CGFloat = 720

    /// Score colours, as on the web: 75 and up good, 50 and up a warning, below that bad.
    public static func tone(for score: Int) -> (fg: Color, bg: Color) {
        score >= 75 ? (good, goodSoft) : score >= 50 ? (warn, warnSoft) : (bad, badSoft)
    }
}

extension Color {
    init(light: UInt32, dark: UInt32, lightAlpha: CGFloat = 1, darkAlpha: CGFloat = 1) {
        #if canImport(UIKit)
        self.init(uiColor: UIColor { $0.userInterfaceStyle == .dark ? UIColor(hex: dark).withAlphaComponent(darkAlpha) : UIColor(hex: light).withAlphaComponent(lightAlpha) })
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

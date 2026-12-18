import SwiftUI

extension Color {
    /// A colour from a 0xRRGGBB value, as the themes in Palettes.swift are written.
    init(hex: UInt32) {
        self.init(red: Double((hex >> 16) & 0xFF) / 255, green: Double((hex >> 8) & 0xFF) / 255, blue: Double(hex & 0xFF) / 255)
    }
}

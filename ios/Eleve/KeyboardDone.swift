import SwiftUI
import UIKit

extension View {
    /// A button above the keyboard that puts it away. Apply once per screen
    /// (each navigation destination and each sheet), not on views inside one,
    /// or the button shows twice.
    func keyboardDoneButton() -> some View {
        toolbar {
            ToolbarItemGroup(placement: .keyboard) {
                Spacer()
                Button {
                    UIApplication.shared.sendAction(#selector(UIResponder.resignFirstResponder), to: nil, from: nil, for: nil)
                } label: {
                    Label("Hide keyboard", systemImage: "keyboard.chevron.compact.down")
                }
                .accessibilityIdentifier("HideKeyboard")
            }
        }
    }
}

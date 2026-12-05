import SwiftUI
import EleveUI

/// A text field that saves after typing pauses, and at once when it goes
/// away. It follows the stored value when that changes elsewhere (for
/// example after "Use this"), but never while you're typing.
struct DebouncedField: View {
    let value: String
    let placeholder: String
    var axis: Axis = .horizontal
    var lines: ClosedRange<Int> = 1...1
    let save: (String) -> Void
    @State private var text = ""
    @State private var sent: String?

    var body: some View {
        TextField(placeholder, text: $text, axis: axis)
            .lineLimit(lines)
            .onAppear {
                guard sent == nil else { return }
                text = value
                sent = value
            }
            .onChange(of: value) { _, new in
                if text == sent { text = new }
                sent = new
            }
            .task(id: text) {
                guard let sent, text != sent else { return }
                try? await Task.sleep(for: .milliseconds(600))
                guard !Task.isCancelled else { return }
                flush()
            }
            .onDisappear { flush() }
    }

    private func flush() {
        guard let sent, text != sent else { return }
        self.sent = text
        save(text)
    }
}

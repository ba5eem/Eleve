import SwiftUI
import EleveCore

/*
 * One opportunity: what Elevé read from the posting, and the resume's
 * starting point (OpportunityScreen in src/app/app/Jobs.tsx). On a phone the
 * web stacks the "What Elevé found" card under the posting; so does this.
 */

public struct OpportunityScreen: View {
    @Bindable var model: NextModel
    @State private var postingOpen = false
    @State private var details: EvFormSpec?
    @Environment(\.ev) private var ev
    @Environment(\.openURL) private var openURL

    public init(model: NextModel) { self.model = model }

    public var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            Button {
                model.showingOpportunity = false
            } label: {
                Text("← All opportunities").evFont(EvText.sm, weight: .semibold).foregroundStyle(ev.muted)
                    .frame(minHeight: 44)
            }
            .buttonStyle(.plain)
            .padding(.bottom, EvSpace.xs)
            if let view = model.opportunity {
                main(view)
                found(view.ready)
                    .padding(.top, EvSpace.xl)
            } else if model.openApp == nil {
                EvHeading("No opportunity open")
                Text("Paste a posting, or open a saved one.").evFont(EvText.md).foregroundStyle(ev.ink2).padding(.top, EvSpace.xxs)
            }
        }
        .padding(.horizontal, EvSpace.gutter)
        .padding(.top, EvSpace.xl)
        .sheet(isPresented: Binding(get: { details != nil }, set: { if !$0 { details = nil } })) {
            if let spec = details {
                EvFormSheet(spec: spec, onSubmit: { values in
                    let problem = await model.saveDetails(values)
                    if problem == nil { details = nil }
                    return problem
                }, onClose: { details = nil })
                .environment(\.ev, ev)
            }
        }
    }

    @ViewBuilder private func main(_ view: NextOpportunity) -> some View {
        if !view.company.isEmpty {
            Text(view.company).evFont(EvText.lg).foregroundStyle(ev.ink2).padding(.bottom, EvSpace.xs)
        }
        EvHeading(view.title)
        Button("Edit the details") { Task { details = await model.detailsForm() } }
            .buttonStyle(.evQuiet)
            .padding(.leading, -EvSpace.md)
        if let url = URL(string: view.url), !view.url.isEmpty {
            Button("The original posting") { openURL(url) }
                .evFont(EvText.md)
                .foregroundStyle(ev.accent)
                .underline()
                .frame(minHeight: 44)
                .padding(.top, EvSpace.xxs)
        }
        if !view.doing.isEmpty {
            section("What you'll do") {
                VStack(alignment: .leading, spacing: EvSpace.xs) {
                    ForEach(view.doing, id: \.id) { d in
                        HStack(alignment: .firstTextBaseline, spacing: EvSpace.sm) {
                            Circle().fill(ev.ink).frame(width: 5, height: 5).alignmentGuide(.firstTextBaseline) { $0.height + 2 }
                            HighlightedText(segments: d.text).evFont(EvText.md).foregroundStyle(ev.ink2)
                        }
                        .padding(.leading, EvSpace.xxs)
                    }
                }
            }
        }
        if !view.required.isEmpty {
            section("What they're looking for") { asks(view.required) }
        }
        if !view.preferred.isEmpty {
            section("Nice to have") { asks(view.preferred) }
        }
        if view.ready?.noRequirements == true {
            Text("Elevé didn't find a list of requirements in this posting. The resume is built from its keywords instead.")
                .evFont(EvText.md).foregroundStyle(ev.ink2).padding(.top, EvSpace.xl)
        }
        VStack(alignment: .leading, spacing: EvSpace.sm) {
            Button {
                postingOpen.toggle()
            } label: {
                HStack(spacing: EvSpace.xs) {
                    Image(systemName: "chevron.right").font(.system(size: 12, weight: .semibold)).rotationEffect(.degrees(postingOpen ? 90 : 0)).accessibilityHidden(true)
                    Text("The posting as pasted").evFont(EvText.md, weight: .semibold)
                }
                .foregroundStyle(ev.ink2)
                .frame(minHeight: 44)
            }
            .buttonStyle(.plain)
            .accessibilityValue(postingOpen ? "Shown" : "Hidden")
            if postingOpen {
                Text(view.posting).evFont(EvText.md).foregroundStyle(ev.ink2).textSelection(.enabled)
            }
        }
        .padding(.top, EvSpace.md)
        .frame(maxWidth: .infinity, alignment: .leading)
        .overlay(alignment: .top) { ev.rule.frame(height: 1) }
        .padding(.top, EvSpace.xl)
    }

    private func section<Content: View>(_ title: String, @ViewBuilder content: () -> Content) -> some View {
        VStack(alignment: .leading, spacing: EvSpace.sm) {
            EvHeading(title, size: EvText.lg)
            content()
        }
        .padding(.top, EvSpace.xl)
    }

    private func asks(_ list: [NextOpportunity.Ask]) -> some View {
        VStack(spacing: 0) {
            ForEach(list, id: \.id) { r in
                HStack(alignment: .firstTextBaseline, spacing: EvSpace.md) {
                    HighlightedText(segments: r.text).evFont(EvText.md).foregroundStyle(ev.ink2)
                        .frame(maxWidth: .infinity, alignment: .leading)
                    EvTag(r.coverage.label, r.coverage == .covered ? .inLibrary : .out)
                }
                .padding(.vertical, EvSpace.sm)
                .overlay(alignment: .bottom) { ev.rule.frame(height: 1) }
            }
        }
        .overlay(alignment: .top) { ev.ink.frame(height: 1) }
    }

    /// "What Elevé found" (`.read` on the web).
    @ViewBuilder private func found(_ ready: NextOpportunity.Ready?) -> some View {
        VStack(alignment: .leading, spacing: EvSpace.xs) {
            if model.libraryEmpty {
                EvHeading("Your library is empty", size: EvText.lg)
                Text("Elevé builds the resume only from what's in your library, so add your experience first. Nothing is invented.")
                    .evFont(EvText.sm).foregroundStyle(ev.ink2)
                Button("Add your experience") { model.screen = .library }
                    .buttonStyle(EvButtonStyle(.primary, large: true))
                    .frame(maxWidth: .infinity)
                    .padding(.top, EvSpace.md)
            } else if let ready {
                EvHeading("Your resume is ready", size: EvText.lg)
                HStack(alignment: .firstTextBaseline, spacing: EvSpace.xs) {
                    Text("\(ready.covered)").evDisplay(EvText.xxxl).foregroundStyle(ev.ink).monospacedDigit()
                    Text("of \(ready.asks) asks backed by your library").evFont(EvText.md, weight: .semibold).foregroundStyle(ev.muted)
                }
                .accessibilityElement(children: .combine)
                VStack(spacing: 0) {
                    figure("Backed by your experience", ready.covered)
                    figure("Partly backed", ready.partly)
                    figure("Not in your library", ready.gap)
                }
                .overlay(alignment: .top) { ev.ink.frame(height: 1) }
                .padding(.top, EvSpace.md)
                .padding(.bottom, EvSpace.md)
                Text("Elevé chose \(ready.lines) \(ready.lines == 1 ? "line" : "lines") from your library and put the closest matches first. Nothing was invented.")
                    .evFont(EvText.sm).foregroundStyle(ev.ink2)
                Button("View your resume") { model.screen = .resume }
                    .buttonStyle(EvButtonStyle(.primary, large: true))
                    .frame(maxWidth: .infinity)
                    .padding(.top, EvSpace.md)
            } else {
                EvHeading("Reading the posting", size: EvText.lg)
                Text(model.error ?? "Choosing lines from your library.").evFont(EvText.sm).foregroundStyle(ev.ink2)
            }
        }
        .padding(EvSpace.lg)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(ev.paper2, in: RoundedRectangle(cornerRadius: EvRadius.card, style: .continuous))
        .overlay { RoundedRectangle(cornerRadius: EvRadius.card, style: .continuous).strokeBorder(ev.rule, lineWidth: 1) }
        .accessibilityElement(children: .contain)
        .accessibilityLabel("What Elevé found")
    }

    private func figure(_ label: String, _ n: Int) -> some View {
        HStack {
            Text(label)
            Spacer()
            Text("\(n)").monospacedDigit()
        }
        .evFont(EvText.sm)
        .foregroundStyle(ev.ink2)
        .padding(.vertical, EvSpace.xs)
        .overlay(alignment: .bottom) { ev.rule.frame(height: 1) }
    }
}

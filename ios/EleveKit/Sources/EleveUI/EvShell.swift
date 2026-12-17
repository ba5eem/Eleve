import SwiftUI

/*
 * The new app's frame, as on the web at phone width (src/app/next/NextApp.tsx):
 * the top bar with the wordmark, a storage alert under it when there is one,
 * the open screen, and the floating tab bar. Screens arrive in I2; until then
 * the shell runs only with the `-next` launch argument.
 */

/// The five tabs, in the web's order.
public enum EvScreen: String, CaseIterable, Sendable {
    case jobs, resume, letter, library, theme

    public var tab: EvTab {
        switch self {
        case .jobs: EvTab(id: rawValue, short: "Jobs", icon: .opportunity)
        case .resume: EvTab(id: rawValue, short: "Resume", icon: .resume)
        case .letter: EvTab(id: rawValue, short: "Letter", icon: .letter)
        case .library: EvTab(id: rawValue, short: "Library", icon: .library)
        case .theme: EvTab(id: rawValue, short: "Theme", icon: .theme)
        }
    }

    /// The screen's full name (the web's tab label).
    public var title: String {
        switch self {
        case .jobs: "Opportunities"
        case .resume: "Resume"
        case .letter: "Cover letter"
        case .library: "Library"
        case .theme: "Theme"
        }
    }
}

/// A problem with saved data, shown under the top bar (`.alert` on the web).
public struct EvAlertBanner: View {
    let message: String
    let actions: [(String, () -> Void)]
    @Environment(\.ev) private var ev

    public init(_ message: String, actions: [(String, () -> Void)] = []) {
        self.message = message
        self.actions = actions
    }

    public var body: some View {
        VStack(alignment: .leading, spacing: EvSpace.sm) {
            Text(message).evFont(EvText.sm).foregroundStyle(ev.ink).fixedSize(horizontal: false, vertical: true)
            if !actions.isEmpty {
                HStack(spacing: EvSpace.xs) {
                    ForEach(Array(actions.enumerated()), id: \.offset) { i, action in
                        Button(action.0, action: action.1).buttonStyle(i == 0 ? .evPrimary : .ev)
                    }
                }
            }
        }
        .padding(.horizontal, EvSpace.gutter)
        .padding(.vertical, EvSpace.sm)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(ev.warnSoft)
        .overlay(alignment: .bottom) { ev.warn.frame(height: 1) }
        .accessibilityElement(children: .contain)
    }
}

/// The Theme screen: every theme's card, drawn in its own colours.
public struct EvThemeScreen: View {
    @Binding var theme: EvThemeID
    let sample: String
    /// Opens the owner's screen; without it, the link isn't shown.
    let onOwner: (() -> Void)?
    @Environment(\.ev) private var ev

    public init(theme: Binding<EvThemeID>, sample: String = "Senior Software Engineer", onOwner: (() -> Void)? = nil) {
        _theme = theme
        self.sample = sample
        self.onOwner = onOwner
    }

    public var body: some View {
        VStack(alignment: .leading, spacing: EvSpace.md) {
            Text("Theme").evDisplay(EvText.xxl).foregroundStyle(ev.ink).accessibilityAddTraits(.isHeader)
            Text("Pick how Elevé looks. Your resume and cover letter always print on white.")
                .evFont(EvText.md).foregroundStyle(ev.muted)
            ForEach(EvThemeID.allCases) { id in
                EvThemeCard(theme: id, on: id == theme, sample: sample) { theme = id }
            }
            if let onOwner {
                Button("Owner sign-in", action: onOwner)
                    .buttonStyle(.evQuiet)
                    .frame(maxWidth: .infinity)
                    .accessibilityHint("Sign in to use Review with Claude")
            }
        }
        .padding(.horizontal, EvSpace.gutter)
        .padding(.top, EvSpace.lg)
    }
}

/// The frame every new screen sits in. `content` draws the open screen.
public struct EvShell<Content: View>: View {
    @Binding var screen: EvScreen
    let alert: EvAlertBanner?
    let onWordmarkHold: (() -> Void)?
    /// Show an Owner link in the bar (once the owner is signed in, as on the web).
    let ownerLink: Bool
    let onSelect: ((EvScreen) -> Void)?
    let content: (EvScreen) -> Content
    @AppStorage(EvThemeID.storageKey) private var themeRaw = EvThemeID.standard.rawValue

    /// `onSelect` runs on every tap of a tab or the wordmark, also on the tab already open.
    public init(screen: Binding<EvScreen>, alert: EvAlertBanner? = nil, onWordmarkHold: (() -> Void)? = nil, ownerLink: Bool = false, onSelect: ((EvScreen) -> Void)? = nil, @ViewBuilder content: @escaping (EvScreen) -> Content) {
        _screen = screen
        self.alert = alert
        self.onWordmarkHold = onWordmarkHold
        self.ownerLink = ownerLink
        self.onSelect = onSelect
        self.content = content
    }

    private var theme: EvThemeID { EvThemeID(rawValue: themeRaw) ?? .standard }

    private func select(_ next: EvScreen) {
        screen = next
        onSelect?(next)
    }

    public var body: some View {
        let ev = theme.palette
        let tab = Binding(get: { screen.rawValue }, set: { select(EvScreen(rawValue: $0) ?? .jobs) })
        VStack(spacing: 0) {
            HStack {
                Text("Elevé")
                    .evDisplay(EvText.xl)
                    .foregroundStyle(ev.ink)
                    // One gesture for both, so the tap can't swallow the hold.
                    .gesture(
                        LongPressGesture(minimumDuration: 0.6).onEnded { _ in onWordmarkHold?() }
                            .exclusively(before: TapGesture().onEnded { select(.jobs) })
                    )
                    .accessibilityAddTraits(.isHeader)
                    .accessibilityAction(named: "Owner") { onWordmarkHold?() }
                Spacer()
                if ownerLink, let onWordmarkHold {
                    Button("Owner", action: onWordmarkHold)
                        .evFont(EvText.sm, weight: .semibold)
                        .foregroundStyle(ev.ink2)
                        .frame(minHeight: 44)
                }
            }
            .padding(.horizontal, EvSpace.gutter)
            .frame(minHeight: 60)
            .overlay(alignment: .bottom) { ev.rule.frame(height: 1) }
            if let alert { alert }
            ScrollView {
                Group {
                    if screen == .theme {
                        EvThemeScreen(theme: Binding(get: { theme }, set: { themeRaw = $0.rawValue }), onOwner: onWordmarkHold)
                    } else {
                        content(screen)
                    }
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                .padding(.bottom, 104)
            }
            .id(screen)
        }
        .background(ev.paper.ignoresSafeArea())
        .overlay(alignment: .bottom) {
            EvTabBar(tabs: EvScreen.allCases.map(\.tab), current: tab).padding(.bottom, EvSpace.sm)
        }
        .evTheme(theme)
    }
}

/// Stands in for a screen that hasn't been built yet.
public struct EvComingSoon: View {
    let screen: EvScreen
    @Environment(\.ev) private var ev

    public init(_ screen: EvScreen) { self.screen = screen }

    public var body: some View {
        VStack(alignment: .leading, spacing: EvSpace.sm) {
            Text(screen.title).evDisplay(EvText.xxl).foregroundStyle(ev.ink).accessibilityAddTraits(.isHeader)
            Text("This screen moves to the new design in the next step.").evFont(EvText.md).foregroundStyle(ev.muted)
            HStack(spacing: EvSpace.xxs) {
                EvTag("In your library", .inLibrary)
                EvTag("Flagged", .warn)
                EvTag("Not in library", .out)
            }
            HStack(spacing: EvSpace.xs) {
                Button("Primary") {}.buttonStyle(.evPrimary)
                Button("Standard") {}.buttonStyle(.ev)
                Button("Quiet") {}.buttonStyle(.evQuiet)
            }
        }
        .padding(.horizontal, EvSpace.gutter)
        .padding(.top, EvSpace.lg)
    }
}

import SwiftUI

/*
 * The new app's frame, as on the web at phone width (src/app/next/NextApp.tsx):
 * the top bar with the wordmark, a storage alert under it when there is one,
 * the open screen, and the floating tab bar. Screens arrive in I2; until then
 * the shell runs only with the `-next` launch argument.
 */

/// The four tabs, in the web's order. Theme is in Settings (the gear), not a tab.
public enum EvScreen: String, CaseIterable, Sendable {
    case jobs, resume, letter, library

    public var tab: EvTab {
        switch self {
        case .jobs: EvTab(id: rawValue, short: "Jobs", icon: .opportunity)
        case .resume: EvTab(id: rawValue, short: "Resume", icon: .resume)
        case .letter: EvTab(id: rawValue, short: "Letter", icon: .letter)
        case .library: EvTab(id: rawValue, short: "Library", icon: .library)
        }
    }

    /// The screen's full name (the web's tab label).
    public var title: String {
        switch self {
        case .jobs: "Opportunities"
        case .resume: "Resume"
        case .letter: "Cover letter"
        case .library: "Library"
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
    @Environment(\.ev) private var ev

    public init(theme: Binding<EvThemeID>, sample: String = "Senior Software Engineer") {
        _theme = theme
        self.sample = sample
    }

    public var body: some View {
        VStack(alignment: .leading, spacing: EvSpace.md) {
            Text("Theme").evDisplay(EvText.xxl).foregroundStyle(ev.ink).accessibilityAddTraits(.isHeader)
            Text("Pick how Elevé looks. Your resume and cover letter always print on white.")
                .evFont(EvText.md).foregroundStyle(ev.muted)
            ForEach(EvThemeID.allCases) { id in
                EvThemeCard(theme: id, on: id == theme, sample: sample) { theme = id }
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
    /// Opens Settings (the gear in the top bar); without it, no gear.
    let onSettings: (() -> Void)?
    let onSelect: ((EvScreen) -> Void)?
    let content: (EvScreen) -> Content
    @AppStorage(EvThemeID.storageKey) private var themeRaw = EvThemeID.standard.rawValue
    /// Regular width (iPad, or a wide window): tabs in the top bar and a narrower column, as the web on wide screens.
    @Environment(\.horizontalSizeClass) private var sizeClass
    @Environment(\.dynamicTypeSize) private var typeSize

    /// `onSelect` runs on every tap of a tab or the wordmark, also on the tab already open.
    public init(screen: Binding<EvScreen>, alert: EvAlertBanner? = nil, onSettings: (() -> Void)? = nil, onSelect: ((EvScreen) -> Void)? = nil, @ViewBuilder content: @escaping (EvScreen) -> Content) {
        _screen = screen
        self.alert = alert
        self.onSettings = onSettings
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
        let wide = sizeClass == .regular
        // At the accessibility text sizes the four names no longer fit beside the wordmark: keep the floating bar.
        let topTabs = wide && !typeSize.isAccessibilitySize
        VStack(spacing: 0) {
            HStack(spacing: EvSpace.md) {
                Button { select(.jobs) } label: {
                    Text("Elevé")
                        .evDisplay(EvText.xl)
                        .foregroundStyle(ev.ink)
                        .frame(minHeight: 44)
                }
                .buttonStyle(.plain)
                .accessibilityAddTraits(.isHeader)
                .accessibilityHint("Opens your opportunities")
                if topTabs {
                    HStack(spacing: EvSpace.xxs) {
                        ForEach(EvScreen.allCases, id: \.self) { s in
                            let on = s == screen
                            Button { select(s) } label: {
                                Text(s.title)
                                    .evFont(EvText.sm, weight: on ? .semibold : .regular)
                                    .foregroundStyle(on ? ev.ink : ev.muted)
                                    .padding(.horizontal, EvSpace.sm)
                                    .frame(minHeight: 40)
                                    .background(on ? ev.paper3 : .clear, in: RoundedRectangle(cornerRadius: EvRadius.control, style: .continuous))
                                    .contentShape(Rectangle())
                            }
                            .buttonStyle(.plain)
                            .accessibilityAddTraits(on ? [.isSelected] : [])
                            // Same name as the phone tab, so UI tests and Voice Control find it either way.
                            .accessibilityIdentifier(s.tab.short)
                        }
                    }
                }
                Spacer()
                if let onSettings {
                    Button(action: onSettings) {
                        Image(systemName: "gearshape")
                            .font(.system(size: 20, weight: .regular))
                            .foregroundStyle(ev.ink2)
                            .frame(width: 44, height: 44)
                            .contentShape(Rectangle())
                    }
                    .buttonStyle(.plain)
                    .padding(.trailing, -EvSpace.xs)
                    .accessibilityLabel("Settings")
                    .accessibilityIdentifier("settings")
                }
            }
            .padding(.horizontal, EvSpace.gutter)
            .frame(maxWidth: wide ? 1200 : .infinity, minHeight: 60)
            .frame(maxWidth: .infinity)
            .overlay(alignment: .bottom) { ev.rule.frame(height: 1) }
            if let alert { alert }
            ScrollView {
                content(screen)
                    .frame(maxWidth: wide ? EvSpace.wideColumn : .infinity, alignment: .leading)
                    .frame(maxWidth: .infinity)
                    .padding(.bottom, topTabs ? EvSpace.xxl : 104)
            }
            .id(screen)
        }
        .background(ev.paper.ignoresSafeArea())
        .overlay(alignment: .bottom) {
            if !topTabs {
                EvTabBar(tabs: EvScreen.allCases.map(\.tab), current: tab).padding(.bottom, EvSpace.sm)
            }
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

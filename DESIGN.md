# Elevé design

One design for the app, the public site and the iPhone app. It is described in [docs/DESIGN.md](docs/DESIGN.md).

- **Web:** the tokens and themes are in `src/ui/tokens.css`, the components in `src/ui/components.css` (scoped under `.ev`). The app (`/app/`) and the public pages (`/`, `/scan/`, `/privacy/`, `/view/`, which share `src/app/(site)/layout.tsx` and `src/ui/site.css`) all use them. There is no other stylesheet.
- **iPhone:** the same tokens in `ios/EleveKit/Sources/EleveUI` (`Ev.swift` and `Palettes.swift`, generated from `src/ui/tokens.css`).
- **Type:** Instrument Sans everywhere (the Terminal theme uses the system monospace), bundled, never loaded from a third party.

The earlier design, Tint (its `.tint` styles in `globals.css`, Tailwind and the Bricolage Grotesque display font), has been removed.

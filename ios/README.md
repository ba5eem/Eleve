# Elevé for iPhone (native)

SwiftUI app that runs the same engine as the web app. It replaced the earlier
Expo app and ships as a new App Store app under the bundle ID
`dev.cyclebyte.eleve` (team `D9UV5F36QF`). Because the bundle ID differs from
the Expo app's (`com.ba5eem.eleve`), it installs alongside it rather than as an
update, and can't read what the Expo app saved: people move their data with a
backup file. The App Store listing text is in
[`store/app-store.md`](store/app-store.md).

| Milestone | State |
| --- | --- |
| M0 spike: engine in JavaScriptCore | Done (results below) |
| M1 phone flow design | Done (design canvas) |
| M2 foundation: engine service, storage, import from the Expo app, theme, app shell | Done |
| M3 Home, Job and Matches | Done |
| M4 Story and Refine | Done |
| M5 Review and export (PDF, Word, text) | Done |
| M6 Career library, applications, resume import | Done |
| M7 polish: Dynamic Type, dark mode, VoiceOver, haptics, iPad, UI tests | Done |
| M8 ship: CI with UI journeys, TestFlight uploads, Expo app removed | Done |
| M9 one step: paste to packet, edit on the document, Tint design, as on the web | Done |

## How it fits together

```
src/lib/engine/*.ts ──esbuild──▶ ios/EleveKit/Sources/EleveEngine/Resources/engine.js
                                          │
                                          ▼
                               JavaScriptCore (built into iOS)
                                          │  JSON in, JSON out
                                          ▼
                               Engine.swift ──▶ SwiftUI screens
```

- `engine/entry.ts` exposes every engine function by name. Swift calls
  `engine.call("match", app, library)` with `Codable` values; arguments and
  results cross as JSON.
- `EleveKit/` is a Swift package. It builds and tests on macOS too, so
  `swift test` needs no simulator.
  - `EleveEngine`: `Engine` wraps JavaScriptCore; `EngineService` is the app's
    one engine, started in the background and called off the main thread.
    Engine data travels as `RawJSON`, so Swift never drops fields it has no
    model for, and screens decode only what they show.
  - `EleveCore`: `AppStore` holds the career library and applications and
    changes them only through engine functions, one change at a time. It saves
    `Application Support/Eleve/career.json` and one file per application under
    `applications/`. On first launch it would import what an Expo build with
    the same bundle ID saved (`LegacyStorage` reads its AsyncStorage folder)
    and leave that data alone. Under the new bundle ID there is none to find.
  - `EleveUI`: Tint, the web app's design (DESIGN.md): its colours in light
    and dark (`Theme`, including the five stage colours), its fonts
    (Bricolage Grotesque and Instrument Sans, bundled under the SIL Open Font
    License and registered at launch by `TintFont`), tiles, buttons (ink green,
    and tangerine for Generate), chips and quiet labels.
- `Eleve.xcodeproj` and `Eleve/` are the app, the same one step as the web
  app: Home is the paste screen (`HomeView`); Generate opens the packet
  (`PacketScreen`) with its five stages, Posting, Match, Resume, Letter and
  Send, the fit, the ATS scan and the send options on one screen. The ATS scan
  is the web scanner's (`analyzeText`, as on /scan) run on the resume's plain
  text against the posting, so the score shows before sending and updates
  with each edit. The resume and letter are
  edited on the document (`PacketEditors`): tap a line for the other lines
  from that role, ranked for this job, or to reword, move or remove it, with
  undo and a note of how the fit moved. Sending (PDFs, Word, email, copy)
  offers to save the application, which freezes exactly what was sent.
  `ios/engine/packet.ts` gathers the web packet screen's engine calls for it.
- In Debug builds, launch with `-demo` (and optionally `-demoStage letter`)
  to open the packet for the sample posting. `DemoLaunch` in `EleveApp.swift`
  lists the other flags the screenshots and UI tests use.
- Text sizes scale with the reader's text size setting (`scaledFont` and
  `displayFont`, up to Accessibility 3), and on iPad content stays in a
  720 pt column.

## Commands (from the repository root)

| | |
| --- | --- |
| `npm run ios:engine` | Rebuild `engine.js` after changing the engine. It is committed, and CI fails if it is stale. |
| `npm run ios:golden` | Write the golden cases (computed in Node from the TypeScript source, about 1 MB, not committed). |
| `cd ios/EleveKit && swift test` | Replay the golden cases in JavaScriptCore and expect byte-identical JSON. |
| `open ios/Eleve.xcodeproj` | Run the app in Xcode. |
| `xcodebuild test -project ios/Eleve.xcodeproj -scheme Eleve -destination 'platform=iOS Simulator,name=iPhone 17e'` | UI tests (`EleveUITests/`): the web journeys that apply to the phone, through the real screens. |

The golden cases use a fixed clock and seeded ids (`engine/determinism.ts`),
so every run gives the same output. The app never turns that on.

## Releasing

`.github/workflows/ios.yml` archives the app, signs it and uploads it to App
Store Connect. Run **iOS release (TestFlight)** from the Actions tab, or push a
tag like `ios-v1.1.0`. Build numbers come from the time, so they always go up. The version is `MARKETING_VERSION` in the
Xcode project; raise it for each App Store release.

One-time setup:

1. In App Store Connect, go to Users and Access, then Integrations, then App
   Store Connect API. Create a key with the **Admin** role (automatic signing
   needs it to create the distribution certificate and profile). Download the
   `.p8` file; it can only be downloaded once.
2. In App Store Connect, under Apps, add a new app with the bundle ID
   `dev.cyclebyte.eleve` (register it first under Certificates, Identifiers &
   Profiles if it isn't in the list). Uploads fail until this app exists.
3. Add four repository secrets (Settings, then Secrets and variables, then Actions):
   - `APPLE_TEAM_ID`: `D9UV5F36QF`, the team in the Xcode project
   - `ASC_KEY_ID`: the key's ID
   - `ASC_ISSUER_ID`: the issuer ID shown above the keys list
   - `ASC_KEY_P8`: the whole contents of the `.p8` file
4. Run the workflow. The build shows in TestFlight once App Store Connect has
   processed it (usually 10 to 30 minutes). Submit it for review from there.

For App Review: "Data Not Collected" still applies, there is no login to demo, and
screenshots are needed for the new design (`-demo` launch flags help, see
below).

## Exporting

- **PDF:** the web app's print HTML (`toHtml`) laid out by WebKit and paged
  onto US Letter with `UIPrintPageRenderer`, 0.6 inch margins.
- **Word:** the web app's `.docx` exporter, bundled separately as
  `Resources/docx.js` and loaded into its own JavaScriptCore context the first
  time someone exports Word. `ios/engine/polyfills.ts` adds the few browser
  functions JavaScriptCore lacks (`TextEncoder`, `btoa`, `atob`,
  `structuredClone`).
- **Text:** `toPlainText`.
- **Cover letter:** PDF from `letterHTML` (ios/engine/packet.ts) through the
  same renderer, and Word from `toLetterDocx` in `docx.js`, laid out like the
  web app's letter downloads.

## M0 results (5 Dec 2026)

| Check | Result |
| --- | --- |
| Same results as the web | All 51 golden cases (3 sample jobs: parse, match, story, draft, score, advice, improve, export, import) are byte-identical in JavaScriptCore and Node. A changed case fails the test. |
| App size, Release | **396 KB** installed (engine.js is 89 KB of it). The Expo app's Release build is **52 MB** installed, 13 MB zipped. A finished app with screens and icons should still be a few MB. |
| Engine speed, Mac | Load 5 ms; slowest call (start resume) about 55 ms |
| Engine speed, iOS 27.2 simulator | Load 100 ms plus about 330 ms for the first JavaScript context. A whole job (six calls) takes about 230 ms cold and 120 ms warm, about 20 ms a call. |
| Not yet measured | A real iPhone. Apps on iOS run JavaScriptCore without its compiler; with Node's compiler turned off, the slowest call still took about 20 ms. |

What this means for the real app:

- Create the engine once, in the background, at launch (the cold start is mostly
  creating the JavaScript context).
- Call the engine off the main thread and keep engine data as raw JSON unless a
  screen reads it. Decode only the fields a screen shows.
- Run matching after a pause in typing, not on every keystroke.

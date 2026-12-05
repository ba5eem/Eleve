# Elevé for iPhone (native)

SwiftUI app that runs the same engine as the web app. It replaces the Expo app
in `mobile/` milestone by milestone; until it ships, the App Store build is
still the Expo app.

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
| M8 ship | To do |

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
    `applications/`. On first launch it imports what the Expo app saved
    (`LegacyStorage` reads its AsyncStorage folder) and leaves that data alone.
  - `EleveUI`: the web app's colours (light and dark) and the shared pieces from
    the M1 design: the pinned primary button, cards, chips, section labels, the
    fit badge and the step progress bar (`stepChrome`).
- `Eleve.xcodeproj` and `Eleve/` are the app: launch, navigation (each step is
  its own screen, so swiping back goes to the previous step), Home, and the
  frame every step shares, around each step's own screen.
- In Debug builds, launch with `-demo` (and optionally `-demoStep matches`) to
  start an application from the sample posting. `DemoLaunch` in
  `EleveApp.swift` lists the other flags the screenshots and UI tests use.
- Text sizes come from the M1 design and scale with the reader's text size
  setting (`scaledFont`, up to Accessibility 3). Rows that sit side by side
  stack at accessibility sizes, and on iPad content stays in a 640 pt column.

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

## Exporting

- **PDF:** the web app's print HTML (`toHtml`) laid out by WebKit and paged
  onto US Letter with `UIPrintPageRenderer`, 0.6 inch margins.
- **Word:** the web app's `.docx` exporter, bundled separately as
  `Resources/docx.js` and loaded into its own JavaScriptCore context the first
  time someone exports Word. `ios/engine/polyfills.ts` adds the few browser
  functions JavaScriptCore lacks (`TextEncoder`, `btoa`, `atob`,
  `structuredClone`).
- **Text:** `toPlainText`.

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

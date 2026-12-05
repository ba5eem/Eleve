# Elevé for iPhone (native)

SwiftUI app that runs the same engine as the web app. This folder is the M0
spike: it proves the approach and measures it. The current App Store build is
still the Expo app in `mobile/`.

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
- `EleveKit/` is a Swift package with the engine wrapper (`Engine.swift`) and
  its tests. It builds and tests on macOS too, so `swift test` needs no simulator.
- `Eleve.xcodeproj` and `Eleve/` are the app.

## Commands (from the repository root)

| | |
| --- | --- |
| `npm run ios:engine` | Rebuild `engine.js` after changing the engine. It is committed, and CI fails if it is stale. |
| `npm run ios:golden` | Write the golden cases (computed in Node from the TypeScript source, about 1 MB, not committed). |
| `cd ios/EleveKit && swift test` | Replay the golden cases in JavaScriptCore and expect byte-identical JSON. |
| `open ios/Eleve.xcodeproj` | Run the app in Xcode. |

The golden cases use a fixed clock and seeded ids (`engine/determinism.ts`),
so every run gives the same output. The app never turns that on.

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

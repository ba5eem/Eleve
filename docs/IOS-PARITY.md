# iPhone parity: findings (I0)

The goal, set by the owner: **the iPhone app looks and acts exactly like the new web app** (`/next/`, which becomes `/app/` at cutover). This document compares the two screen by screen and says what the iPhone keeps, rebuilds or removes. It's the basis for I1 to I4 in ROADMAP.md.

## 1. Where each app stands

| | Web (`/next/`) | iPhone (SwiftUI, `ios/`) |
| --- | --- | --- |
| Shape | Five tabs: Opportunities, Resume, Cover letter, Library, Theme. Hidden owner screen at `#admin`. | One stack: Home (paste) opens a packet screen with five stages (Posting, Match, Resume, Letter, Send). Library and Applications are pushed screens. |
| Look | The new design system (`src/ui`): seven themes, Night Shift by default; white document paper; floating tab bar on phones. | "Tint", the previous web design: one light and one dark palette, tangerine Generate button, coloured stage tiles. |
| Engine | TypeScript engine in the browser, generation in a worker. | The same engine, bundled as `engine.js` and run in JavaScriptCore. Identical results (golden tests). |
| Data | IndexedDB, its own keys until cutover. | `Application Support/Eleve/career.json` plus one file per application. Same record format (schema 3). |

The engine is shared and stays shared. Everything below is about the interface.

## 2. Screen by screen

| Web screen | iPhone today | Plan |
| --- | --- | --- |
| **Tab bar** (Jobs, Resume, Letter, Library, Theme) | No tabs; a navigation stack | **Rebuild.** Same five tabs, same icons, the floating bar. |
| **Opportunities**: paste box (40-character minimum), saved list with source, date and both scan scores, Remove with Undo | Home: paste box with a link field, duplicate warning, library and average-fit tiles. Applications: a separate list with status and Delete. | **Rebuild** as the web screen. The duplicate check stays (the web opens the saved one too). |
| **Opportunity**: what the engine read (duties, required, nice-to-have) marked In your library / Partly / Not in, the original link, the posting | Posting and Match stages (keywords, lanes, fit tile) | **Rebuild** as the web screen. The fit tile and lanes go. |
| **Resume**: white document; tap or long press a line for its menu (Edit, Replace, Move to, Remove); Replace panel with library matches first; drag between roles; Undo toast; Run ATS scan, then line notes, the checks and Download (PDF, plus Word and text) | Resume stage: tap a line for a sheet (other wordings, reword, move up or down, remove); Hide/Show a role; "+ Add a line"; fit change note; Undo and Start over | **Rebuild** on the web's document model, so menus, Replace, drag, notes and the scan behave the same. |
| **Cover letter**: the same editor with paragraphs, its own checks | Letter stage, similar sheet | **Rebuild** with the resume editor. |
| **Library**: filter by status; roles, projects, lines (with status and wordings), summaries, headlines, letter paragraphs (opening, body, closing), skills, credentials; the same line menu; JSON import with preview; add by hand with forms | Library screen: contact, roles and lines, projects, skills, education; resume file import (PDF, Word, text); backup and restore; erase everything | **Rebuild** as the web screen. See section 3 for import, backup and erase. |
| **Theme**: seven themes, shown in their own colours | Follows the phone's light or dark mode | **Rebuild.** Seven themes, the choice kept on the phone. |
| **Owner** (`#admin`): sign in, key, Load models, model choice, Review with Claude on the documents | None | **Build** (I3). The key goes in the Keychain. How to reach the hidden screen is a question below. |
| **Storage alert**: a save failed, with a backup download | "Couldn't load saved data" with Retry | **Rebuild** to match. |
| — | **Send stage**: Email, Copy resume, Copy letter; saving freezes what was sent; status menu (applied, interviewing, ...) | **Remove,** unless the web gets it too (section 3). |

## 3. Things only one app has

"Exactly the same" means each of these is either added to the web or dropped from the iPhone. Each needs your call; the recommendation is first.

1. **Getting your library onto the phone** (the reason for issue #156). The iPhone restores the web's backup file; `/next/` has no "Save a backup" except in the storage alert. **Recommend:** add Save a backup and Restore from a backup to the Library on both (the same file). Without it, the phone can only use the JSON import.
2. **Importing a resume file** (PDF, Word, text). The iPhone and the current web app have it; `/next/` only imports the career library JSON. **Recommend:** keep it out of both for now. The JSON import is the approved way in; resume-file import can come back later as its own decision.
3. **Application status and "frozen as sent"** (saved, applied, interviewing...). Only the iPhone. **Recommend:** drop it on the iPhone. It was never in the approved web design.
4. **Email and Copy.** Only the iPhone. **Recommend:** keep them as the iPhone's form of Download: the share sheet offers PDF, Word, text, Mail and Copy. This is the one place the phone uses its own controls.
5. **Erase everything.** Only the iPhone. **Recommend:** keep it on both, in the Library, behind a confirmation. Today the web has no way to start over.
6. **Average fit and line-count tiles on Home.** Only the iPhone. **Recommend:** drop them (the web shows scan scores per opportunity instead).

## 4. What carries over

- **Engine and bridge:** `Engine.swift`, `EngineService`, `RawJSON`, the golden tests.
- **Storage:** `FileStore` and `AppStore`'s one-change-at-a-time model. The records don't change, so today's iPhone data opens in the new screens.
- **Exports:** PDF through WebKit, Word through `docx.js`, text.
- **Keyboard Done button, the `-demo` launch flags, the UI test target, Dynamic Type and VoiceOver work.**
- **Fonts:** Instrument Sans is already bundled. The new design uses it for both display and text (the Terminal theme uses the system monospace). Bricolage Grotesque, the old display font, has been removed from the app.

## 5. How the iPhone will act the same, not just look the same

The web's editing logic lives in TypeScript outside the engine: the document model (`src/ui/doc.ts`), the adapter between the engine's draft and the document (`src/app-state/adapt.ts`), the line notes (`src/lib/engine/scan.ts`) and the ATS text checks (`src/lib/ats-text.ts`). **Plan:** bundle these into `engine.js` too, so the iPhone calls the same code for every edit, move, replace and scan. Swift draws the screens and handles touch; the rules stay in one place. Golden tests extend to cover them.

What stays Swift-only: layout, gestures (long press, drag), the share sheet, the Keychain, haptics.

## 6. Checking it

- **CI screenshots.** The Mac CI already boots a simulator. I1 adds a job step that launches each screen with `-demo` flags, in a few themes, and uploads the screenshots, so the iPhone can be compared with the web screen by screen.
- **The owner's Xcode.** For anything the simulator can't show (feel of long press and drag, real-device speed), the owner runs a build and reports back.
- **UI tests** for the journeys: paste, edit, replace, move, scan, share, library edits, owner review.

## 7. Questions for the owner

1. Section 3, items 1 to 6: the recommendations as written?
2. **Reaching the owner screen.** The web hides it behind `#admin`. On the iPhone: (a) a long press on the Elevé wordmark; (b) a link `eleve://admin`; (c) visible under Theme, but only after you've signed in once on that phone.
3. **Borderless's Open in Elevé on the phone:** (a) a universal link to the web address opens the app when it's installed; (b) leave it to the web for now.

## 8. Proposed I1 (foundation), once approved

1. Port the design tokens to SwiftUI: the seven themes, type scale, spacing, radii, document paper.
2. Bundle the document model, adapter, line notes and ATS checks into `engine.js`, with golden tests.
3. The shell: five-tab floating bar, the Theme screen, the storage alert.
4. Shared components: line row, line menu, toast with Undo, tags, buttons, dialog sheet.
5. CI screenshots of each finished piece.

No screen behaviour changes in I1 beyond the shell and themes; the old screens keep working until I2 replaces them.

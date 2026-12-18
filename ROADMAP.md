# Elevé roadmap: the new interface

The interface is being rebuilt from scratch on top of the existing engine. Background: [docs/LESSONS.md](docs/LESSONS.md). Each milestone ends at an approval checkpoint; nothing moves to the next one without the owner's explicit approval.

| Milestone | State |
| --- | --- |
| 0. Repository inspection and planning | Done (findings below) |
| 1. Interactive mockup | Done, approved 2026-12-17 |
| 2. Design refinement | Done, approved 2026-12-17 |
| 3. Application architecture | Approved 2026-12-17 ([docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)) |
| 4. Core implementation | Done |
| 5. Testing and polish | Done; cut over on the owner's request, 2026-12-18 |
| Cutover | The new app is at `/app/` on eleve.cyclebyte.dev; the old interface is removed (web and iPhone) |

## Milestone 0: findings

**Stack.** Next.js 16 (App Router) with `output: "export"`: a fully static site, no server code, hosted on Azure Static Web Apps with a preview per pull request. React 19, Tailwind 4, zustand, TypeScript. Data lives in the browser (IndexedDB). Tests: 148 Node tests (`npm test`), Playwright e2e, axe.

**What stays (the engine, `src/lib/`).**
- `engine/job.ts`: parses a pasted posting into title, company, requirements (required, responsibilities, nice to have), skills and years.
- `engine/skills.ts`, `skills-dictionary.ts`: 153 skills with aliases and families.
- `engine/match.ts`: matches each requirement to library evidence (exact, similar, related, listed) and says why.
- `engine/generate.ts`: assembles a resume from the library in one step, and already ranks **alternatives** for every line (`generated.alternatives.pool`, with reasons). This is exactly what "Replace from library" needs.
- `engine/edit.ts`: pure edit operations on a draft (replace, add, remove, move, edit a line; set headline and summary).
- `engine/score.ts`, `ats.ts`, `ats-text.ts`: transparent fit score and the ATS checks.
- `engine/career.ts`, `library-ops.ts`: the career library model (roles, achievements with saved wordings, projects, skills, education).
- `export/`: PDF, Word and text exports; `state/`, `persistence.ts`, `backup.ts`: storage, backup and restore.

**What goes (the interface).** `src/components/app`, `src/components/packet`, and the `(app)` routes (`/app`, `/packet`, `/apply`, `/edit`, `/view`, `/library`, `/applications`), plus the Tint styles in `globals.css`. They are replaced only once the new screens cover them, with a file-level plan approved first. The public site (`/`, `/scan`, `/privacy`) is redone separately.

**Reusable from the current UI.** Very little: the self-hosted Instrument Sans font, the service worker registration, and the export menus' logic. The current components are built around the old flow and the Tint design.

**Approach.** Build the new screens in a new route next to the old app, starting with the mockup at `/mockup/` on fictional data. After approval, wire the same components to the engine (Milestones 3 and 4), then retire the old routes.

**Open questions for the owner** (also in [DECISIONS.md](DECISIONS.md)):
1. How does an opportunity arrive? Pasted text today. A list of saved opportunities, a browser share, or a link?
2. "The system does the research": keep the engine's fixed, explainable rules (private, offline, free), or add an AI model later (costs money, sends data off the device)?
3. Cover letter: the old app made one. Keep it out of the new flow, or add it later?
4. Where does the user build their library the first time (import a resume)? Not in this flow yet.
5. Show a fit number anywhere, or only the per-requirement marks on the opportunity screen?
6. The iPhone app is paused until the web flow is approved.

## Milestone 1: the mockup

At `/mockup/` (source: `src/app/mockup/`). Fictional data, no engine, no saving.

- Screen 1, the opportunity: the full posting, the key facts, the posting's skills underlined, each requirement marked by whether the library backs it, and one action.
- Screen 2, the resume: a finished document. Click a line (long-press on a phone) for its options: edit, replace from the library (with a preview in the document before confirming), move up or down, move to another role, remove. Drag lines to reorder them or move them to another role, with mouse or finger. Keyboard: Enter for options, Alt plus arrow keys to move. Every change can be undone.

**Revision 1 (owner feedback, 2026-12-17):**

- The resume's "Download PDF" is now **Run ATS scan**: a score out of 100, a grade, the lines worth changing marked on the page with a note, and all checks behind a disclosure. Fix lines with the same flow (edit, replace, move, remove), then **Re-scan** or **Download PDF**. A line changed since the scan says so until the next scan.
- Screen 3, the **cover letter**: the same document flow for paragraphs (edit, replace from the library with preview, drag or Alt plus arrows to reorder, remove, undo) and its own scan (stock opening, company named, a number, length, a closing that asks for a talk).
- **Seven themes** (Night Shift, the default, Departures, Blueprint, Island Dusk, Terminal, Paper, Glacier), each card shown in its own colours. The choice is kept in the browser. The resume and letter always stay white paper.
- **Phones get a floating tab bar** (Job, Resume, Letter, Theme) in the style of the owner's Nouri app: icons, and the open tab gets a soft highlight and its name. Wide screens keep tabs in the top bar.
- The scan in the mockup is a set of simple rules on the sample text. The real scan comes from the engine's ATS checks in a later milestone.

## Milestone 2: design refinement

- **Feedback incorporated:** the ATS scan, the cover letter, the seven themes and the phone tab bar (Milestone 1, revision 1).
- **Reusable components:** the mockup was split into a design system in `src/ui/` (tokens, component styles, document model, editor, menus, edit, replace, scan card, tab bar, theme picker). The mockup now only supplies sample data, the page layouts and the simulated scan rules. Milestone 4 builds on the same pieces with real data.
- **Visual and interaction refinements:** screens and scan results fade in; buttons don't wrap; the scan card on phones shows its actions first and leaves the notes on the page; the replace panel uses one edge instead of a border plus a shadow.
- **Responsive behaviour** checked at seven widths (320 to 1440px): no sideways scrolling on any screen.
- **Accessibility:** axe (WCAG 2 A and AA plus best practice) is clean on every screen in all seven themes, including scan results. Paper and Glacier's status colours were darkened to pass.
- **Design system documented** in [docs/DESIGN.md](docs/DESIGN.md).

## Milestone 3: application architecture

Proposed in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md):

- Static site, no server; the engine runs in a worker; the library and applications live in IndexedDB.
- Opportunities arrive pasted or from Borderless's "Open in Elevé".
- The library is built by hand or imported from the Elevé career content library JSON, with its rules kept: ready-only, no automatic employer, one wording per accomplishment, placeholders filled before export. A public format guide and a JSON Schema are published.
- The new app is built at `/next/` and moves to `/app/` at cutover.
- Claude review is for the owner only, behind an admin sign-in.

**Approved 2026-12-17,** with the local admin lock (option A). Before Milestone 4, the mockup gained the two screens the architecture needs:

- **Opportunities:** paste a posting, or open a saved one (it shows where it came from, when, and its resume and letter scores). An opened opportunity has a back link.
- **Library:** filter by status; lines show their status and wordings; the same menu as the documents (Edit, Mark as, Move to a role, Remove, with undo). Lines with no employer get their own section. Skills show as chips. **Import JSON** previews a real file with the engine's importer (counts, statuses, what's left out) and saves nothing.

Owner approved the Library and Opportunities screens and started Milestone 4.

## Milestone 4: the experience on real data (approved)

At `/next/` (not indexed), with its own saved data, following the approved mockup. Order from docs/ARCHITECTURE.md, section 13:

1. **Done.** State layer and adapter: separate storage keys for `/next/`, `src/app-state/adapt.ts` between the engine's draft and letter and the editor's document, `moveBulletTo` and `moveAchievement` in the engine, and line-level scan notes (`src/lib/engine/scan.ts`). All tested.
2. **Done.** Opportunities: paste a posting, or arrive from Borderless's Open in Elevé (the posting leaves the address bar once read). The same posting or link opens the saved one instead of a copy. The opportunity screen shows what the engine read: duties, requirements and nice-to-haves marked against your library.
3. **Done.** Library: JSON import with preview (into an empty library it becomes the library; otherwise it merges and overwrites nothing; undo puts it back), status changes, edit, move to a role, remove. The format guide (`docs/LIBRARY-FORMAT.md`, also at `/next/library-format/`) and the JSON Schema (`/schema/career-library-1.0.json`) are published. Typing it in by hand: your details, roles, projects, lines, headlines, summaries, letter paragraphs (and whether each opens, fills or closes a letter), skills, education and certifications. Removing a role keeps its lines under No employer yet.
4. **Done.** Resume on real data: built by the engine in the background, then edit, replace from the library, move, drag between roles, remove and undo. Your first change saves the resume with the opportunity; until then it follows your library.
5. **Done.** ATS scan on the engine: the ATS text checks for the score, line notes for weak openings, first person in the summary, blanks to fill and required skills missing from the page. The score is saved with the opportunity and shown in the list.
6. **Done.** Cover letter on real data, with the same flow and its own checks (stock opening, company named, a number, length, a closing ask, blanks).
7. **Done.** Export: Download PDF after a scan, with Word and plain text beside it, for the resume and the letter. {company} and {role} are filled in; any other blank stops the download and says which. Also from the architecture's states: an empty library sends the Resume and Letter screens to the library, a Borderless link without the posting's text opens the paste box with what came, and a scan that fails says so.
8. **Done.** Owner sign-in and Claude review at `/next/#admin` (hidden, no tab), as in the approved mockup. Set up once per browser with email and passphrase; the passphrase derives the key (PBKDF2-SHA256, 310,000 rounds) that seals the API key with AES-GCM, and only the sealed key is stored, and only if the owner ticks "Save". The model list comes from Anthropic for that key. Signed in, Review with Claude sends the posting and the document's lines straight from the browser to Anthropic (the one CSP change: `connect-src` adds `https://api.anthropic.com`); its notes mark lines and its wording comes first under Replace. A bad key, a rate limit, no connection, a refusal and an unreadable reply each get their own message. The key is never in a backup or an export.

## Milestone 5: testing and polish (in progress)

Verified on `/next/` with a real library (the owner's file, used locally and never committed) and in Chromium at desktop, tablet and phone sizes:

- **The whole journey:** import, paste or Open in Elevé, opportunity, resume, scan, letter, scan, every download, reload. Works, and edits survive a reload.
- **Editing and replacing, drag and drop, desktop and phone:** pass, including dragging a line to another role and long press on phones.
- **Accessibility:** axe (WCAG 2 A and AA plus best practice) finds nothing on any `/next/` screen in the themes checked, the owner screen and the new storage alert (all seven themes).
- **Edge cases:** a 100,000-character posting (ready in about 2 seconds), a Spanish posting with emoji, a posting with no requirements, unbroken 240-letter words and company names at 320px. None break the layout or throw.
- **Resume relevance and accuracy:** nothing is invented; every line comes from the library. The closest matches come first. Open points are in NEXT.md.

Fixed so far:

1. **Saving fails (architecture, section 11) was missing on `/next/`.** A storage alert now appears under the bar when a save fails, another tab changed the data, the data is from a newer version, or saved data couldn't be read. It offers a backup download (library and opportunities, never the owner's key) or the kept copy, and Reload.
2. **First load was 1.2 MB of script.** The Word and PDF code now loads on the first download, and Anthropic's SDK only when the owner uses it: 780 KB.
3. **Interview stories stay out of generated letters until reworded** (owner's choice). They're imported marked for review, because joined situation, task, action and result read as notes.
4. **Roles with no lines are left out of the generated resume** (owner's choice), instead of showing an empty heading. In the engine, so the iPhone app does the same.
5. **Saved opportunities can be removed,** with Undo (owner's choice). The resume, letter and scores go with it.

## Cutover (2026-12-18)

The owner asked for the web app to run on eleve.cyclebyte.dev with the new design, and for the old design's code to go.

- **The new app is at `/app/`**, the address Borderless already opens, on the main storage keys. What was saved at `/next/` while it was built is merged in on first load (the library merges, opportunities are added), then the `/next/` copies are removed once the merge has saved.
- **Old addresses redirect** to the matching place: `/next/`, `/library/` (to the Library), `/applications/`, and `/packet/`, `/apply/`, `/edit/` (with an id, to that opportunity). `/view/` shared links still open, with "Add to my library".
- **Removed from the web:** the `(app)` routes, `src/components/app` and `src/components/packet`, the old store hooks, session and snapshot helpers. The browser journeys were rewritten for the new app.
- **Removed from the iPhone app (I7):** the old flow's views and store actions in EleveKit (`FlowView`, `StepViews`, `Packet`, `FlowActions`, `Theme`, `Components`), the engine's `flow.ts` and the iPhone packet module, the flow-only helpers in `application.ts` (steps, story questions, section advice, improvements, versions) and their tests. The letter page moved to `ios/engine/letter.ts`.
- **Kept:** the `/mockup/` page, the public site, and the engine's migration of older saved data.
- **Home page redesigned** in the app's design (Night Shift): the hero shows the app's own reading of the sample posting and the scanned resume, then how it works, the documents and themes, the library, iPhone, privacy, the scanner, Hire me and questions. Copy updated for the new app (no more board or follow-up nudges; Review with Claude is mentioned as optional).
- **Scanner and privacy pages redesigned** in the same design, sharing the home page's header and footer (one `(site)` layout). The scanner keeps its behaviour (file read in the browser, optional posting, latest file wins) and shows the score, keyword match, keywords, checks and the extracted text in the app's tags and panels. The privacy policy now says what happens when you ask Claude for a review with your own key.
- **Shared resume page redesigned and the last of the old design removed.** `/view/` (share links from earlier versions) now uses the same layout, shows the resume on the app's paper, and keeps Add to my library, PDF, Word and Print. With it went Tailwind, `globals.css` (the Tint styles), the old `components/ui.tsx`, `ExportMenus.tsx` and `ResumePreview.tsx`, the `/mockup/` route the design was approved from, the unused share-link encoder and the Bricolage Grotesque font (web and iPhone, which used only Instrument Sans).

## iPhone: the same design and behaviour as the web

Approved by the owner: the iPhone app (SwiftUI, `ios/`) should look and act exactly like the new web app. Same milestone rules, each ending with the owner's approval. The engine stays shared.

- **I0, findings (done, waiting on the owner):** [docs/IOS-PARITY.md](docs/IOS-PARITY.md) compares the apps screen by screen, lists what the iPhone keeps, rebuilds or removes, and asks about the things only one app has.
- **I1, foundation (approved):** design tokens and seven themes in SwiftUI; the web's document model, adapter, line notes and ATS checks bundled into `engine.js`; the tab bar, Theme screen and storage alert; shared components; CI screenshots.
  - `Palettes.swift` is generated from `src/ui/tokens.css` by `npm run ios:engine`; CI fails if it is stale.
  - `src/app-state/editor.ts` holds the editor rules both apps use (document to draft, scans). The web Packet screen now calls it; the iPhone calls the same code in `engine.js`. 117 golden cases cover it.
  - `EleveUI`: `Ev.swift` (palette, themes, spacing, type), `EvComponents.swift` (icons, tags, buttons, toast, tab bar, theme cards), `EvShell.swift` (top bar, alert, Theme screen, the frame).
  - Debug builds open the new shell by default (`-classic` for the old screens, which the journey tests use); the `NextTour` UI test screenshots it in all seven themes.
- **I2, screens (in progress):** Opportunities and Library, then Resume and Letter (editing, Replace, drag, scan, share sheet).
  - **I2a, Opportunities (built):** paste with the 40-character rule and the duplicate check, the saved list with source, date and scan scores, Remove with Undo, and the Opportunity screen (what you'll do, asks with In your library / Partly / Not in, the posting, What Elevé found). What both apps show comes from `src/app-state/opportunity.ts`; the web's Jobs screen now uses it too. 129 golden cases.
  - **I2b, Library (built):** filters, every section, each item's menu as a sheet, inline editing and adding, the forms, JSON import with its preview, skills, and a new "Your data" section on both apps: Save a backup, Restore from a backup, Erase everything (behind a confirmation). The rules are in `src/app-state/library.ts`, which the web Library now uses too. 169 golden cases.
  - Fixed on the web while testing: a long menu (many roles to move a line to) opened partly above the window; it now stays inside and scrolls.
  - **I2c, Resume and Letter (built):** the white document with the scan card above it; tap a line or paragraph for its menu (Edit, Replace from library, Move up and down, Move to another role, Remove) as a sheet; Replace shows the library's wordings in a sheet and previews the pick on the page; press and hold to drag a line to another place or role; Undo on every change; Run ATS scan, line notes, Re-scan and the checks; Share as PDF, Word or text through the share sheet. What each choice does and says, what's saved, the scan card's words and what a file contains come from `src/app-state/documents.ts` (and `src/ui/doc-menu.ts`), which the web Resume and Cover letter screens now use too. 301 golden cases.
- **I3, owner (built):** the gear at the top right opens Settings (Sign in, Theme, Erase everything; Theme is no longer a tab). Sign in: set up a sign-in on the phone or sign in, add a Claude API key, load the models it can use and choose one, save the key for next time or keep it until sign-out. The sign-in record is the web's (same fields, PBKDF2-SHA256 with 310,000 rounds and AES-GCM-256; a Swift test opens one the web sealed), kept in the Keychain on this device only and never in an export or backup. Review with Claude is on the Resume and Cover letter scan card once signed in with a key and a model; requests go from the phone straight to Anthropic with the posting and the document's lines only. What is sent, how the reply is read, every failure message and how notes and suggestions show on the page come from `src/app-state/review.ts`, which the web now uses too. 338 golden cases.
- **I4, testing and polish (done):** UI journeys, VoiceOver, Dynamic Type, iPad, side by side with the web.
  - **iPad and wide windows:** at regular width the four screens move into the top bar beside the wordmark (the web's tabs above 48rem), the floating tab bar goes, and the page is a centred column the width of the web's document (820pt). At the accessibility text sizes the floating bar comes back, since the four names no longer fit in the top bar.
  - **VoiceOver:** the wordmark is a real button (Opens your opportunities), the top tabs say which is selected, and the decorative chevrons and the theme check mark are hidden.
  - **New UI tests in `NextTour`:** `testKeepsWorkAndErases` checks that a pasted posting survives a relaunch and that Erase everything in Settings clears it. Run on an iPad simulator, the existing tests screenshot the iPad layout.
  - **Sign-in on a real phone:** Return moves from Email to Passphrase to Passphrase again, then submits. `testSettingsAndSignIn` types with the keyboard's keys and Return, since XCUITest can't see a SwiftUI SecureField's focus on a device, and launches with `-noAutofill` so iOS doesn't offer a strong password. Every `NextTour` test has passed on an iPhone.
  - **Not yet checked:** the iPad layout hasn't been run on an iPad or iPad simulator; web screenshots at iPad size are the reference for when it is.
- **I5, cutover (done; Xcode build and every `NextTour` test passed):** the new design becomes the app, then the old screens go.
  - **I5a, new design by default (Xcode build passed):** release builds (TestFlight and the App Store) open the new design, with the same saved data. The starting screen and the screen shown if saved data can't be read use the chosen theme. Text stays capped at Accessibility 3 (Accessibility XL), the largest size the new design was checked at. The accessibility UI tests (`testAccessibilityAudit`, `testDynamicType`) are removed at the owner's request: they took too long to run.
  - **I5b, the old screens removed:** `HomeView`, `PacketScreen`, `PacketEditors`, `PacketModel`, `PacketFiles`, the old `LibraryScreen`, `ApplicationsScreen`, `Router` and their small helpers are gone from `ios/Eleve`, with `JourneyTests`, `ReleaseTour`, the release-tour workflow and `-classic`. The app target now holds only the entry point, the launch and load-failed screens, and the file making (PDF, Word, text). The UI tests are `NextTour` (in `NextTour.swift`). Still in EleveKit: the old design's `Theme`, `Components` and the packet view models in EleveCore, which the new design partly builds on; removing what's left of them is a later cleanup.
  - **Fixed:** with `-nextTheme`, the app saved the theme while drawing and the launch screen watched it, so it redrew forever and the UI tests stuck on the launch screen. The option is now applied once at launch.
- **I7, old code removed (Xcode build passed):** see Cutover above.
- **I6, TestFlight release (in progress):** version 2.0.0, the first release with the new design. New App Store text and release notes in `ios/store/app-store.md`, with a release checklist; a `StoreShots` UI test that takes the App Store screenshots on a 6.9" iPhone and a 13" iPad simulator (the iPad run is also the first look at the iPad layout); `ios/README.md` describes the new app. Left to the owner: the screenshots, App Privacy (Review with Claude sends the posting and lines to Anthropic with the person's own key), and running the TestFlight workflow.


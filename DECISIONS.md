# Decisions

Product and architecture decisions for the new interface, newest first. "Open" means it needs the owner's call.

## 2026-12-17

- **Import a resume, not just JSON (owner's request), on the web and the iPhone:** the Library's Import button is a dropdown: "A resume (PDF or Word)" or "A career library file (JSON)". The resume is read on the device (pdf.js and mammoth on the web; PDFKit and the bundled Word reader on the iPhone), then `readResumeText` in `src/app-state/library.ts` shows the same preview as a JSON file before anything is saved, and imports the same way (as-is into an empty library, else merged). The resume reader now takes a sentence that lost its bullet mark (common in PDF and Word text) as a line, not a new role.

- **iPhone Settings (owner's request):** a gear at the top right of the bar opens Settings: **Sign in**, **Theme** and **Erase everything**. Theme is no longer a tab, so the tab bar has four tabs. "Owner" is now **Sign in** everywhere people see it (web included), because anyone can add their own Claude API key. Erase everything also removes the sign-in and API key, from Settings and from the Library alike. The web matches (owner's request): a gear at the right of the top bar, on every width, opens Settings (`#settings`), which leads to Sign in (`#signin`; the old `#admin` address still works) and Theme (`#theme`), each with a link back. The web's tab bar also drops Theme.
- **iPhone sign-in (I3):** the record is the web's, in the Keychain on this device only. "Remove the key from this browser" reads "Remove the sign-in and key from this phone" on iPhone, because that is what it does (on the web too).

- **iPhone tests run by hand, not on every PR** (owner's request: the macOS jobs slowed PRs down). CI/CD checks the web only; `ios-checks.yml` and the release tour run from the Actions tab, and TestFlight releases (`ios.yml`) still run the checks first.
- **iPhone Resume and Letter (I2c):** a tap opens a line's options, and press and hold starts a drag, using the system's drag and drop. The web on phones uses press and hold for both; on iPhone a tap is the expected way to open something, and the system drag gives the lift, haptics and auto-scroll for free. Up for the owner's review.
- **On iPhone, "Download" is "Share":** the scan card offers Share PDF, and Word or plain text, through the share sheet (Save to Files, Mail, Messages, AirDrop, Copy), as docs/IOS-PARITY.md section 3 item 4 recommended.
- **The iPhone app will match the web app** in look and behaviour (owner's request). Plan approved: I0 findings, I1 foundation, I2 screens, I3 owner, I4 testing. Downloads use the share sheet and the API key goes in the Keychain; otherwise the same.
- **I0 recommendations accepted in full** (IOS-PARITY section 7): backup and restore plus Erase everything on both apps; resume-file import stays out of both; the iPhone drops application status, "frozen as sent" and the fit and line-count tiles; Email and Copy stay in the share sheet; the owner screen opens with a long press on the wordmark; Open in Elevé uses a universal link.
- **One source for iPhone colours:** `Palettes.swift` is generated from the web's `tokens.css`, never edited by hand. Editor rules live in `src/app-state/editor.ts` and run on both apps.
- **Screen rules are shared code.** Each new screen keeps what it shows and what a choice does in `src/app-state/` (opportunity.ts, library.ts, editor.ts); the web and the iPhone only draw. Where the web links to its format guide, the iPhone names it in text for now.
- **I0 started before web Milestone 5's sign-off,** at the owner's request.
- **The web's editing rules will run on the iPhone as shared code** (document model, adapter, line notes and ATS checks bundled into `engine.js`), so the two act the same rather than being kept in step by hand. Proposed in I0.
- **Owner chose the recommended options** on the three Milestone 5 questions: interview stories imported for review, roles with no lines left out of the generated resume, and Remove (with Undo) on saved opportunities.
- **Milestone 4 approved** by the owner. Milestone 5 (testing and polish) started.
- **Downloads and Anthropic's SDK load when first used,** not with the page.
- **The storage alert offers a backup** (the same format as the current app's backup) when a save fails or another tab changed the data, as the architecture's error table planned.
- **Milestone 4 started** by the owner, after approving the Library and Opportunities screens.
- **An untouched resume follows the library.** The engine's pick is shown until your first change; from then the resume is saved with the opportunity and library edits only change what's offered to swap in.
- **Importing into a library that has content merges.** New lines are added, lines already there are skipped, nothing is overwritten, and undo restores the library as it was. No separate replace option, so an import can't wipe your edits.
- **Line notes are kept to what's worth acting on:** weak openings ("Helped", "Worked on", "Served as"), first person in the summary, blanks to fill, and required or preferred skills missing from the page. A line without a number is counted once in the page checks, not marked on every line, because a real library marked almost every line.
- **Owner screen, revised by the owner:** sign in first; then enter the API key and choose the model from a dropdown. The key can be saved in the browser for later visits.
- **The model dropdown is filled from Anthropic's model list for that key,** not a list built into the app, so it stays current and only offers models the key can use.
- **A saved key is encrypted with the passphrase** (as approved in the architecture). Not saved, it's kept in memory and forgotten on sign-out or when the tab closes.
- **Claude's suggestions use the existing flows:** notes on lines like the scan's, and its wording first under Replace. Accepting one changes this resume only, never the library.
- **The owner screen is built for real** after the owner approved the revised mockup.
- **One new dependency: Anthropic's official SDK** (`@anthropic-ai/sdk`), for the models list and the review, instead of hand-written requests. It runs in the browser with the owner's own key and gives typed errors for a bad key, a rate limit and no connection. This is an exception to "No new dependencies", limited to the owner's review.
- **Sign-in lasts for the tab.** Reloading or closing the tab signs out; the saved key needs the passphrase again.
- **The review sends the posting and the document's lines only,** never the library, contact details or the key's owner email. Claude's reply is read as JSON and only notes on lines that exist are kept.
- **No model is chosen by the app.** The owner picks one from Anthropic's list; the app names none.
- **No write debounce.** Edits save when committed (not on each keystroke), so each change is one IndexedDB write. The 300 ms debounce in the architecture isn't needed.

- **Milestone 3 architecture approved,** with option A for the admin sign-in: a local lock. The API key is encrypted on the device with the passphrase, and the browser calls Anthropic directly.
- **The Library and Opportunities screens are mocked up for approval before Milestone 4,** as the owner chose. Phones get five tabs.

- **Milestone 2 approved** by the owner.
- **Opportunities:** pasted, or opened from Borderless ("Open in Elevé"). Owner's answer to open question 1.
- **No public AI.** An email sign-in for the owner only unlocks a Claude API key field and a "Review with Claude" action. Owner's answer to open question 2. How the sign-in works is open (ARCHITECTURE.md, section 9).
- **Library setup:** by hand, or by importing the Elevé career content library JSON. Public directions and a JSON Schema will let others use the format. The owner's own file is not imported or copied into the repository. Owner's answer to open question 4.

- **Milestone 1 approved** by the owner.
- **Design system in `src/ui/`,** scoped under `.ev` and `data-theme`, so it never touches the old app's styles. The mockup uses it as-is; the real screens will too.
- **Open questions 3 (cover letter) and 5 (fit number) are settled by the approved mockup:** the cover letter is part of the flow, and the number shown is the ATS scan score.

- **The scan replaces "Download PDF" as the main action** on the resume and the letter. Download is offered with Re-scan once a scan has run. Owner's request.
- **The cover letter uses the resume's flow,** with paragraphs as the movable lines. Owner's request.
- **Themes replace the "Ink" direction:** seven owner-named themes, Night Shift by default. The documents stay white in every theme, because that is what gets sent.
- **Phone navigation is a floating bottom tab bar** (as in the owner's Nouri app); wide screens keep top tabs.

- **Rebuild the interface, keep the engine.** The engine (parsing, matching, scoring, ATS checks, library model, exports, storage) is tested and works; the problems were in the interface. Owner approved.
- **Build the new UI beside the old one,** at a new route, and remove the old routes only after the new screens replace them.
- **Mockup on fictional data** (Alex Rivera, Lumen Health), with no engine or storage, so the flow and interactions can be judged first.
- **Visual direction for the mockup: "Ink".** White paper, black with no hue, one teal that means "backed by your library" or "selected", hairline rules, Instrument Sans (already self-hosted, so no font is fetched from a third party). Up for review in Milestone 2.
- **No new dependencies.** Drag and drop, long press and menus are built on pointer events, so mouse, touch and keyboard share one model.
- **Touch model:** a swipe scrolls; press and hold lifts a line; release to see its options, or move to drag it. Desktop: click for options, press and move to drag.
- **Open:** nothing beyond the Library and Opportunities mockup review.

# Next

**iPhone I5a is built: the new design is the app.** Release builds now open the new design (debug builds too; `-classic` still opens the old screens for `ReleaseTour` until I5b removes them). Waiting on an Xcode build; then run `NextTour` once, including `testDynamicType`, since the new design now follows every text size up to Accessibility XXXL.

**Import a resume is built, on the web and the iPhone:** Library, Import, then "A resume (PDF or Word)" or "A career library file (JSON)". Waiting on an Xcode build; try it with your own resume on both.

**Web Settings gear is built** (same as the iPhone): the gear at the top right opens Settings with Sign in, Theme and Erase everything; Theme is no longer a tab or a top-bar link. Erase everything now also removes the sign-in and API key, from Settings and the Library.

**iPhone I3 is built (Xcode build passed).** Tap the gear at the top right for Settings (Sign in, Theme, Erase everything). Under **Sign in**: set up a sign-in, paste a Claude API key, Load models, choose one, Save. Then Review with Claude shows on the Resume and Cover letter scan cards; Claude's notes show under the lines and its wordings come first under Replace. New tests: `OwnerTests` in EleveCoreTests (opens a sign-in the web sealed) and `NextTour.testSettingsAndSignIn` (Settings, set up a sign-in, reach the key step, sign out, start over; no network).

**iPhone I2 is built (I2a, I2b and I2c approved by a passing build).** I2c adds the Resume and Cover letter screens on the same shared code as the web (`src/app-state/documents.ts`). Debug builds from Xcode open the new design (`-classic` for the old screens). iPhone tests no longer run on PRs (owner's choice): run them in Xcode, or the iOS checks workflow from the Actions tab. The `NextTour` tests now include `testResumeAndLetter` (paste, open the resume, scan, move a line, undo, the letter) and keep screenshots (artifact `ios-next-screenshots` when run from Actions).

**For the owner, on a real iPhone:** the feel of press-and-hold to drag a line (the system's drag, which lifts the line after a moment), Replace's sheet over the page, and Share PDF, Word and text (Save to Files, Mail, AirDrop). For I3: a real review with your key, and that a saved key is still there after closing the app and signing in again.

**Also open: web Milestone 5.** A pass on your phone (long press, tab bar, downloads in Safari), then sign-off.

**Milestone 5 (testing and polish) is in progress.** See ROADMAP.md for what's verified and fixed.

**Note for the owner:** a library already imported into `/next/` keeps its interview stories as they were. To apply the new rule, mark them Review in the Library, or start a fresh library and import again.

**Still to verify in Milestone 5:** a pass on a real iPhone and Android phone (touch, long press, the tab bar, downloads in Safari), and a final regression run. Then Milestone 5 goes to the owner for sign-off, and cutover gets its file-level plan.

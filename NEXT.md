# Next

**Cutover is built (waiting on your review of the pull request).** Once merged, eleve.cyclebyte.dev/app/ is the new app.

- **Check on the web after merging:** open eleve.cyclebyte.dev/app/ in the browser you used for `/next/` (saved data belongs to the site, so the PR preview starts empty). Your library and opportunities should be there, merged with anything the old app had saved. `/next/` now redirects to `/app/`. Borderless's Open in Elevé still lands on `/app/`.
- **Check on the iPhone (I7):** the old-design code is gone from EleveKit. Run `npm run ios:golden` (the golden cases changed), then an Xcode build, the EleveKit tests and `NextTour`.

**iPhone I6, TestFlight release, is ready for you:** version 2.0.0. Follow the release checklist in `ios/store/app-store.md`: take the screenshots with the `StoreShots` test (iPhone 17 Pro Max and iPad Pro 13-inch simulators), decide App Privacy, paste the new text into App Store Connect, then run iOS release (TestFlight) from the Actions tab.

**iPhone I5 is built: the new design is the app, and the old screens are gone.** Release and debug builds open the new design; `-classic`, the old screens and their UI tests (`JourneyTests`, `ReleaseTour`) are removed. Xcode build and every `NextTour` test passed.

**Import a resume is built, on the web and the iPhone:** Library, Import, then "A resume (PDF or Word)" or "A career library file (JSON)". Waiting on an Xcode build; try it with your own resume on both.

**Web Settings gear is built** (same as the iPhone): the gear at the top right opens Settings with Sign in, Theme and Erase everything; Theme is no longer a tab or a top-bar link. Erase everything now also removes the sign-in and API key, from Settings and the Library.

**iPhone I3 is built (Xcode build passed).** Tap the gear at the top right for Settings (Sign in, Theme, Erase everything). Under **Sign in**: set up a sign-in, paste a Claude API key, Load models, choose one, Save. Then Review with Claude shows on the Resume and Cover letter scan cards; Claude's notes show under the lines and its wordings come first under Replace. New tests: `OwnerTests` in EleveCoreTests (opens a sign-in the web sealed) and `NextTour.testSettingsAndSignIn` (Settings, set up a sign-in, reach the key step, sign out, start over; no network).

**iPhone I2 is built (I2a, I2b and I2c approved by a passing build).** I2c adds the Resume and Cover letter screens on the same shared code as the web (`src/app-state/documents.ts`). Debug builds from Xcode open the new design (`-classic` for the old screens). iPhone tests no longer run on PRs (owner's choice): run them in Xcode, or the iOS checks workflow from the Actions tab. The `NextTour` tests now include `testResumeAndLetter` (paste, open the resume, scan, move a line, undo, the letter) and keep screenshots (artifact `ios-next-screenshots` when run from Actions).

**For the owner, on a real iPhone:** the feel of press-and-hold to drag a line (the system's drag, which lifts the line after a moment), Replace's sheet over the page, and Share PDF, Word and text (Save to Files, Mail, AirDrop). For I3: a real review with your key, and that a saved key is still there after closing the app and signing in again.

**Also open: web Milestone 5.** A pass on your phone (long press, tab bar, downloads in Safari), then sign-off.

**Milestone 5 (testing and polish) is in progress.** See ROADMAP.md for what's verified and fixed.

**Note for the owner:** a library already imported into `/next/` keeps its interview stories as they were. To apply the new rule, mark them Review in the Library, or start a fresh library and import again.

**Still to verify in Milestone 5:** a pass on a real iPhone and Android phone (touch, long press, the tab bar, downloads in Safari), and a final regression run. Then Milestone 5 goes to the owner for sign-off, and cutover gets its file-level plan.

# Next

**iPhone I2 is built, waiting on the owner (I2a and I2b approved by a passing build).** I2c adds the Resume and Cover letter screens on the same shared code as the web (`src/app-state/documents.ts`). Debug builds from Xcode open the new design (`-classic` for the old screens). iPhone tests no longer run on PRs (owner's choice): run them in Xcode, or the iOS checks workflow from the Actions tab. The `NextTour` tests now include `testResumeAndLetter` (paste, open the resume, scan, move a line, undo, the letter) and keep screenshots (artifact `ios-next-screenshots` when run from Actions).

**For the owner, on a real iPhone:** the feel of press-and-hold to drag a line (the system's drag, which lifts the line after a moment), Replace's sheet over the page, and Share PDF, Word and text (Save to Files, Mail, AirDrop). Next after approval: I3, the owner screen.

**Also open: web Milestone 5.** A pass on your phone (long press, tab bar, downloads in Safari), then sign-off.

**Milestone 5 (testing and polish) is in progress.** See ROADMAP.md for what's verified and fixed.

**Note for the owner:** a library already imported into `/next/` keeps its interview stories as they were. To apply the new rule, mark them Review in the Library, or start a fresh library and import again.

**Still to verify in Milestone 5:** a pass on a real iPhone and Android phone (touch, long press, the tab bar, downloads in Safari), and a final regression run. Then Milestone 5 goes to the owner for sign-off, and cutover gets its file-level plan.

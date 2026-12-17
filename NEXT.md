# Next

**iPhone I1 (foundation) is built and waiting on CI.** The owner took every I0 recommendation. The new design runs behind the `-next` launch argument (Xcode: Product, Scheme, Edit Scheme, Run, Arguments; add `-next`, and optionally `-nextScreen theme` or `-nextTheme paper`). The shipped screens are unchanged until I2. Next: check the CI screenshots (artifact `ios-next-screenshots`), then I1 goes to the owner for approval. I2 does not start without it.

**Also open: web Milestone 5.** A pass on your phone (long press, tab bar, downloads in Safari), then sign-off.

**Milestone 5 (testing and polish) is in progress.** See ROADMAP.md for what's verified and fixed.

**Note for the owner:** a library already imported into `/next/` keeps its interview stories as they were. To apply the new rule, mark them Review in the Library, or start a fresh library and import again.

**Still to verify in Milestone 5:** a pass on a real iPhone and Android phone (touch, long press, the tab bar, downloads in Safari), and a final regression run. Then Milestone 5 goes to the owner for sign-off, and cutover gets its file-level plan.

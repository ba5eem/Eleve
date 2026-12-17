# Decisions

Product and architecture decisions for the new interface, newest first. "Open" means it needs the owner's call.

## 2026-12-17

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
- **Open:** how opportunities arrive; rules-only vs AI; first-time library setup. See [ROADMAP.md](ROADMAP.md), Milestone 0.

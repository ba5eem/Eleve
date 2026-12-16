# What we learned building Elevé (Dec 2026)

Written before a possible restart, so the next version keeps what worked and
avoids what didn't. About two weeks, 125 commits, 150+ issues and PRs, a web
app, an Expo app and then a native iPhone app.

## What the owner actually wanted (and didn't get)

1. **A resume builder you control, with help.** The owner wanted to pick
   roles from the career library, drag them onto the document, drag bullets
   in from the library, and click anywhere on the document to edit it by
   hand. What got built instead was an automatic generator: paste a posting,
   get a finished resume, then "tap a line for alternatives". It hides the
   library, and when the library is thin the result is nearly empty (a
   "Your Name" resume with no experience and a fit of 9), with no obvious
   way to build it up.
2. **A Match step that helps.** The Match page shows a formula, three lanes
   of requirements and skill chips. It explains the score but tells the user
   nothing they can act on. The owner called it "completely useless".
3. **A design the owner likes.** The "Tint" redesign (tinted tiles, stage
   rail, big numbers) was not what they wanted. Parts of the site still use
   the earlier style (for example the Add role dialog), so it looks
   inconsistent.
4. **Credit.** The site should say "Designed and built by cyclebyte".
5. **Marketing for the ATS scanner.** The free scanner is one of the
   strongest parts: free, no account, nothing uploaded, open source. It needs
   its own About page and should be marketed, not tucked into a footer.

## Process lessons

- **Agree on the core interaction before building.** The biggest cost was a
  mismatch at the start: "guided wizard", then "one-step generator", when
  the owner wanted a manual builder with drag and drop. Before writing code,
  sketch the main screen (static mockup or a clickable prototype) and get a
  yes on it.
- **Don't redesign halfway.** The app went through a five-step wizard, a
  one-touch redesign (M1 to M9) and a new visual design (Tint), while the
  iPhone app was being rebuilt twice (Expo, then SwiftUI). Each pivot
  multiplied the work and left the two styles side by side.
- **Web first, phone later.** Building a native iPhone app in parallel
  doubled every change before the web product was right. Get one surface
  loved first.
- **Show, don't describe.** Milestones were reported in text and tests.
  The owner judged the product from screenshots and clicking around, and that
  is where the problems showed. Every milestone should end with screenshots
  or a preview link that the owner reviews before the next one starts.
- **Smaller asks, checked sooner.** Big multi-milestone plans burned a lot of
  usage before the owner saw anything. Ship the smallest visible slice and
  check.

## What is worth keeping

- **The engine** (`src/lib/engine/`): job parsing, skills dictionary with
  aliases and families, evidence matching, transparent scoring,
  `explainChange`. Pure TypeScript, tested (148 Node tests), deterministic,
  no server. It can drive a manual builder just as well as a generator, for
  example to rank library bullets for a job while the user drags them in.
- **The ATS scanner** (`src/lib/ats-text.ts`, `src/lib/ats.ts`,
  `src/components/site/Scanner.tsx`): reads PDF and Word in the browser,
  scores readability, keywords, contact, sections, dates, length, numbers,
  verbs and weak phrases. Free, private, no account.
- **The career library model** (`career.ts`): roles, achievements with saved
  wordings, projects, skills, education. Keep facts once, reuse everywhere.
- **Principles**: nothing invented, nothing leaves the device, every score
  explains itself, free and open source.
- **Data safety**: backup and restore files, merge on restore, erase
  everything, IndexedDB with persistence.
- **Exports**: single-column, text-based PDF and Word that parse cleanly.

## If we start over

1. One screen first: the **manual builder**. The career library on one side,
   the resume document on the other. Drag a role onto the document, drag
   bullets into it, click any text to edit it. The job posting is optional;
   when one is pasted, library items are ranked and highlighted by fit, and
   the ATS score updates live.
2. Replace the Match page with help in context: next to each requirement the
   job asks for, show the library items that cover it, one click to add.
3. One visual design, used on every page and dialog from day one, agreed from
   a mockup first.
4. Public site: landing page, a full About page for the ATS scanner (free,
   no account, private, open source, what each check means), and "Designed
   and built by cyclebyte" in the footer.
5. iPhone app only after the web builder is right.

# Elevé design: Tint

One visual world for the app, the public site and the iPhone app. The tokens live in the `.tint` class in `src/app/globals.css`. The public site (`src/app/(site)/layout.tsx`) wraps its pages in it. The app itself uses the new design system in `src/ui/` (see docs/DESIGN.md); the iPhone app keeps the same tokens in `ios/EleveKit/Sources/EleveUI` (`Ev.swift` and `Palettes.swift`, generated from `src/ui/tokens.css`).

## Color

Each stage of an application has its own color. A tile is filled with its stage color and has no border or shadow.

| Stage | Token | Light | Used for |
|---|---|---|---|
| Posting | `--st-posting` | `#f6e7a8` butter | The job posting, and the site's last call to action |
| Match | `--st-match` | `#dcd8ee` lilac | The fit score |
| Resume | `--st-resume` | `#ffffff` paper | The resume, and "Shown" |
| Letter | `--st-letter` | `#cfe5f2` sky | The cover letter |
| Send | `--st-send` | `#fbd8c3` | Sending, and "Partly" |

- Page `--bg #f6f4ef`, ink `--text #1c1b19`, secondary text `--muted #56534d`, quiet surfaces `--sand #ebe7de`.
- Ink green `--accent #1f3a2e` is the steady action color. It is also the background of the site's Hire me block.
- Tangerine `--tangerine #e8622c` marks the one action that starts something: Generate in the app, and Start an application on the site. Text on tangerine is always ink, which gives 4.8:1. White on it would give only 3.4:1.
- Status uses `--good`, `--tangerine` and `--bad` for shown, partly and missing.
- Dark mode redefines every token. `.paper` keeps the light tokens in every theme, because the resume and letter are paper.

## Type

- Display: Bricolage Grotesque, weight 700, tracking -0.02em to -0.03em. The site's hero is `clamp(3rem, 8.4vw, 6rem)` with a line height of 0.92.
- Text: Instrument Sans. Numbers are tabular.
- Resume and letter paper use Helvetica or Arial, to match the exported files.
- Quiet labels (`.label-quiet`) are 12px, semibold and muted. They never sit above a heading as a kicker.

## Shape

- Tiles are 20px in the app and 28px for the site's large tiles. Buttons are 14px with a minimum height of 44px. Site navigation uses pills.
- Elevation appears once, on paper: `0 18px 40px -24px`. Nothing else has a shadow.

## Motion

- App: `tint-rise`, `tint-pop` and `tint-fade`, all 0.2 to 0.4s with ease-out.
- Site: one moment. The lines from the posting to the resume draw left to right with `clip-path` over 1.1s on `cubic-bezier(0.16, 1, 0.3, 1)`.
- Every animation stops under `prefers-reduced-motion`.

## The site

The landing page (`src/app/(site)/page.tsx`) shows its claim instead of describing it. `PacketDemo` sets the Platform Engineer posting beside the resume that Elevé builds from the sample profile, and draws a line from each requirement to the resume line that backs it.

The numbers and lines are the engine's real output. `tests/generate.test.ts` fails if they drift.

Below 1024px the picture stacks and draws no lines. The colored dots and screen-reader text carry each status instead.

Page order: hero and picture, the three lanes, the rest of the packet, Private, Scanner, Hire me, Questions, last call.

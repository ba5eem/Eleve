# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Job seekers applying to many roles, often from a phone or laptop between other things, who want each application tailored without rewriting their resume every time. Secondary audience on the public site: hiring managers and recruiters looking at the maker's work (the "Hire me" section).

## Product Purpose

Elevé turns a pasted job posting into a tailored resume and cover letter, drawn only from the user's own career library, in one step. The user can then edit it in place, send it (copy, PDF, Word, email, share), and keep a frozen copy of exactly what was sent. Success is a packet the user trusts enough to send within minutes, every time.

## Positioning

- Private and offline-first: everything stays on the device. No AI, backend, account, cloud sync, subscription or analytics.
- Never invents experience: the career library is the single source of truth; gaps are shown, not papered over.
- Transparent fit score from fixed, published rules, listing what is shown, partly shown and missing.
- Free and open source (https://github.com/ba5eem/Eleve).

## Operating Context

- App routes: /app/ (paste a job), /packet/ (stages Posting, Match, Resume, Letter, Send), /applications/ (status board with notes and timeline), /library/ (career library, backup and data).
- Public site: / (landing), /scan/ (free ATS scanner that reads a PDF or Word file in the browser), /privacy/.
- Installable PWA: works offline, accepts postings shared from other apps and opened as .txt, .pdf or .docx files.

## Capabilities and Constraints

- Paste a job, get a resume and letter immediately; no wizard.
- Tap any line or paragraph to swap in another from the library, reword, move or remove; undo; score updates with reasons.
- A URL is kept for reference only; pages are never fetched.
- Statuses: saved, applied, interviewing, offer, rejected, withdrawn.
- Exports: PDF and Word (single-column, text-based), copy, email, share.
- Data protection: backup and restore file, automatic copies before big changes, storage persistence request, erase everything.
- iPhone app: on the way (SwiftUI, runs the same TypeScript engine). Not released yet.

## Brand Commitments

- Name: Elevé ("elevated" in French). App icon is the single letter "é".
- Voice: plain, direct, honest about limits; no hype.
- The maker's "Hire me" section, project links and contact come from src/lib/maker.ts and stay on the site.

## Evidence on Hand

- The working app itself, with a fictional sample profile (Alex Rivera) in src/lib/engine/samples.ts usable as labeled demonstration data.
- No testimonials, user counts, press or benchmarks exist. Do not invent any.

## Product Principles

1. The user's own experience, never invented.
2. Nothing leaves the device unless the user sends it.
3. One step from posting to packet; editing happens on the document itself.
4. Every score explains itself.

## Accessibility & Inclusion

WCAG AA contrast in light and dark themes; full keyboard use; reduced motion respected; works at 320px wide. axe runs in e2e.

# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Job seekers applying to many roles, often from a phone or laptop between other things, who want each application tailored without rewriting their resume every time. Secondary audience on the public site: hiring managers and recruiters looking at the maker's work (the "Hire me" section).

## Product Purpose

Elevé turns a pasted job posting into a tailored resume and cover letter, drawn only from the user's own career library, in one step. The user can then edit it in place, scan it the way an applicant tracking system would, and download or share it. Success is a packet the user trusts enough to send within minutes, every time.

## Positioning

- Private and offline-first: everything stays on the device. No backend, account, cloud sync, subscription or analytics.
- AI only when the user asks: Review with Claude is off until they add their own Anthropic API key, and sends only the posting and the page being reviewed, straight to Anthropic.
- Never invents experience: the career library is the single source of truth; gaps are shown, not papered over.
- Transparent: each ask is marked in the library, partly or not in the library, and the ATS scan's score comes from fixed, published rules.
- Free and open source (https://github.com/ba5eem/Eleve).

## Operating Context

- App: one route, /app/, with Opportunities (paste a posting, saved ones), Resume, Cover letter, Library (career library, backup and data) and Settings (sign-in for Review with Claude, theme, Erase everything). Old addresses redirect to it.
- Public site: / (landing), /scan/ (free ATS scanner that reads a PDF or Word file in the browser), /privacy/.
- Installable PWA: works offline, accepts postings shared from other apps and opened as .txt, .pdf or .docx files.

## Capabilities and Constraints

- Paste a job, get a resume and letter immediately; no wizard.
- Tap any line or paragraph to swap in another from the library, reword, move or remove; undo; re-scan for a new score and notes.
- A URL is kept for reference only; pages are never fetched.
- A misread title, company or link can be corrected.
- Lines read from a resume or cover letter (PDF or Word, on the device) wait as Needs review; only items marked Ready are used.
- Exports: PDF, Word (single-column, text-based) and plain text; the share sheet on iPhone.
- Data protection: backup and restore file, undo for library changes and restores, storage persistence request, erase everything.
- iPhone app: on the way (SwiftUI, runs the same TypeScript engine). Not released yet.

## Brand Commitments

- Name: Elevé ("elevated" in French). App icon is the single letter "é", in Night Shift's blue on its page colour, the same for every theme and on the iPhone.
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

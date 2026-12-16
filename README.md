<div align="center">

<img src="public/icon.svg" width="72" alt="Elevé logo" />

# Elevé

**Found a job you want? Show them it fits.**

Paste a job description, discover the experience you already have that fits,<br/>
answer a few questions about the gaps, and finish with a targeted, ATS-friendly resume.

[![CI/CD](https://github.com/ba5eem/Eleve/actions/workflows/ci-cd.yml/badge.svg)](https://github.com/ba5eem/Eleve/actions/workflows/ci-cd.yml)
![Free](https://img.shields.io/badge/price-free%20forever-16a34a)
![No ads](https://img.shields.io/badge/ads-none-16a34a)
![No in-app purchases](https://img.shields.io/badge/in--app%20purchases-none-16a34a)
![No data collected](https://img.shields.io/badge/data%20collected-none-16a34a)
![No account](https://img.shields.io/badge/account-not%20needed-16a34a)
![License: MIT](https://img.shields.io/badge/license-MIT-blue)

**[Open the app](https://eleve.cyclebyte.dev/app/)** · **[Free ATS scanner](https://eleve.cyclebyte.dev/scan/)** · **[Website](https://eleve.cyclebyte.dev/)** · **[Privacy](https://eleve.cyclebyte.dev/privacy/)** · **[Engineering notes](docs/ENGINEERING.md)**

<br/>

<img src="docs/screenshots/landing.png" alt="Elevé landing page" width="100%" />

</div>

<br/>

*Elevé* is French for "elevated". It is a guided job-application flow rather than a resume editor: you start from the job, and Elevé helps you show the experience you already have that fits it. Your career history is kept once, in a reusable library, so every application starts further ahead than the last.

All screenshots use a fictional sample profile.

## The journey

### Paste a job
One screen, one box: paste the posting and press Generate. There is no wizard. First-time users can import a resume or add a role by hand, and a short checklist shows what helps next.

<img src="docs/screenshots/home.png" alt="Paste a job description on the New screen" width="100%" />

The packet opens straight away in five stages, with the fit score, resume shape and send buttons always beside it.

<table>
<tr>
<td width="50%" valign="top">

### 01 · Posting
What they asked for: role, company, level and years, then requirements sorted into required, nice to have and what you'd do, plus the keywords.

<img src="docs/screenshots/step-posting.png" alt="Stage 1: what the posting asks for" />

</td>
<td width="50%" valign="top">

### 02 · Match
The fit score with its formula in full, and every requirement listed as shown, partly shown or missing, with the reason. Gaps are listed, never papered over.

<img src="docs/screenshots/step-match.png" alt="Stage 2: shown, partly and missing requirements" />

</td>
</tr>
<tr>
<td width="50%" valign="top">

### 03 · Resume
Your lines, ranked for this job. Edit on the document itself: tap any line to swap in another from the same role, reword, hide or move it, with undo.

<img src="docs/screenshots/step-resume.png" alt="Stage 3: the tailored resume, editable in place" />

</td>
<td width="50%" valign="top">

### 04 · Letter
A cover letter built from your own paragraphs and resume lines. Labels show where each paragraph came from; they aren't in the files.

<img src="docs/screenshots/step-letter.png" alt="Stage 4: the cover letter with source labels" />

</td>
</tr>
</table>

### 05 · Send
Download both PDFs, Word files, open an email with the letter as the message, or copy either one. Once it's out, save it with the exact files you sent.

<img src="docs/screenshots/step-send.png" alt="Stage 5: send as PDF, Word, email or copy" width="100%" />

<table>
<tr>
<td width="50%" valign="top">

### Library
Everything a packet can use: contact details, roles and their lines, projects, skills, education, headlines and letter paragraphs. Write each thing once; Elevé picks what fits each job and never adds what isn't there.

<img src="docs/screenshots/library.png" alt="Career library" />

</td>
<td width="50%" valign="top">

### Applications
Every job you've saved or sent, frozen exactly as it went out, on a board by status (Saved, Applied, Interviewing, Offer, Rejected, Withdrawn) with search and notes.

<img src="docs/screenshots/applications.png" alt="Applications board" />

</td>
</tr>
</table>

### On iPhone
A native SwiftUI app runs the same engine (in JavaScriptCore) and the same five steps, with PDF, Word and text sharing through the iOS share sheet. It imports PDF and Word resumes on the device and supports large text, dark mode, VoiceOver and iPad.

<p align="center">
  <img src="docs/screenshots/iphone-matches.png" alt="iPhone app: matches" width="30%" />
  &nbsp;
  <img src="docs/screenshots/iphone-story.png" alt="iPhone app: build your story" width="30%" />
  &nbsp;
  <img src="docs/screenshots/iphone-review.png" alt="iPhone app: review and export" width="30%" />
</p>

### ATS scanner
Already have a resume file? Drop in a PDF or Word resume and a posting to see a score and suggested fixes. The file is read in your browser and never uploaded. [Try it](https://eleve.cyclebyte.dev/scan/).

<img src="docs/screenshots/scanner.png" alt="Free ATS scanner" width="100%" />

## Scores you can read

Elevé reports two numbers and explains both.

- **Job alignment** = 65% requirement coverage + 35% evidence-backed keywords. A skill shown in your experience counts fully; one that only appears in your skills list counts for less.
- **Resume readiness** = formatting and parsing + content quality (quantified results, action verbs, weak phrases, structure).

Every change says why the score moved. Repeating a keyword never adds points, and heavy repetition triggers a warning. The score never blocks export. These are estimates from fixed rules, not a prediction of how any employer will rank you. The full method is in [the engineering notes](docs/ENGINEERING.md#6-scoring-scorets).

## Free. Private. No catch.

|  |  |
| --- | --- |
| 💸 **Free forever** | Every feature, on the web and on iPhone. No trial, no premium tier. |
| 🚫 **No ads, no in-app purchases** | Nothing to upsell. Free is a core feature, not a launch promo. |
| 🔒 **Stays on your device** | Your library and applications live in your browser (IndexedDB) or on your iPhone. Back up or export any time. |
| 🚫 **No data collected** | No account, analytics, cookies or trackers. A strict Content-Security-Policy stops the site from talking to any other domain. |
| 🧠 **No AI service** | Matching and scoring are deterministic rules running locally. |
| ✈️ **Works offline** | Install it to your home screen as a PWA. After one visit every page works without a connection. |

## How it works

```mermaid
flowchart LR
  P[Job posting] --> J[parseJob<br/>requirements, skills,<br/>years, education]
  L[(Career library)] --> M[matchCareer<br/>evidence per requirement]
  J --> M
  M --> S[Story questions<br/>pick · write · skip]
  S --> L
  S --> D[buildDraft<br/>tailored copy with sourceIds]
  D --> C[scoreResume<br/>alignment + readiness<br/>explainChange]
  C --> X[Export PDF / Word<br/>save version]
```

Everything runs client-side in TypeScript. There is no backend, so the site is plain static files. See **[docs/ENGINEERING.md](docs/ENGINEERING.md)** for parsing, matching strengths, the scoring formula, the data model, migration from earlier versions and the test plan.

## Tech stack

| Layer | Tools |
| --- | --- |
| Web app | Next.js 16 (App Router, static export), React 19, TypeScript, Tailwind CSS 4 |
| Engine | Pure TypeScript shared by web and iPhone: job parsing, skill aliases and families, evidence matching, scoring |
| State and storage | Zustand store factories with injected storage (IndexedDB) on the web; JSON files changed through the same engine functions on iPhone |
| Documents | jsPDF (PDF, with DejaVu Sans embedded for text beyond Western European; the browser's print-to-PDF for scripts such as Chinese or Arabic), docx (Word), pdf.js and mammoth (reading PDF and Word) |
| iPhone | SwiftUI, the engine bundled with esbuild and run in JavaScriptCore, PDFKit, TestFlight uploads from GitHub Actions |
| Testing | node:test unit tests, Playwright browser journeys |
| Hosting and CI/CD | Azure Static Web Apps, GitHub Actions (type-check, unit tests, build, browser journeys, iPhone engine and UI journeys, deploy, PR previews) |

### Code map

| Path | What it does |
| --- | --- |
| `src/lib/engine/` | The engine: `job.ts`, `match.ts`, `score.ts`, `application.ts`, `flow.ts`, `career.ts`, `import.ts`, `migrate.ts` |
| `src/lib/skills-dictionary.ts` | Known skills, aliases and families. Add your own here. |
| `src/lib/state/` | Store factories and the `useFlow` hook for the web |
| `src/lib/ats.ts`, `src/lib/ats-text.ts` | Format and content checks, and the text-based scanner |
| `src/lib/export/` | PDF, DOCX, Markdown and plain text, loaded on demand |
| `src/components/app/` | Web UI: home, the five steps, career library, applications |
| `ios/` | Native iPhone app: `Eleve/` screens, `EleveKit/` engine bridge, storage and UI kit |
| `tests/`, `tests/e2e/` | Unit tests and browser journeys |

## Run it locally

```bash
npm install
npm run dev        # http://localhost:3000
npm test           # unit tests for the engine
npm run lint       # type-check
npm run build      # static site in ./out
npm start          # serve ./out locally
npm run e2e        # browser journeys against ./out (needs Playwright + Chromium)
npm run screenshots # regenerate docs/screenshots from ./out
```

Requires Node.js 22+. The iPhone app lives in [`ios/`](ios/README.md) (Xcode on a Mac), with its own setup and TestFlight steps.

## Deploy

`npm run build` writes a fully static site to `out/`. Upload it anywhere.

### Azure Static Web Apps (CI/CD included)

`.github/workflows/ci-cd.yml` type-checks, runs unit tests, builds, and runs the browser journeys on every push and pull request, deploys `main` to production, and creates a preview URL for each pull request (removed when it closes).

1. In the Azure portal, create a **Static Web App** (Free plan). For **Deployment source** choose **Other**, so Azure doesn't add a workflow of its own.
2. Open the app, choose **Manage deployment token**, and copy the token.
3. In this GitHub repo, go to **Settings → Secrets and variables → Actions** and add a secret named `AZURE_STATIC_WEB_APPS_API_TOKEN` with that token.
4. Push to `main` (or re-run the workflow). The site URL is shown on the Static Web App's overview page.

Until the secret exists, the workflow still builds and tests but skips deployment. `public/staticwebapp.config.json` sets the 404 page, security headers and long-lived caching for hashed assets.

### Other hosts

- **GitHub Pages:** build with `NEXT_PUBLIC_BASE_PATH=/<repo-name> npm run build` and publish `out/` (add an empty `out/.nojekyll`).
- **Vercel, Netlify, Cloudflare Pages:** build command `npm run build`, output directory `out`.

## Privacy

Nothing is uploaded and nothing is collected. Your career library and applications stay in your browser's IndexedDB (database `eleve`) or in the iPhone app's storage until you export or share them. Share links keep the data after the `#`, which browsers don't send to the host. Clearing site data deletes them, so use **Download backup** in the career library now and then. Full details are in the [privacy policy](https://eleve.cyclebyte.dev/privacy/).

## Who made it

Elevé was designed and directed by **Baseem**, a cloud and full-stack engineer who is open to remote roles worldwide. Baseem set the product vision, features, design and priorities and reviewed the work. The code was written with Claude.

[LinkedIn](https://www.linkedin.com/in/bmissaghi/) · [GitHub](https://github.com/ba5eem) · [CycleByte](https://cyclebyte.dev)

<img src="docs/screenshots/hire-me.png" alt="Hire me section on the Elevé website" width="100%" />

## License

MIT

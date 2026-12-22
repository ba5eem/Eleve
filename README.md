<div align="center">

<img src="public/icon.svg" width="72" alt="Elevé logo" />

# Elevé

**Found a job you want? Show them it fits.**

Paste a job posting and get a resume and cover letter built from your own experience,<br/>
change any line right on the page, then scan it the way an applicant tracking system would.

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

*Elevé* is French for "elevated". You start from the job, and Elevé finds the experience you already have that answers it. Your career history is kept once, in a library, so every application starts further ahead than the last.

All screenshots use a fictional sample profile.

## How it goes

### 1 · Paste a posting
Elevé reads the title, the company and what they're looking for, and marks each ask: in your library, partly, or not in your library. If it misreads the title or company, correct them. The original posting is kept.

<img src="docs/screenshots/opportunity.png" alt="An opportunity: what the posting asks for, and which asks the library backs" width="100%" />

### 2 · Change the resume on the page
The resume is already there, made of the lines from your library that answer the posting, closest first. Press a line to edit it, replace it with another of yours, move it or remove it, always with Undo. Nothing is ever added that you didn't write.

<img src="docs/screenshots/resume.png" alt="The resume with its ATS scan: a score and the lines worth changing" width="100%" />

### 3 · Scan it, then send it
The ATS scan reads the page the way hiring software does and marks the lines worth changing. The cover letter works the same way. Download either as PDF, Word or plain text.

<table>
<tr>
<td width="50%" valign="top">

### Cover letter
Written from the same library and edited the same way, with a scan of its own.

<img src="docs/screenshots/letter.png" alt="The cover letter with its scan" />

</td>
<td width="50%" valign="top">

### Career library
Roles, lines, projects, summaries, skills and education, kept once. Import a resume or a cover letter (PDF or Word), or a [library file](docs/LIBRARY-FORMAT.md). What's read from one waits as Needs review until you've checked it; only items marked Ready are used.

<img src="docs/screenshots/library.png" alt="Career library" />

</td>
</tr>
</table>

### On iPhone
A native SwiftUI app with the same screens, running the same engine (in JavaScriptCore), on its way to the App Store. It shares PDF, Word and text through the iOS share sheet, imports PDF and Word resumes on the device, and supports large text, VoiceOver and iPad.

<p align="center">
  <img src="ios/store/screenshots/iphone-6.9/1-opportunity.png" alt="iPhone app: an opportunity" width="30%" />
  &nbsp;
  <img src="ios/store/screenshots/iphone-6.9/2-resume.png" alt="iPhone app: the resume, scanned" width="30%" />
  &nbsp;
  <img src="ios/store/screenshots/iphone-6.9/4-library.png" alt="iPhone app: the library" width="30%" />
</p>

### ATS scanner
Already have a resume file? Drop in a PDF or Word resume and a posting to see a score and suggested fixes. The file is read in your browser and never uploaded. [Try it](https://eleve.cyclebyte.dev/scan/).

### Review with Claude (optional)
Off until you add your own Anthropic API key in Settings. Then Claude can read the resume or letter against the posting and leave notes and wordings to pick from.

## Scores you can read

Each page has one score out of 100, from fixed rules, and the scan lists every check behind it.

- **Resume:** whether the text comes through cleanly, the sections and contact details a parser expects, how many of the posting's keywords are on the page, results with numbers, and wording.
- **Cover letter:** its opening, whether it names the company, results with numbers, length, and blanks left to fill.

A changed line is marked until you scan again. The score never blocks a download. These are estimates, not a prediction of how any employer will rank you. More in [the engineering notes](docs/ENGINEERING.md#6-scoring).

## Free. Private. No catch.

|  |  |
| --- | --- |
| 💸 **Free forever** | Every feature, on the web and on iPhone. No trial, no premium tier. |
| 🚫 **No ads, no in-app purchases** | Nothing to upsell. Free is a core feature, not a launch promo. |
| 🔒 **Stays on your device** | Your library and applications live in your browser (IndexedDB) or on your iPhone. Back up or export any time. |
| 🚫 **No data collected** | No account, analytics, cookies or trackers. A strict Content-Security-Policy lets the site talk to one other domain, Anthropic's API, and only Review with Claude uses it. |
| 🧠 **AI only if you ask** | Reading postings, choosing lines and scanning are fixed rules running on your device. Review with Claude is optional: it uses your own API key and sends the posting and the page you're reviewing straight to Anthropic. |
| ✈️ **Works offline** | Install it to your home screen as a PWA. After one visit every page works without a connection. |

## How it works

```mermaid
flowchart LR
  P[Job posting] --> J[parseJob<br/>requirements, skills,<br/>years, education]
  L[(Career library)] --> M[matchCareer<br/>evidence per requirement]
  J --> M
  M --> G[generate<br/>resume, letter and<br/>other wordings per line]
  G --> E[Edit on the page<br/>edit · replace · move · remove]
  E --> C[ATS scan<br/>score, checks, line notes]
  C --> E
  C --> X[Download PDF / Word / text]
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
| Hosting and CI/CD | Azure Static Web Apps, GitHub Actions (type-check, unit tests, build, browser journeys, deploy, PR previews; iPhone checks on demand) |

### Code map

| Path | What it does |
| --- | --- |
| `src/lib/engine/` | The engine: `job.ts`, `match.ts`, `score.ts`, `application.ts`, `generate.ts`, `career.ts`, `import.ts`, `migrate.ts` |
| `src/lib/skills-dictionary.ts` | Known skills, aliases and families. Add your own here. |
| `src/lib/state/`, `src/app-state/` | Store factories, and the screen state and editing rules both apps share |
| `src/lib/ats.ts`, `src/lib/ats-text.ts` | Format and content checks, and the text-based scanner |
| `src/lib/export/` | PDF, DOCX, Markdown and plain text, loaded on demand |
| `src/app/app/`, `src/ui/` | Web app (Opportunities, Library, Resume, Cover letter, Settings) and its design system |
| `ios/` | Native iPhone app: `Eleve/` screens, `EleveKit/` engine bridge, storage and UI kit |
| [`ats-scanner/`](ats-scanner/README.md) | A standalone rule-based résumé scanner (plain ES modules, O*NET data, its own site and 187 tests). Moved here from the Borderless repo; not yet wired into the app. Run it with `cd ats-scanner && npm ci && npm test`. |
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

Nothing is collected, and nothing is uploaded unless you turn on Review with Claude with your own key and ask for a review. Your career library and applications stay in your browser's IndexedDB (database `eleve`) or in the iPhone app's storage until you export or share them. Share links keep the data after the `#`, which browsers don't send to the host. **Erase everything**, in Settings, removes all of it from the device. Clearing site data does too, so use **Save a backup** in the Library now and then. Full details are in the [privacy policy](https://eleve.cyclebyte.dev/privacy/).

## Who made it

Elevé was designed and directed by **Baseem**, a cloud and full-stack engineer who is open to remote roles worldwide. Baseem set the product vision, features, design and priorities and reviewed the work. The code was written with Claude.

[LinkedIn](https://www.linkedin.com/in/bmissaghi/) · [GitHub](https://github.com/ba5eem) · [CycleByte](https://cyclebyte.dev)

<img src="docs/screenshots/hire-me.png" alt="Hire me section on the Elevé website" width="100%" />

## License

MIT

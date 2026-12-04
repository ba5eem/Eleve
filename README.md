<div align="center">

<img src="public/icon.svg" width="72" alt="Elevé logo" />

# Elevé

**Tailor every resume. Land more interviews.**

Match your resume to any job posting in seconds, see the keywords you're missing, drag them in,<br/>
check an ATS-style score, and download a clean PDF or Word file. All in your browser.

[![CI/CD](https://github.com/ba5eem/Eleve/actions/workflows/ci-cd.yml/badge.svg)](https://github.com/ba5eem/Eleve/actions/workflows/ci-cd.yml)
![Free](https://img.shields.io/badge/price-free%20forever-16a34a)
![No ads](https://img.shields.io/badge/ads-none-16a34a)
![No in-app purchases](https://img.shields.io/badge/in--app%20purchases-none-16a34a)
![No data collected](https://img.shields.io/badge/data%20collected-none-16a34a)
![License: MIT](https://img.shields.io/badge/license-MIT-blue)

**[Open the app](https://eleve.cyclebyte.dev/app/)** · **[Free ATS scanner](https://eleve.cyclebyte.dev/scan/)** · **[Website](https://eleve.cyclebyte.dev/)** · **[Privacy](https://eleve.cyclebyte.dev/privacy/)**

<br/>

<img src="docs/screenshots/landing.png" alt="Elevé landing page" width="100%" />

</div>

<br/>

*Elevé* is French for "elevated". Keep one master resume, spin off a tailored version for every application, and let the app show you exactly what each job posting is looking for.

## Free. Private. No catch.

|  |  |
| --- | --- |
| 💸 **Free forever** | Every feature, on the web and on iPhone. No trial, no premium tier. |
| 🚫 **No ads, no in-app purchases** | Nothing to upsell. Free is a core feature, not a launch promo. |
| 🔒 **No data collected** | No account, no analytics, no cookies, no trackers. A strict Content-Security-Policy stops the site from talking to any other domain. |
| 📱 **Yours, on your device** | Resumes live in your browser (IndexedDB) or on your iPhone. Export or back up any time. |
| ✈️ **Works offline** | Install it to your home screen as a PWA. |

## See it in action

### Job match: what the posting wants, and what you're missing
Paste a job posting and Elevé pulls out the keywords, weighs them by importance (required, mentioned, nice to have) and shows which ones your resume covers. Drag a missing keyword straight into your summary, a bullet or a skill group.

<img src="docs/screenshots/editor-match.png" alt="Job match tab with matched and missing keywords" width="100%" />

<table>
<tr>
<td width="50%" valign="top">

### ATS check
A 0–100 score with concrete fixes: keyword coverage, quantified results, action verbs, weak phrases, section headings, dates and more.

<img src="docs/screenshots/editor-ats.png" alt="ATS check with score and tips" />

</td>
<td width="50%" valign="top">

### Content library
Save summaries, bullets, headlines and skills over time. For each job they're ranked against the posting, so the best pieces are one click away.

<img src="docs/screenshots/editor-library.png" alt="Content library ranked against the job" />

</td>
</tr>
<tr>
<td width="50%" valign="top">

### Clean, ATS-friendly export
A single-column, text-based PDF (selectable text, no tables or images), plus Word, Markdown, plain text and JSON.

<img src="docs/screenshots/editor-preview.png" alt="Resume preview ready for PDF export" />

</td>
<td width="50%" valign="top">

### A version for every application
Master resume plus tailored copies, each with its own target job and live ATS and match scores.

<img src="docs/screenshots/dashboard.png" alt="Dashboard with resume versions" />

</td>
</tr>
</table>

### Free ATS scanner
Drop in any PDF or Word resume and a job posting to see your score, missing keywords and what to fix. The file is read in your browser and never uploaded. [Try it](https://eleve.cyclebyte.dev/scan/).

<img src="docs/screenshots/scanner.png" alt="ATS scanner results" width="100%" />

### On your phone
Fully responsive on the web, plus a native iPhone app built with Expo that shares the same engine.

<p align="center">
  <img src="docs/screenshots/iphone-landing.png" alt="Elevé on iPhone: landing page" width="32%" />
  &nbsp;&nbsp;
  <img src="docs/screenshots/iphone-match.png" alt="Elevé on iPhone: job match" width="32%" />
</p>

## All the features

- **Free ATS scanner** at `/scan/`. Upload a PDF, Word or text resume (parsed in the browser with pdf.js and mammoth, never uploaded), optionally paste a job posting, and get a score, missing keywords and fixes.

- **Multiple versions.** Master resume plus tailored copies, each with its own target job. Duplicate, rename, switch between versions, and see each one's ATS and match score on the dashboard.
- **Job matching.** Paste a job posting and keywords are extracted instantly, in the browser. A dictionary of ~170 skills with aliases (`k8s` → Kubernetes, `postgres` → PostgreSQL…) is combined with detection of unknown tool names. Keywords are weighted by where they appear (requirements > responsibilities > nice-to-have).
- **Drag-and-drop keywords.** Drag a missing keyword into your summary, any bullet (spacing is fixed automatically), or a skill group. Click a keyword to add it to skills. Drag skills to reorder them or move them between groups. Hide keywords that don't apply.
- **Content library.** Save summaries, headlines, bullets and skills as you write them (☆ buttons, "Save all from resume", or the Library page). In the editor's Library tab everything is ranked against the current job posting, so you can click *Use*/*Add* or drag the best pieces into your resume. Swapped-out summaries are saved automatically, so nothing you write is lost.
- **Quick tailor.** One click reorders skills and bullets by relevance, sets your headline to the job title, and adds any missing skills you tick, saved as a new version. It never invents experience.
- **ATS checker.** A 0–100 score with actionable tips: keyword coverage, keywords backed by experience (not just listed), job title in headline, contact info, summary length, quantified bullets, action verbs, weak phrases ("responsible for"), bullet length, standard sections, page length, odd characters, and consistent dates.
- **Fast export.** Text-based single-column PDF (selectable text, ATS friendly), Word `.docx`, plain text, Markdown, and JSON. Every dashboard card has a one-click PDF button.
- **Sharing.** A read-only share link that carries the resume *inside the URL fragment* (compressed, never sent to any server), native share sheet with the PDF attached on mobile, copy as plain text, and Email, LinkedIn, WhatsApp, Telegram and X buttons.
- **Backup and import.** Export all versions and your library to one JSON file and import them in another browser.
- Installable on phones and desktops (PWA) and works offline after the first visit.
- Dark mode, responsive layout, print stylesheet.

## How it works

```mermaid
flowchart LR
  P[Job posting] --> K[Keyword engine<br/>~170 skills + aliases<br/>importance weighting]
  R[Your resume] --> M[Match + ATS scoring]
  K --> M
  L[Content library] --> T[Rank snippets<br/>against the posting]
  K --> T
  M --> E[Fix it: drag keywords,<br/>quick tailor, reuse snippets]
  T --> E
  E --> X[Export PDF / Word<br/>or share a link]
```

Everything above runs client-side in TypeScript. There is no backend: the site is plain static files, so it loads instantly, works offline and costs almost nothing to host.

## Tech stack

| Layer | Tools |
| --- | --- |
| Web app | Next.js 16 (App Router, static export), React 19, TypeScript, Tailwind CSS 4 |
| State and storage | Zustand, persisted to IndexedDB (auto-migrates from older localStorage data) |
| Documents | jsPDF (PDF out), docx (Word out), pdf.js and mammoth (reading PDF and Word in the scanner) |
| Sharing | lz-string compressed share links in the URL fragment |
| iPhone | Expo SDK 58, React Native, expo-router, EAS Build and Submit |
| Hosting and CI/CD | Azure Static Web Apps, GitHub Actions (type-check, tests, build, deploy, PR previews) |

### Code map

| Path | What it does |
| --- | --- |
| `src/lib/skills-dictionary.ts` | Known skills and aliases. Add your own here. |
| `src/lib/keywords.ts` | Posting analysis (importance tagging, alias matching, unknown-term detection) and resume matching. |
| `src/lib/ats.ts` | ATS checks and scoring. Each check is self-contained and easy to tune. |
| `src/lib/snippets.ts`, `src/lib/library.ts` | Content library: harvesting, de-duplication, ranking against a posting, persisted store. |
| `src/lib/ats-text.ts`, `src/lib/extract-text.ts` | ATS scanner: text extraction from PDF/DOCX and text-based scoring. |
| `src/lib/tailor.ts` | Quick tailor: reordering and confirmed keyword insertion. |
| `src/lib/export/` | PDF (jsPDF), DOCX (docx), Markdown and plain text, loaded on demand. |
| `src/lib/share.ts` | Share links via lz-string in the URL fragment. |
| `src/lib/store.ts` | Zustand store persisted to IndexedDB (see `src/lib/idb-storage.ts`). |
| `src/components/` | Dashboard, editor, match and ATS panels, preview, menus. |


## Run it locally

```bash
npm install
npm run dev        # http://localhost:3000
npm test           # unit tests for the keyword and ATS engine
npm run lint       # type-check
npm run build      # static site in ./out
npm start          # serve ./out locally
```

Requires Node.js 22+. The iPhone app lives in [`mobile/`](mobile/README.md), with its own setup and App Store steps.

## Deploy

`npm run build` writes a fully static site to `out/`. Upload it anywhere.

### Azure Static Web Apps (CI/CD included)

`.github/workflows/ci-cd.yml` type-checks, tests and builds every push and pull request, deploys `main` to production, and creates a preview URL for each pull request (removed when it closes).

1. In the Azure portal, create a **Static Web App** (Free plan). For **Deployment source** choose **Other**, so Azure doesn't add a workflow of its own.
2. Open the app, choose **Manage deployment token**, and copy the token.
3. In this GitHub repo, go to **Settings → Secrets and variables → Actions** and add a secret named `AZURE_STATIC_WEB_APPS_API_TOKEN` with that token.
4. Push to `main` (or re-run the workflow). The site URL is shown on the Static Web App's overview page.

Until the secret exists, the workflow still builds and tests but skips deployment. `public/staticwebapp.config.json` sets the 404 page, security headers and long-lived caching for hashed assets.

### Other hosts

- **GitHub Pages:** build with `NEXT_PUBLIC_BASE_PATH=/<repo-name> npm run build` and publish `out/` (add an empty `out/.nojekyll`).
- **Vercel, Netlify, Cloudflare Pages:** build command `npm run build`, output directory `out`.

## Privacy

Nothing is uploaded and nothing is collected. Resumes stay in your browser's IndexedDB (database `eleve`) or in the iPhone app's storage until you export or share them. Share links keep the data after the `#`, which browsers don't send to the host. Clearing site data deletes your resumes, so use **Back up all** now and then. Full details are in the [privacy policy](https://eleve.cyclebyte.dev/privacy/).

## Who made it

Elevé was designed and directed by **Baseem**, a cloud and full-stack engineer who is open to remote roles worldwide. Baseem set the product vision, features, design and priorities and reviewed the work. The code was written with Claude.

[LinkedIn](https://www.linkedin.com/in/bmissaghi/) · [GitHub](https://github.com/ba5eem) · [CycleByte](https://cyclebyte.dev)

<img src="docs/screenshots/hire-me.png" alt="Hire me section on the Elevé website" width="100%" />

## License

MIT

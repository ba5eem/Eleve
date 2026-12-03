# Elevé

*Elevé* (French for "elevated") helps you tailor your resume to every job posting in minutes. Keep a master resume, spin off a version per application, see which keywords you're missing, drag them in, check an ATS-style score, and download a clean PDF or Word file.

**Free and private are core features:** no ads, no in-app purchases, no premium tier, no sign-up and no data collected, on the web or on iPhone. See the [privacy policy](https://eleve.cyclebyte.dev/privacy/).

It's a **client-only Next.js app**: there is no backend and no account. Resumes live in your browser's IndexedDB, and the build is plain static files you can host for free.

## Features

- **Landing page** at `/`, with the app at `/app/`.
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

## iPhone app

A native Expo / React Native app lives in [`mobile/`](mobile/README.md). It shares the same matching, ATS and library engine. CI type-checks it on every push, and the **iOS build (EAS)** workflow builds it in the cloud and submits it to TestFlight (no Mac required). The App Store setup steps are in [`mobile/README.md`](mobile/README.md).

## Quick start

```bash
npm install
npm run dev        # http://localhost:3000
npm test           # unit tests for the keyword and ATS engine
npm run lint       # type-check
npm run build      # static site in ./out
npm start          # serve ./out locally
```

Requires Node.js 22+.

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

## How it's built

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

Stack: Next.js 16 (App Router, `output: "export"`), React 19, TypeScript, Tailwind CSS 4, Zustand.

## Privacy

Nothing is uploaded. Resumes stay in your browser's IndexedDB (database `eleve`, keys `eleve:v1` for resumes and `eleve:library:v1` for the library; data from older versions in `localStorage` is moved over automatically) until you export or share them. Share links keep the data after the `#`, which browsers don't send to the host. Clearing site data deletes your resumes, so use **Back up all** now and then.

## License

MIT

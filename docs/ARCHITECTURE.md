# Elevé architecture: the new interface (Milestone 3)

This is a proposal for approval. Nothing here is built yet. It covers how the approved design (docs/DESIGN.md) connects to the existing engine and to real data. It is based on reading the repository: `src/lib/engine`, `src/lib/state`, `public/staticwebapp.config.json`, and Borderless's `web/eleve.js`.

## 1. Shape of the system

Elevé stays a static site with no server: Next.js `output: "export"` on Azure Static Web Apps. Everything runs in the browser.

```
Borderless ──"Open in Elevé" (URL fragment)──┐
Paste a posting ─────────────────────────────┤
                                             ▼
                               ┌──────────────────────────┐
  JSON import / manual entry ─►│  Career library (local)  │
                               └────────────┬─────────────┘
                                            ▼
             engine (pure TypeScript, in a Web Worker)
             parse job → match → generate resume + letter + alternatives
                                            ▼
             Application (one per opportunity, local)
             draft resume, draft letter, scans, versions
                                            ▼
             src/ui: Opportunity · Resume · Letter · Theme · Library
                                            ▼
             Export (PDF, Word, text)        Admin only: Claude review ──► api.anthropic.com
```

There are three layers, with one-way dependencies:

1. **Engine** (`src/lib/engine`): pure functions, no browser APIs. It already does what the design needs: `job.ts` parses postings, `match.ts` matches evidence, `generate.ts` builds the resume, letter and ranked alternatives, `edit.ts` edits a draft, `ats.ts`/`ats-text.ts` run the scan checks, `content-library.ts` imports the JSON library, and `incoming.ts` reads Borderless links. It is shared with the iPhone app and covered by 148 tests. The new interface changes none of its rules.
2. **State** (`src/lib/state` plus a new `src/app-state/`): stores that hold the library and the applications, save them to IndexedDB, and expose actions. Storage is injected, as it is today.
3. **Interface** (`src/ui` plus the new pages): the approved components. They never call the engine directly; they get data and actions from state.

## 2. Opportunities (job postings)

There are two ways in, both already supported by the engine:

- **Paste.** The Opportunity screen gets an empty state with one large text area: "Paste a job posting". `job.ts` parses it into title, company, requirements, skills and years. The user can correct the title and company.
- **Open in Elevé from Borderless.** Borderless opens `https://eleve.cyclebyte.dev/app/?title=…&url=…#title=…&company=…&url=…&jd=…`. The posting travels in the URL fragment, which browsers never send to a server. `fromLink()` reads it; the new app clears the fragment from the address bar right away (as the scanner does today) and creates the opportunity. The query string (`title`, `url`) is the fallback when there's no `jd`: the app shows the paste box with the title and link filled in.

Each opportunity becomes an **Application** (`engine/application.ts`): the original posting, the parsed job, the drafts, the scan history and the exported versions. Applications are listed under Opportunities, newest first. Borderless keeps working unchanged: the new app takes over `/app/` at cutover (section 11).

## 3. Career library

**Model:** the engine's `CareerLibrary`. It holds the profile, headlines, summaries, roles with achievements, projects, loose achievements (no employer), skills, credentials and cover letter paragraphs. Each achievement keeps its alternative wordings. Every item keeps its status.

**Two ways to build it:**

1. **By hand.** A new Library screen (not in the mockup yet; see the open questions). It lists roles and projects with their lines, and lets you add, edit, reword, retire or delete them. It uses the same click or long-press menu as the documents.
2. **JSON import.** The Library screen gets an Import button that accepts a file following the **Elevé career content library** format (`library_type: "eleve_career_content_library"`, `schema_version: "1.0.0"`). The engine's `libraryFromContentLibrary()` already reads every section of it. The app keeps the file's rules:
   - Only items with status `ready` are used to build a resume or letter. Items marked `review` or `planned` are imported, shown with their status and left out until the user marks them ready (`generate.ts` already does this).
   - An accomplishment with no `employment_id` is never attached to an employer automatically. It goes into Projects or stays unassigned until the user picks a role.
   - Wordings of one accomplishment are alternatives. A resume uses at most one, and the others appear under "Replace from library".
   - Cover letter openings with placeholders (for example `{company}`) must be filled before export. Download is blocked with a clear message until they are.
   - Before anything is saved, an import preview shows counts by section and status, plus anything that has no place in the library.

**For everyone else:** Milestone 4 publishes the format two ways:

- `docs/LIBRARY-FORMAT.md`: a plain guide with every section, field and status, a small fictional example, and a prompt people can give an AI assistant to turn their resume into the format;
- `public/schema/career-library-1.0.json`: a JSON Schema, so files can be validated before import.

The Import screen links to both. Only the structure goes into these documents; nothing from the owner's file is copied or imported.

## 4. Matching and relevance

This is unchanged: it is `match.ts` and `score.ts`. Each requirement in the posting is matched to library evidence (exact, similar, related, or listed only) with a reason. The Opportunity screen shows this per requirement ("In your library", "Partly", "Not in your library"), as in the mockup. Skills follow the file's qualification rules: a skill from a planned project or a bookmark never counts as experience.

## 5. Generation, sections and items

`generate()` runs in the existing Web Worker (`generate.worker.ts`), so the page never freezes. It returns:

- **The resume draft:** headline, summary, roles and projects with their chosen lines, skills and education;
- **The letter:** opening, body paragraphs and closing;
- **Alternatives:** for every role, project, headline, summary and letter part, ranked, with the reason for each match.

An adapter (`src/app-state/adapt.ts`) turns these into the design's `Doc` model and back:

| Engine | Design (`src/ui/doc.ts`) |
| --- | --- |
| `Draft.summary`, `Draft.skills` | `doc.singles` |
| `DraftRole` / `DraftProject` and their bullets | `Group` with `kind: "role" | "project"`, and its `Bullet`s |
| `Letter` blocks | one `Group` with `kind: "letter"` |
| `alternatives.pool[ownerId]`, `alternatives.letter[part]` | `Alts` keyed by line id, with source and fit |

**Line ids stay the library's ids,** so every line on the page traces back to the fact it came from. Nothing on the page is invented.

## 6. Editing, replacing, reordering

The design's `DocEditor` raises intents; state turns each one into an existing `edit.ts` operation on the application's draft:

| User action | Engine operation |
| --- | --- |
| Edit a line | `editBullet`, `editLetterBlock`, `setSummary` |
| Replace from library | `replaceBullet`, `replaceLetterBlock` |
| Remove | `removeBullet`, `removeLetterBlock` |
| Move up or down | `moveBullet`, `moveLetterBlock` |
| Drag to another role | **new** `moveBulletTo(draft, bulletId, toOwnerId, index)` (the one missing operation, with tests) |
| Undo | the engine's `pushUndo` stack, kept per document |

An edit that changes a line's wording is saved as a new wording of that achievement in the library (the engine's variants), so the next application can reuse it. The original is never overwritten.

## 7. The ATS scan

"Run ATS scan" calls the engine's `analyzeText(toPlainText(resume))` plus the posting's keywords. It's the same code the iPhone app's scan uses. The result is mapped to the design's `ScanResult`:

- the score and grade;
- the checks, with pass, worth-a-look or fix;
- per-line flags: weak opening verb, no number, missing required term, first person in the summary, and the letter checks.

Line-level flags come from the existing checks run on each line. Where a check doesn't exist yet (for example the letter's stock opening), it's added to the engine with tests, not to the interface. Each scan is saved with the application, so the score history is kept.

## 8. Persistence

- **Where:** IndexedDB, through the existing `idb-storage.ts` and store factories. There are two stores: the library, and applications (one record each).
- **When:** each change is saved straight away, debounced by 300ms, plus on `visibilitychange`/`pagehide`. There's no Save button.
- **Safety:** writes are whole records, versioned (`version: 2`, with the existing `migrate.ts`). If saving fails (quota or private mode), a quiet banner says changes won't be kept on this device and offers a backup download.
- **Backup:** the existing backup and restore (`backup.ts`), which the iPhone app restores from. Export and import live on the Library screen.

## 9. Claude review: admin only

You asked for a sign-in by email for you only. Once signed in, you can enter a Claude API key and have Claude review the resume. It's never public.

**Constraint:** the site has no server, so it can't send sign-in emails or keep a secret. Three ways to do this:

| | How it works | Cost and effort | What it protects |
| --- | --- | --- | --- |
| **A. Local admin lock** (recommended) | A hidden "Admin" entry (open `/app/#admin`) asks for your email and a passphrase. The passphrase encrypts your API key on this device (Web Crypto: PBKDF2 then AES-GCM); signing in decrypts it into memory for the session. The browser calls `api.anthropic.com` directly. | Free, no server, small | Your key is never stored in the clear and never leaves your device except to Anthropic. Other users never see the feature, and it's off unless your key is present. It isn't server-enforced, but there's nothing on a server to protect: the key is yours and stays on your device. |
| B. Sign in with GitHub | Azure Static Web Apps' built-in GitHub login, restricted by role to your account. The key is still kept on the device, as in A. | Free, a config change | Real login, but it's GitHub, not email, and it adds no protection for a key that's already on your device. |
| C. Email magic link | An Azure Function plus an email service sends the link; the key is kept server-side and calls go through the function. | A server, an email provider and secrets to manage, plus monthly cost | Server-enforced; the key never reaches the browser. This is the most work, and it breaks "no server". |

**Review flow (any option):** on the Resume or Letter screen, a "Review with Claude" action, shown only in admin mode:

- it sends the posting and the current document text, nothing else from the library;
- Claude returns comments per line in a fixed JSON shape (line id, issue, suggestion);
- these appear as flags, like the scan's, and you accept a suggestion with the same replace flow.

Suggested lines are marked "Suggested by Claude", and never become library facts unless you save them. The model ID is a setting. The site's Content Security Policy must allow `connect-src https://api.anthropic.com` for this, which is the one change to the security headers.

## 10. Security and privacy

- There is no account and no server for regular users, and no analytics. Postings, library and documents stay in the browser.
- Borderless's posting arrives in the URL fragment, which servers never see, and is cleared from the address bar once read.
- The JSON import is parsed locally, size-limited (5 MB) and type-checked field by field. Text is shown as text only (no HTML).
- The security headers stay as they are (strict CSP, no framing, no referrer), plus the single Anthropic exception above, for admin mode only.
- The API key is encrypted at rest (option A) and kept only in memory while signed in. Sign-out clears it. It never appears in exports or backups.

## 11. Loading and error states

| Moment | State |
| --- | --- |
| Generating | Skeleton of the document with "Choosing lines from your library…". The worker has a 15-second guard; if it fails, the work runs on the main thread (the existing fallback). |
| Empty library | The Resume screen explains that a library is needed and offers Import or Add by hand. Generation doesn't run. |
| Library thin for this job | A resume is still made. The Opportunity screen's "Not in your library" marks say what's missing. |
| Posting can't be parsed | The paste screen keeps the text, says what's missing (no requirements found) and lets you continue anyway. |
| Borderless link without a description | The paste box opens with the title and link filled in. |
| Import fails | The preview lists each problem by section and record, and nothing is saved. |
| Scan | The scanning state is in the design. A scan that throws shows "Couldn't scan this" with Try again. |
| Saving fails | A banner, plus a backup download. |
| Claude review | A spinner on the action, plus clear messages for a bad key (401), rate limits (429), being offline, and a reply that can't be read. Nothing on the page changes until you accept. |

## 12. Routes and cutover

- **Cutover (done, 2026-12-18):**
  - the new app is at `/app/`, the address Borderless already opens, on the main storage keys (`eleve:career:v2`, `eleve:applications:v2`);
  - what was saved at `/next/` while it was being built is merged in on first load, then its keys are removed;
  - the old `(app)` routes and components are removed. `/next/`, `/library/`, `/applications/`, `/packet/`, `/apply/` and `/edit/` redirect to the matching place in `/app/`; `/view/` (shared links) still works.
- The public site (`/`, `/scan`, `/privacy`) is outside this plan.
- **iPhone app:** it keeps using the same engine, and nothing in this plan changes it.

## 13. Order of work in Milestone 4

1. State layer and adapter (engine to `Doc`), with tests.
2. Opportunity: paste plus Open in Elevé.
3. Library: JSON import with preview, then manual entry. Publish the format guide and JSON Schema.
4. Resume screen on real data: generate, edit, replace, move, drag, undo, persistence.
5. The ATS scan on the engine.
6. Cover letter on real data.
7. Export (PDF, Word, text), with placeholder checks.
8. Admin mode and Claude review.

Each step ends with tests and a preview you can try.

# Elevé engineering notes

This document explains how Elevé works under the hood: the product model, the matching and scoring engine, data storage and migration, how the web and iPhone apps share code, and how it is tested. The code is the source of truth. This is the map.

## 1. Product model

Elevé is organised around one journey: *a person finds a job, pastes the description, and leaves with a targeted resume*. Everything else supports that journey.

```mermaid
flowchart LR
  H[Home<br/>paste a job] --> J[1 · Job<br/>what we understood]
  J --> M[2 · Matches<br/>evidence per requirement]
  M --> S[3 · Story<br/>questions about gaps]
  S --> R[4 · Refine<br/>section by section]
  R --> V[5 · Review<br/>export + save version]
  L[(Career library)] -.-> M
  S -. new examples .-> L
  V -. usage + summaries .-> L
```

Two kinds of data exist, and they are deliberately kept apart:

| | Career library | Application |
| --- | --- | --- |
| What it is | Canonical facts about the person: roles, achievements, projects, skills, education, certifications, summaries, headlines | One job: the original posting, the parsed job, decisions made in the flow, the tailored draft, score history, exported versions, status |
| Lifetime | Grows across every application | One per job |
| Wording | Original wording, plus saved *variants* per achievement | A tailored draft that points back to library items by id (`sourceIds`) |

Tailoring never overwrites a fact. A reworded bullet is a variant of the achievement it came from, so the next application can start from either.

### Principles that shaped the code

- **Nothing is invented.** The engine only selects, orders and words content the person supplied. Gap questions offer "pick an existing example", "write a new one" or "skip".
- **The score informs and never blocks.** Export is available at any score. Every change in score has a plain-language reason.
- **Keyword stuffing earns nothing.** Repeating a term does not add points. Above a threshold, it adds a warning.
- **Deterministic and local.** No model, no server, no network. The same input always gives the same result, and the rules are readable.

## 2. Code layout

```
src/lib/engine/        Pure TypeScript, no React, no browser APIs (runs in Node tests, web and iOS)
  text.ts              Tokenising, stemming, similarity, duplicate detection
  skills.ts            Skill lookup over the dictionary: aliases, families, skillsIn()
  career.ts            Career library types, factories, queries, merge and dedupe
  library-ops.ts       Library edits (add, update, remove, mark used, add wording)
  job.ts               Job parsing: title, company, requirements, years, education
  match.ts             Evidence matching between a job and a library
  score.ts             Transparent scoring of a resume against a job, and explainChange()
  application.ts       Application model, steps, draft building, story questions, section advice
  flow.ts              Flow transitions shared by web and iOS (confirm, reject, answer, export…)
  import.ts            Resume → library, and plain-text resume parsing
  migrate.ts           Legacy (v1) data → library + applications
  backup.ts            Reading backup files (v1 and v2) and merging restored applications
  samples.ts           Fictional sample profile (Alex Rivera) and sample postings, for tests and screenshots only (the apps start empty)
src/lib/state/         Store factories shared by web and iOS (storage is injected)
src/lib/skills-dictionary.ts  153 skills with aliases and kinds, grouped into 24 families
src/lib/ats.ts         Format and content checks reused by readiness scoring and the scanner
src/components/app/    Web UI for the flow, library and applications
ios/                   Native iPhone app (SwiftUI) running the same engine in JavaScriptCore (ios/README.md)
```

The engine imports with explicit `.ts` extensions so Node can run it directly with `--experimental-strip-types`, and esbuild (for the iPhone app) and Next.js can bundle the same files unchanged.

## 3. Job parsing (`job.ts`)

`parseJob(text)` returns a `JobProfile` with title, company, requirements, skills, years and education.

1. **Title and company.** Looks for "Title at Company" on the first line, then a short name line directly under the title, then labelled lines ("Company: …"), then a dash-separated fallback. The company name is filtered out of the keywords.
2. **Sections.** Headings are classified as required ("Requirements", "What we're looking for", "Must have"…), responsibility ("What you'll do") or preferred ("Nice to have", "Bonus"). Benefits and about-us sections are ignored. Intro lines before the first section are skipped unless they state years of experience.
3. **Requirements.** Each bullet becomes a `Requirement` with a stable id (a hash of its text), its kind, a category (skill, experience, education, certification, soft) and the skills it names. "4+ years" style phrases become `years`.

Weights by kind: required 3, responsibility 1.5, preferred 1 (`KIND_WEIGHT`).

## 4. Skills and text (`skills.ts`, `text.ts`)

- **Aliases.** `k8s` → Kubernetes, `postgres` → PostgreSQL, "automating deployments" → CI/CD. Matching respects symbol boundaries (`c++`, `node.js`) and skips aliases that are too ambiguous on their own. Longer aliases are matched first and masked so "GitHub Actions" doesn't also count as "Actions".
- **Families.** Skills belong to families (CI/CD tools, cloud providers, infrastructure as code, frontend frameworks…). A skill from the same family is *related* evidence, never a match. It shows up as "transferable".
- **Audience is not a skill.** "Partner with product managers" or "present to leadership" name who you work with, not what you do, so `withoutAudience()` drops those team skills from collaboration lines. "About us" and "Who we are" sections are skipped entirely.
- **Similarity.** Light stemming (`automated` and `automation` share a stem, and irregular verbs like `led`/`lead` and `built`/`build` are mapped), a stopword list that includes number words, and a token-overlap measure. Two achievements above `DUPLICATE_THRESHOLD` (0.72) are treated as possible duplicates.

## 5. Evidence matching (`match.ts`)

`matchCareer(job, library, { confirmed, rejected })` connects every requirement to items in the library and says why.

Evidence strength, strongest first:

| Strength | Meaning |
| --- | --- |
| exact | The item names the skill (via any alias), or the person confirmed it supports this requirement |
| similar | The item describes the same kind of work (shared meaningful words) |
| related | The item uses a skill from the same family |
| listed | The skill is only in the skills list, with no example behind it |

Coverage per requirement:

- **Skill requirements:** *strong* when at least half of the named skills have exact evidence (or the person confirmed an example), *partial* when there is any weaker evidence, otherwise a *gap*.
- **Education and certifications:** subject words are checked against the person's credentials, so a CS degree doesn't satisfy a nursing degree.
- **Experience requirements without named skills:** strong only on confirmed, exact or highly similar evidence.
- **Roles by title:** for requirements that ask for years "as a data analyst" or a "background in design", role titles that share the requirement's meaningful words count as evidence, and their years add up toward the number asked for.
- **Quantitative fields:** "a degree in a quantitative field" is met by subjects such as economics, statistics, maths, physics or engineering.
- **Years:** total experience merges overlapping role dates. If the person is short of the years asked for, strong coverage drops to partial. Years are only shown as evidence when there is other evidence.

Rejected evidence is excluded everywhere. The report also groups matching skills, related skills, missing skills, helpful experiences and projects, gaps, and items to clarify, which feed the Matches step.

## 6. Scoring (`score.ts`)

`scoreResume(resume, job)` scores the *actual resume text*, not the library, so it reflects what an employer would see.

```
alignment  = 0.65 × coverage + 0.35 × keywords
readiness  = 0.50 × format   + 0.50 × quality
```

- **Coverage.** Each requirement earns credit from 0 to 1. Per named skill: shown in experience or summary 1.0, only in the skills list 0.6, a related skill in content 0.4, otherwise 0. Requirements average their skills, except "X or Y" requirements, which take the best one. Requirements without skills use wording overlap. Credits are weighted by requirement kind.
- **Keywords.** Each job keyword counts fully when it appears in experience or summary, and half when it appears only in the skills list.
- **Format and quality** reuse the checks in `ats.ts`: contact details, structure and formatting count as format; quantified results, action verbs, weak phrases and bullet length count as quality.
- **Stuffing.** A keyword used more than 8 times (`STUFFING_THRESHOLD`) produces a warning. It never adds points.

Alignment and readiness are reported separately on purpose: a well-formatted resume for the wrong job should not look like a good fit, and a strong fit with formatting problems should say so.

`explainChange(before, after)` compares two breakdowns and returns reasons such as "Now supports 'Experience with CI/CD pipelines'" or "Azure added to your skills". The UI shows the latest reason next to the score.

The scores are estimates from fixed rules. They are not a prediction of how any employer or applicant tracking system will rank a resume, and the UI says so.

## 7. The flow (`application.ts`, `flow.ts`)

Each step is a pure function from state to state, so web and iOS behave the same.

| Step | What happens | Key functions |
| --- | --- | --- |
| Job | Parse the posting, allow edits, keep the original | `createApplication`, `analyze` |
| Matches | Show evidence; confirm or dismiss items | `confirmEvidence`, `rejectEvidence`, `restoreEvidence` |
| Story | One question per uncovered requirement; pick, write or skip | `storyQuestions`, `answerWithNew`, `skipRequirement` |
| Refine | Build the draft once, then edit section by section | `startResume`, `buildDraft`, `sectionAdvice`, `suggestImprovement` |
| Review | Preview, scores, gaps, checks, export, save a version | `saveVersion`, `finishExport` |

Details worth knowing:

- **Baseline.** On entering Story, the untailored resume is scored and stored (`ensureBaseline`), so Review can show "58 → 74".
- **Draft.** `buildDraft` picks the most relevant achievements per role, orders skills by relevance to the job, and chooses the best summary. Each draft line keeps `sourceIds` back to the library.
- **New examples.** Written answers can be saved to the library (default) or kept only in this application (`extras`). Possible duplicates are flagged before saving.
- **Improve this section.** `suggestImprovement` proposes a change only if neither alignment nor readiness drops. The person sees the before and after and chooses.
- **Export.** `finishExport` marks the achievements used in this application, saves a tailored summary as a library variant, saves a frozen version, and moves the status to Ready.
- **Resume anywhere.** Each application stores its current step and furthest step. Completed steps can be revisited without losing later work.

Statuses: Draft, Ready, Applied, Interviewing, Offer, Closed.

## 8. State and storage

`src/lib/state/stores.ts` exports `createStores(storage, readRaw)`, a factory for two zustand stores:

| Store | Key | Holds |
| --- | --- | --- |
| `useCareer` | `eleve:career:v2` | The career library |
| `useApplications` | `eleve:applications:v2` | All applications |

The web passes an IndexedDB adapter (database `eleve`, store `kv`). Because IndexedDB writes are asynchronous, each write is first copied synchronously to a `…:pending` localStorage key and cleared once IndexedDB commits, so an edit made just before the tab closes is recovered on the next load. (A browser journey caught this.) The native iPhone app does not use these stores: it saves the same library and application JSON as files and changes them only through the same engine functions (see `ios/README.md`). On first launch it imports what the earlier Expo app saved under these keys. `createUseFlow` builds the web's `useFlow(id)` hook: it derives the job, match report and score for an application and exposes `transition()` for flow functions that change the application and library together.

## 9. Migration from v1

Earlier versions stored a list of resumes (`eleve:v1`) and a snippet library (`eleve:library:v1`). On first load, `migrateIfNeeded()` runs `migrateLegacy()` once:

1. Every legacy resume is converted with `libraryFromResume` and merged into one library, with duplicate achievements and skills removed.
2. Every resume that had a job posting becomes an application with the **same id**, at the Review step, with the original resume saved as version 1.
3. Saved snippets become loose achievements, summaries and headlines.
4. The untouched built-in sample resume is skipped.
5. Legacy keys are left in place, so nothing is lost if something goes wrong.

Old `/edit/?id=` links redirect to `/apply/?id=`. Backups use a v2 format (`{ library, applications }`). Both apps restore through `readBackup()` in `backup.ts`: a v1 backup (resumes plus a snippet list) runs the same migration, applications are checked and repaired before loading, and everything is merged into what is on the device. An application already there is replaced only by a copy that was changed more recently.

## 10. Testing

| Layer | Command | What it covers |
| --- | --- | --- |
| Type check | `npm run lint` | Web and shared engine |
| Unit | `npm test` | 55 tests: parsing, aliases, families, matching strengths, coverage, scoring, stuffing, explanations, draft building, story questions, improvements never lowering scores, import, migration, backup restore |
| Browser journeys | `npm run build && npm run e2e` | 12 Playwright journeys against the static export (below) |
| iPhone engine | `npm run ios:engine`, `npm run ios:golden`, `cd ios/EleveKit && swift test` | The bundled engine is current and gives byte-identical results in JavaScriptCore and Node (51 golden cases); store and import tests |
| iPhone journeys | `xcodebuild test -project ios/Eleve.xcodeproj -scheme Eleve -destination 'platform=iOS Simulator,name=…'` | 5 UI journeys through the real screens: complete and export, enter experience mid-flow, import a resume, resume after leaving, every control has a name |

The browser journeys, run in CI on every push:

1. First-time user with no career information enters experience mid-flow
2. Importing an existing resume
3. Returning user with a detailed posting
4. A low match, which is explained clearly and never blocks export
5. Adding a new achievement during the Story step
6. Reusing saved content in a second application
7. Leaving midway, resuming, and revisiting an earlier step
8. Exporting PDF and Word, saving a version and moving to Ready
9. Migrating legacy data, including the old edit link
10. Phone layout with no horizontal overflow
11. Accessibility basics: every control has a name and each page has exactly one h1
12. Review points to the biggest remaining gains, and contact details say they stay on the device

## 11. Known limitations

- Matching is only as good as the skills dictionary. Unknown tools are detected from posting text but have no aliases or families until they are added.
- Resume text parsing (paste or file import) is heuristic. Unusual layouts may leave lines unplaced; the import preview shows them so nothing is silently dropped.
- Scores are transparent estimates, not predictions.

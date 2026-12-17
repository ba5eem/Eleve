/**
 * Writes the golden cases the Swift tests replay in JavaScriptCore.
 *
 * Every case is computed here from the TypeScript source (not the bundle), in
 * Node, with a fixed clock and seeded ids. The Swift test sends the same
 * arguments through the bundled engine and expects byte-identical JSON, which
 * proves the iPhone engine gives exactly the results the web app does.
 *
 *   npm run ios:golden
 */
import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { setDeterministic } from "./determinism.ts";
import { analyze, createApplication, draftToResume, match, scoreDraft, sectionAdvice, storyQuestions, suggestImprovement, type Application } from "../../src/lib/engine/application.ts";
import { startResume } from "../../src/lib/engine/flow.ts";
import { generate } from "../../src/lib/engine/generate.ts";
import { parseJob } from "../../src/lib/engine/job.ts";
import { parseResumeText } from "../../src/lib/engine/import.ts";
import { sampleLibrary, SAMPLE_POSTING, PLATFORM_POSTING, LOW_MATCH_POSTING } from "../../src/lib/engine/samples.ts";
import { toHtml } from "../../src/lib/export/html.ts";
import { toPlainText } from "../../src/lib/export/text.ts";
import type { CareerLibrary } from "../../src/lib/engine/career.ts";
import { draftToDoc, letterToDoc, resumeAlts, letterAlts } from "../../src/app-state/adapt.ts";
import { resumeFromDoc, letterFromDoc, scanResumeDoc, scanLetterDoc } from "../../src/app-state/editor.ts";
import { opportunityView, savedList, pasteProblem, sameOpportunity, highlight } from "../../src/app-state/opportunity.ts";
import { emptyLibrary } from "../../src/lib/engine/career.ts";
import { libraryView, libraryFilters, libraryMenu, menuLabel, libraryAction, editLibraryLine, addLibraryLine, addLibrarySkills, libraryForm, saveLibraryForm, readLibraryFile, readResumeText, importLibrary, backupFile, restoreFile, emptyNote } from "../../src/app-state/library.ts";
import { docMenu } from "../../src/ui/doc-menu.ts";
import { reviewLines, reviewPrompt, reviewSystem, readReview, problemMessage, problemOfStatus, reviewAlts, reviewLineNotes, reviewedMessage } from "../../src/app-state/review.ts";
import { docPage, startDoc, itemAction, dropItem, editItem, replaceItem, saveDoc, scanDoc, scanCard, scanAnnouncement, exportDoc } from "../../src/app-state/documents.ts";
import { moveBullet as docMoveBullet, removeBullet as docRemoveBullet, setText as docSetText } from "../../src/ui/doc.ts";
import { packetEdit, packetEdits, packetGenerate, packetSave, packetView } from "./packet.ts";

export const NOW = Date.UTC(2026, 11, 1, 12);
export const SEED = 20261201;

// Node has crypto.randomUUID; JavaScriptCore does not. Hide it so ids come
// from the seeded Math.random in both places.
Object.defineProperty(globalThis, "crypto", { value: {}, configurable: true, writable: true });

const FIXTURE = "ios/engine/fixtures/library.json";
const OUT = "ios/EleveKit/Tests/EleveEngineTests/Golden/cases.json";

interface Case {
  name: string;
  fn: string;
  argsJson: string;
  expected: string;
}
const cases: Case[] = [];
const fns = { generate, parseJob, createApplication, analyze, match, startResume, scoreDraft, storyQuestions, sectionAdvice, suggestImprovement, draftToResume, toHtml, toPlainText, parseResumeText, packetGenerate, packetEdits, packetView, packetEdit, packetSave, draftToDoc, letterToDoc, resumeAlts, letterAlts, resumeFromDoc, letterFromDoc, scanResumeDoc, scanLetterDoc, docMoveBullet, docRemoveBullet, docSetText, opportunityView, savedList, pasteProblem, sameOpportunity, highlight, libraryView, libraryFilters, libraryMenu, menuLabel, libraryAction, editLibraryLine, addLibraryLine, addLibrarySkills, libraryForm, saveLibraryForm, readLibraryFile, readResumeText, importLibrary, backupFile, restoreFile, emptyNote, emptyLibrary, docMenu, docPage, startDoc, itemAction, dropItem, editItem, replaceItem, saveDoc, scanDoc, scanCard, scanAnnouncement, exportDoc, reviewLines, reviewPrompt, reviewSystem, readReview, problemMessage, problemOfStatus, reviewAlts, reviewLineNotes, reviewedMessage } as unknown as Record<string, (...a: unknown[]) => unknown>;

/** Run one engine call the way Swift will (JSON in, JSON out) and record it. */
function run<T>(name: string, fn: keyof typeof fns & string, ...args: unknown[]): T {
  const argsJson = JSON.stringify(args);
  setDeterministic(NOW, SEED);
  const result = fns[fn](...(JSON.parse(argsJson) as unknown[]));
  setDeterministic(null);
  const expected = result === undefined ? "null" : JSON.stringify(result);
  cases.push({ name, fn, argsJson, expected });
  return JSON.parse(expected) as T;
}

// A fixed library, so ids in the output never change between runs.
if (!existsSync(FIXTURE)) {
  mkdirSync("ios/engine/fixtures", { recursive: true });
  setDeterministic(NOW, SEED);
  writeFileSync(FIXTURE, JSON.stringify(sampleLibrary(), null, 2) + "\n");
  setDeterministic(null);
}
const lib = JSON.parse(readFileSync(FIXTURE, "utf8")) as CareerLibrary;

const postings = { sample: SAMPLE_POSTING, platform: PLATFORM_POSTING, lowMatch: LOW_MATCH_POSTING };
for (const [key, posting] of Object.entries(postings)) {
  run(`${key}: parse job`, "parseJob", posting);
  run(`${key}: generate`, "generate", posting, lib, { id: `gen-${key}`, now: NOW });
  const app = run<Application>(`${key}: create application`, "createApplication", posting, `app-${key}`);
  const job = run(`${key}: analyze`, "analyze", app);
  const report = run(`${key}: match`, "match", app, lib, job);
  run(`${key}: story questions`, "storyQuestions", app, lib, report);
  const started = run<Application>(`${key}: start resume`, "startResume", app, lib);
  const score = run(`${key}: score draft`, "scoreDraft", started.draft, lib, started, job);
  for (const section of ["summary", "experience", "skills"]) {
    run(`${key}: advice for ${section}`, "sectionAdvice", section, started.draft, job, report, score);
    run(`${key}: improve ${section}`, "suggestImprovement", section, started.draft, lib, started, job, report);
  }
  const resume = run(`${key}: draft to resume`, "draftToResume", started.draft, lib, started);
  run(`${key}: HTML export`, "toHtml", resume);
  const text = run<string>(`${key}: text export`, "toPlainText", resume);
  run(`${key}: import resume text`, "parseResumeText", text);

  // The one-step packet the iPhone app shows: generate, edit, view, save.
  const generated = run<{ draft: { roles: { roleId: string; bullets: { id: string }[] }[] } }>(`${key}: packet`, "packetGenerate", posting, lib, null, "example.com/jobs/1");
  const edits = run(`${key}: packet edits`, "packetEdits", generated, null);
  run(`${key}: packet view`, "packetView", generated, edits, lib, posting, null, null, null);
  const role = generated.draft.roles.find((r) => r.bullets.length);
  if (role) {
    const edited = run(`${key}: packet edit`, "packetEdit", edits, "removeBullet", [role.roleId, role.bullets[0].id]);
    run(`${key}: packet view after an edit`, "packetView", generated, edited, lib, posting, null, edits, "Removed a line");
    const saved = run(`${key}: packet save`, "packetSave", generated, edited, lib, posting, "example.com/jobs/1", null, "applied", "pdf");
    run(`${key}: sent packet view`, "packetView", null, null, lib, posting, saved, null, null);
  }
}

// The Opportunities screens (src/app-state/opportunity.ts).
run("paste: empty", "pasteProblem", "  ");
run("paste: short", "pasteProblem", "Engineer wanted");
run("paste: fine", "pasteProblem", "x".repeat(40));
run("highlight: terms", "highlight", "Build APIs in Node.js and node streams; c++ too", ["Node.js", "C++", "node"]);

// The Library screen (src/app-state/library.ts).
{
  const v = run<{ roles: { id: string; lines: { id: string }[] }[]; skills: { name: string }[]; credentials: { id: string }[] }>("library: view", "libraryView", lib);
  run("library: view of an empty library", "libraryView", run("library: empty", "emptyLibrary"));
  run("library: filters", "libraryFilters", v);
  run("library: empty note", "emptyNote", "review");
  const role = v.roles[0];
  const line = role.lines[0].id;
  for (const id of [line, `group:role:${role.id}`, `skill:${v.skills[0].name}`, ...(v.credentials[0] ? [`cred:${v.credentials[0].id}`] : [])]) {
    run(`library: menu for ${id}`, "libraryMenu", v, id);
    run(`library: label for ${id}`, "menuLabel", v, id);
  }
  run("library: mark a line for review", "libraryAction", lib, line, "status:review");
  if (v.roles[1]) run("library: move a line", "libraryAction", lib, line, `to:${v.roles[1].id}`);
  run("library: remove a line", "libraryAction", lib, line, "remove");
  run("library: remove a role", "libraryAction", lib, `group:role:${role.id}`, "remove");
  run("library: open a role's form", "libraryAction", lib, `group:role:${role.id}`, "details");
  run("library: mark a skill planned", "libraryAction", lib, `skill:${v.skills[0].name}`, "status:planned");
  run("library: edit a line", "editLibraryLine", lib, line, "  Rewrote   the billing service. ");
  run("library: add a line", "addLibraryLine", lib, `role:${role.id}`, "Mentored two new engineers.");
  run("library: add a summary", "addLibraryLine", lib, "summary", "Backend engineer who ships.");
  run("library: add skills", "addLibrarySkills", lib, "Go, Terraform , ");
  run("library: role form", "libraryForm", lib, { kind: "role", id: role.id });
  run("library: new role", "saveLibraryForm", lib, { kind: "role" }, { title: "Engineer", company: "Initech", start: "2015", end: "", location: "" });
  run("library: profile", "saveLibraryForm", lib, { kind: "profile" }, { name: "Sam Example", email: "sam@example.com", phone: "", location: "Cebu", links: "a.example\nb.example" });
  const file = JSON.stringify({ library_type: "eleve_career_content_library", schema_version: "1.0.0", profile: { name: "Sam Example" }, employment_history: [{ id: "j1", organization: "Northwind", title: "Senior Engineer", start: "2021", end: null, status: "ready", accomplishment_ids: ["a1"] }], accomplishments: [{ id: "a1", employment_id: "j1", status: "ready", content: { resume_bullets: [{ id: "b1", text: "Cut API latency by 40%." }] } }], technical_skills: ["Node.js"] });
  const read = run<{ library: unknown }>("library: read a file", "readLibraryFile", file);
  run("library: read a bad file", "readLibraryFile", "{nope");
  const resumeText = "JORDAN LEE\nOperations Analyst\njordan.lee@example.org | (555) 201-4433 | Denver, CO\n\nWORK EXPERIENCE\nOperations Analyst | Summit Freight\nJan 2021 - Present\n• Built weekly Power BI dashboards used by 40 managers to track\non-time delivery across six regional hubs\n• Cut late shipments by 18% by flagging at-risk loads a day early\nData Coordinator, Riverbend Health    06/2018 – 12/2020\n• Trained 12 staff on new reporting tools\n\nEDUCATION\nB.A. Economics, University of Colorado, 2018\n\nSKILLS\nExcel, Power BI; SQL";
  const fromResume = run<{ library: unknown }>("library: read a resume", "readResumeText", resumeText);
  run("library: read too little resume", "readResumeText", "Jordan Lee");
  run("library: import a resume", "importLibrary", run("library: empty for resume", "emptyLibrary"), fromResume.library);
  run("library: import into empty", "importLibrary", run("library: empty again", "emptyLibrary"), read.library);
  run("library: import and merge", "importLibrary", lib, read.library);
  const appA = run<Application>("library: app for backup", "createApplication", postings.sample, "bk-1");
  const b = run<{ text: string }>("library: backup", "backupFile", lib, [appA], NOW);
  run("library: restore", "restoreFile", run("library: empty for restore", "emptyLibrary"), [], b.text);
  run("library: restore a bad file", "restoreFile", lib, [], "[]");
}

// The web editor's rules, which the iPhone runs too: document, alternatives, edits and scans.
for (const [key, posting] of Object.entries(postings)) {
  type Doc = { singles: Record<string, string>; groups: { id: string; bullets: { id: string }[] }[] };
  const g = run<{ draft: unknown; letter: unknown }>(`${key}: editor generate`, "generate", posting, lib, { id: `ed-${key}`, now: NOW });
  const app = run<Application>(`${key}: editor application`, "createApplication", posting, `ed-app-${key}`);
  run(`${key}: opportunity before the pick`, "opportunityView", app, null);
  run(`${key}: opportunity`, "opportunityView", app, g);
  run(`${key}: saved list`, "savedList", [app, { ...app, id: "other", updatedAt: app.updatedAt + 1, job: { ...app.job, url: "https://www.Example.com/jobs/1" }, scans: { resume: 92 } }]);
  run(`${key}: same opportunity`, "sameOpportunity", [app], ` ${posting} `, "");
  const doc = run<Doc>(`${key}: resume document`, "draftToDoc", g.draft);
  run(`${key}: resume alternatives`, "resumeAlts", g.draft, g, lib);
  run(`${key}: resume scan`, "scanResumeDoc", doc, g.draft, g, lib, app);
  const from = doc.groups.find((x) => x.bullets.length);
  const to = doc.groups.findIndex((x) => x !== from);
  if (from && to >= 0) {
    const moved = run<Doc>(`${key}: move a line to another group`, "docMoveBullet", doc, from.bullets[0].id, to, 0);
    run(`${key}: draft after a move`, "resumeFromDoc", moved, g.draft, g);
    const removed = run<Doc>(`${key}: remove a line`, "docRemoveBullet", moved, from.bullets[0].id);
    run(`${key}: scan after edits`, "scanResumeDoc", run<Doc>(`${key}: reword the summary`, "docSetText", removed, "summary", "I helped with things."), g.draft, g, lib, app);
  }
  const letter = run<Doc>(`${key}: letter document`, "letterToDoc", g.letter);
  run(`${key}: letter alternatives`, "letterAlts", g.letter, g);
  run(`${key}: letter scan`, "scanLetterDoc", letter, g.letter, g, app);
  run(`${key}: letter after an edit`, "letterFromDoc", letter, g.letter, g);
}

// The Resume and Cover letter screens (src/app-state/documents.ts and src/ui/doc-menu.ts).
for (const [key, posting] of Object.entries(postings)) {
  type Doc = { singles: Record<string, string>; groups: { id: string; bullets: { id: string; text: string }[] }[] };
  type Scan = { flags: { id: string }[] };
  const g = run<unknown>(`${key}: documents generate`, "generate", posting, lib, { id: `dc-${key}`, now: NOW });
  const app = run<Application>(`${key}: documents application`, "createApplication", posting, `dc-app-${key}`);
  for (const kind of ["resume", "letter"]) {
    const doc = run<Doc>(`${key} ${kind}: start`, "startDoc", kind, app, g);
    const page = run<{ alts: unknown; noun: string }>(`${key} ${kind}: page`, "docPage", kind, app, g, lib);
    const gi = doc.groups.findIndex((x) => x.bullets.length > 1);
    const line = doc.groups[gi]?.bullets[0];
    if (line) {
      run(`${key} ${kind}: menu`, "docMenu", doc, line.id, page.alts);
      for (const action of ["down", "up", "remove", "edit", "replace", "to:0", "to:1"]) run(`${key} ${kind}: ${action}`, "itemAction", kind, doc, line.id, action);
      run(`${key} ${kind}: drop`, "dropItem", kind, doc, line.id, gi, 1);
      run(`${key} ${kind}: replace`, "replaceItem", kind, doc, line.id, "Led the move to a new billing platform.");
      const edited = run<{ doc: Doc }>(`${key} ${kind}: edit`, "editItem", kind, doc, line.id, "  Shipped   it for {company}. ");
      const saved = run<Application>(`${key} ${kind}: save`, "saveDoc", kind, app, g, edited.doc);
      run(`${key} ${kind}: page after a save`, "docPage", kind, saved, g, lib);
      run(`${key} ${kind}: export after a save`, "exportDoc", kind, saved, g, lib);
      const scanned = run<{ scan: Scan }>(`${key} ${kind}: scan`, "scanDoc", kind, app, g, lib, doc);
      run(`${key} ${kind}: scan card`, "scanCard", page.noun, scanned.scan, doc);
      run(`${key} ${kind}: scan card after an edit`, "scanCard", page.noun, scanned.scan, edited.doc);
      run(`${key} ${kind}: scan announcement`, "scanAnnouncement", page.noun, scanned.scan);
    }
    run(`${key} ${kind}: export`, "exportDoc", kind, app, g, lib);
  }
}

// Review with Claude (src/app-state/review.ts): the request, the reply and the notes on the page.
{
  type Doc = { singles: Record<string, string>; groups: { id: string; bullets: { id: string; text: string }[] }[] };
  const g = run<{ draft: unknown; letter: unknown }>("review: generate", "generate", postings.platform, lib, { id: "rv", now: NOW });
  const doc = run<Doc>("review: resume document", "draftToDoc", g.draft);
  const letter = run<Doc>("review: letter document", "letterToDoc", g.letter);
  run("review: system", "reviewSystem");
  const lines = run<{ id: string }[]>("review: resume lines", "reviewLines", doc);
  run("review: resume prompt", "reviewPrompt", "resume", postings.platform, doc);
  run("review: letter prompt", "reviewPrompt", "letter", postings.platform, letter);
  const ids = lines.map((l) => l.id);
  const line = doc.groups.find((x) => x.bullets.length)!.bullets[0];
  const reply = JSON.stringify({ notes: [{ id: line.id, note: " Say what changed. ", suggestion: "Cut deploy time by half." }, { id: "summary", note: "Too general." }, { id: "nope", note: "Unknown line." }, { id: line.id, note: "Twice." }] });
  const read = run<{ notes: unknown[] }>("review: read a reply", "readReview", `Here you go:\n${reply}`, ids);
  run("review: read junk", "readReview", "I can't do that.", ids);
  run("review: read a reply with no notes", "readReview", '{"notes":[]}', ids);
  for (const kind of ["auth", "permission", "notFound", "rateLimit", "connection", "server", "declined", "unreadable", "noModels", "noKey", "other"]) run(`review: problem ${kind}`, "problemMessage", kind);
  run("review: problem refused", "problemMessage", "refused", 400);
  for (const status of [400, 401, 403, 404, 429, 500, 529]) run(`review: status ${status}`, "problemOfStatus", status);
  const reviewed = { snapshot: doc, notes: read.notes };
  const alts = run("review: library alternatives", "resumeAlts", g.draft, g, lib);
  run("review: alternatives", "reviewAlts", alts, reviewed, doc);
  run("review: notes", "reviewLineNotes", reviewed, doc);
  const changed = run<Doc>("review: change a marked line", "docSetText", doc, line.id, "Rewrote it.");
  run("review: alternatives after a change", "reviewAlts", alts, reviewed, changed);
  run("review: notes after a change", "reviewLineNotes", reviewed, changed);
  run("review: message", "reviewedMessage", "line", read.notes);
  run("review: message, nothing", "reviewedMessage", "paragraph", []);
}

mkdirSync("ios/EleveKit/Tests/EleveEngineTests/Golden", { recursive: true });
writeFileSync(OUT, JSON.stringify({ now: NOW, seed: SEED, cases }, null, 1) + "\n");
console.log(`${OUT}: ${cases.length} cases`);

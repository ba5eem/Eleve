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
const fns = { generate, parseJob, createApplication, analyze, match, startResume, scoreDraft, storyQuestions, sectionAdvice, suggestImprovement, draftToResume, toHtml, toPlainText, parseResumeText, packetGenerate, packetEdits, packetView, packetEdit, packetSave } as unknown as Record<string, (...a: unknown[]) => unknown>;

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

mkdirSync("ios/EleveKit/Tests/EleveEngineTests/Golden", { recursive: true });
writeFileSync(OUT, JSON.stringify({ now: NOW, seed: SEED, cases }, null, 1) + "\n");
console.log(`${OUT}: ${cases.length} cases`);

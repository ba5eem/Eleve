import type { Doc } from "../ui/doc.ts";
import type { ScanResult } from "../ui/scan.ts";
import { analyze, draftToResume, type Application, type Draft } from "../lib/engine/application.ts";
import type { CareerLibrary } from "../lib/engine/career.ts";
import type { Generated, Letter } from "../lib/engine/generate.ts";
import { resumeLineFlags, scanLetter } from "../lib/engine/scan.ts";
import { analyzeText } from "../lib/ats-text.ts";
import { toPlainText } from "../lib/export/text.ts";
import { docToDraft, docToLetter } from "./adapt.ts";

/*
 * The document editor's rules that aren't drawing: what a document becomes
 * when it changes, and what a scan finds. Shared by the web screens and the
 * iPhone app (bundled into its engine.js), so both act the same.
 */

/** The resume as the engine's draft, after an edit on the document. */
export function resumeFromDoc(doc: Doc, base: Draft, generated: Pick<Generated, "alternatives">): Draft {
  return docToDraft(doc, base, generated.alternatives.pool);
}

/** The letter as the engine's letter, after an edit on the document. */
export function letterFromDoc(doc: Doc, base: Letter, generated: Pick<Generated, "alternatives">): Letter {
  return docToLetter(doc, base, generated.alternatives.letter);
}

/** The ATS scan of a resume: the text checks for the score, and notes on lines. */
export function scanResumeDoc(doc: Doc, base: Draft, generated: Pick<Generated, "alternatives">, library: CareerLibrary, app: Application): ScanResult {
  const draft = resumeFromDoc(doc, base, generated);
  const report = analyzeText(toPlainText(draftToResume(draft, library, app)), app.job.posting, app.job.title);
  return {
    score: report.score,
    flags: resumeLineFlags(draft, analyze(app)),
    checks: report.checks.map((c) => ({ label: c.label, status: c.status, detail: c.detail })),
    snapshot: doc,
  };
}

/** The cover letter's checks. */
export function scanLetterDoc(doc: Doc, base: Letter, generated: Pick<Generated, "alternatives">, app: Application): ScanResult {
  const r = scanLetter(letterFromDoc(doc, base, generated), analyze(app));
  return { score: r.score, flags: r.flags, checks: r.checks.map(({ label, status, detail }) => ({ label, status, detail })), snapshot: doc };
}

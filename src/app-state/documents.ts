import { cap, findBullet, moveBullet, removeBullet, setText, textOf, type Alts, type Doc } from "../ui/doc.ts";
import { gradeOf, type CheckStatus, type ScanResult } from "../ui/scan.ts";
import { draftToResume, type Application, type Draft } from "../lib/engine/application.ts";
import type { CareerLibrary } from "../lib/engine/career.ts";
import { fillPlaceholders, letterText, type Generated, type Letter } from "../lib/engine/generate.ts";
import { blanksIn } from "../lib/engine/scan.ts";
import type { Resume } from "../lib/types.ts";
import { fileBaseName } from "../lib/resume.ts";
import { draftToDoc, letterAlts, letterToDoc, resumeAlts } from "./adapt.ts";
import { letterFromDoc, resumeFromDoc, scanLetterDoc, scanResumeDoc } from "./editor.ts";

/*
 * The Resume and Cover letter screens, beyond the document model: what the
 * page shows around the lines, what each menu choice, edit, drop or replace
 * does and says, what is saved with the opportunity, what a scan card says,
 * and what goes into a download. Shared by the web screens and the iPhone app
 * (bundled into its engine.js), so both act and speak the same.
 */

export type DocKind = "resume" | "letter";

type Gen = Pick<Generated, "draft" | "letter" | "alternatives">;

/** The draft and letter the editor works on: the saved ones once changed, else the engine's pick. */
export const baseDraft = (app: Pick<Application, "draft">, g: Pick<Generated, "draft">): Draft => app.draft ?? g.draft;
export const baseLetter = (app: Pick<Application, "letter">, g: Pick<Generated, "letter">): Letter => app.letter ?? g.letter;

/** The document to start editing from. */
export function startDoc(kind: DocKind, app: Application, g: Gen): Doc {
  return kind === "resume" ? draftToDoc(baseDraft(app, g)) : letterToDoc(baseLetter(app, g));
}

/** What a changeable item is called, and the words around it. */
export function nounOf(kind: DocKind) {
  return kind === "resume"
    ? { noun: "line", what: "resume", currentLabel: "On your resume now" }
    : { noun: "paragraph", what: "cover letter", currentLabel: "In your letter now" };
}

/** The page around the lines: heading, name, contact and the parts that don't move. */
export interface DocPage {
  kind: DocKind;
  title: string;
  noun: string;
  what: string;
  currentLabel: string;
  name: string;
  /** Resume only. */
  headline: string;
  contact: string[];
  /** Resume only: education and certifications on it. */
  education: { id: string; text: string; year: string }[];
  /** Letter only: who it's to. */
  to: string[];
  greeting: string;
  signoff: string;
  signName: string;
  /** No posting text to work from. */
  noPosting: boolean;
  /** What each line can become, from the library. */
  alts: Alts;
}

export function docPage(kind: DocKind, app: Application, g: Gen, lib: CareerLibrary): DocPage {
  const p = lib.profile;
  const company = app.job.company;
  const words = nounOf(kind);
  if (kind === "resume") {
    const d = baseDraft(app, g);
    return {
      kind,
      ...words,
      title: company ? `Your resume for ${company}` : "Your resume",
      name: p.name || "Your name",
      headline: d.headline,
      contact: [p.location, p.email, p.phone, ...p.links].filter(Boolean),
      education: d.credentials.filter((c) => c.include).map((c) => ({ id: c.id, text: [c.title, c.org].filter(Boolean).join(", "), year: c.year })),
      to: [],
      greeting: "",
      signoff: "",
      signName: "",
      noPosting: !app.job.posting,
      alts: resumeAlts(d, g, lib),
    };
  }
  const l = baseLetter(app, g);
  return {
    kind,
    ...words,
    title: company ? `Your cover letter for ${company}` : "Your cover letter",
    name: p.name || l.name || "Your name",
    headline: "",
    contact: [p.location, p.email, p.phone].filter(Boolean),
    education: [],
    to: [company, app.job.title ? `Re: ${app.job.title}` : ""].filter(Boolean),
    greeting: l.greeting,
    signoff: l.signoff,
    signName: p.name || l.name,
    noPosting: !app.job.posting,
    alts: letterAlts(l, g),
  };
}

/** The announcement after a move. `index` and `count` count the group with the moved item in it. */
export function movedMessage(kind: DocKind, doc: Doc, group: number, index: number, count: number): string {
  return kind === "resume" ? `Moved to ${doc.groups[group].org}, line ${index + 1} of ${count}.` : `Moved to paragraph ${index + 1} of ${count}.`;
}

/** What a choice leads to: a changed document with what to say, or a mode for the screen to open. */
export type DocOutcome = { kind: "commit"; doc: Doc; message: string; flash: string | null } | { kind: "edit"; id: string } | { kind: "replace"; id: string } | { kind: "none" };

/** Move an item to `index` in `group` (counted without the item), or nothing when it's already there. */
export function dropItem(kind: DocKind, doc: Doc, id: string, group: number, index: number): DocOutcome {
  const from = findBullet(doc, id);
  if (!from || !doc.groups[group] || (from.group === group && from.index === index)) return { kind: "none" };
  const count = doc.groups[group].bullets.filter((b) => b.id !== id).length + 1;
  return { kind: "commit", doc: moveBullet(doc, id, group, index), message: movedMessage(kind, doc, group, index, count), flash: id };
}

/** One step up or down, across into the next group at its ends. */
export function nudgeItem(kind: DocKind, doc: Doc, id: string, dir: -1 | 1): DocOutcome {
  const at = findBullet(doc, id);
  if (!at) return { kind: "none" };
  const groups = doc.groups;
  if (dir === -1) {
    if (at.index > 0) return dropItem(kind, doc, id, at.group, at.index - 1);
    if (at.group > 0) return dropItem(kind, doc, id, at.group - 1, groups[at.group - 1].bullets.length);
  } else {
    if (at.index < groups[at.group].bullets.length - 1) return dropItem(kind, doc, id, at.group, at.index + 1);
    if (at.group < groups.length - 1) return dropItem(kind, doc, id, at.group + 1, 0);
  }
  return { kind: "none" };
}

/** A choice from an item's menu (docMenu): edit, replace, up, down, to:<group>, remove. */
export function itemAction(kind: DocKind, doc: Doc, id: string, action: string): DocOutcome {
  switch (action) {
    case "edit":
      return { kind: "edit", id };
    case "replace":
      return { kind: "replace", id };
    case "up":
      return nudgeItem(kind, doc, id, -1);
    case "down":
      return nudgeItem(kind, doc, id, 1);
    case "remove":
      return removeItem(kind, doc, id);
    default:
      if (action.startsWith("to:")) {
        const group = Number(action.slice(3));
        return doc.groups[group] ? dropItem(kind, doc, id, group, doc.groups[group].bullets.filter((b) => b.id !== id).length) : { kind: "none" };
      }
      return { kind: "none" };
  }
}

/** The parts of a resume that aren't lines: they can be taken off it, and written again. */
const SINGLE_NAME: Record<string, string> = { summary: "Summary", skills: "Skills" };
const nameOf = (kind: DocKind, doc: Doc, id: string) => (id in doc.singles ? (SINGLE_NAME[id] ?? "That") : cap(nounOf(kind).noun));

/** Take an item off the document. The summary and the skills keep their place on the page, empty, so they can be written again. */
function removeItem(kind: DocKind, doc: Doc, id: string): DocOutcome {
  if (textOf(doc, id) === "" && !findBullet(doc, id)) return { kind: "none" };
  return { kind: "commit", doc: id in doc.singles ? setText(doc, id, "") : removeBullet(doc, id), message: `${nameOf(kind, doc, id)} removed.`, flash: null };
}

/** Save an item's new wording; spaces are tidied, an unchanged one changes nothing, and an emptied one is removed. */
export function editItem(kind: DocKind, doc: Doc, id: string, text: string): DocOutcome {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean === textOf(doc, id)) return { kind: "none" };
  if (!clean) return removeItem(kind, doc, id);
  return { kind: "commit", doc: setText(doc, id, clean), message: `${nameOf(kind, doc, id)} edited.`, flash: id };
}

/** Use another wording: one from the library, or Claude's when that's what `source` says. */
export function replaceItem(kind: DocKind, doc: Doc, id: string, text: string, source = ""): DocOutcome {
  if (text === textOf(doc, id)) return { kind: "none" };
  return { kind: "commit", doc: setText(doc, id, text), message: `${nameOf(kind, doc, id)} replaced ${source === "Claude" ? "with Claude's wording" : "from your library"}.`, flash: id };
}

/** The opportunity with the editor's document saved as its resume or letter. */
export function saveDoc(kind: DocKind, app: Application, g: Gen, doc: Doc): Application {
  const next = kind === "resume" ? { ...app, draft: resumeFromDoc(doc, baseDraft(app, g), g) } : { ...app, letter: letterFromDoc(doc, baseLetter(app, g), g) };
  return { ...next, updatedAt: Date.now() };
}

/** Run the ATS scan, and keep its score with the opportunity. */
export function scanDoc(kind: DocKind, app: Application, g: Gen, lib: CareerLibrary, doc: Doc): { scan: ScanResult; app: Application } {
  const scan = kind === "resume" ? scanResumeDoc(doc, baseDraft(app, g), g, lib, app) : scanLetterDoc(doc, baseLetter(app, g), g, app);
  return { scan, app: { ...app, scans: { ...app.scans, [kind]: scan.score }, updatedAt: Date.now() } };
}

const STATUS_LABEL: Record<CheckStatus, string> = { pass: "Pass", warn: "Worth a look", fail: "Fix" };

/** What the scan card says about a scan, with the document as it is now. */
export interface ScanCardView {
  score: number;
  grade: string;
  stale: boolean;
  heading: string;
  body: string;
  /** Marked items not changed since the scan, in document order. */
  open: { id: string; text: string; note: string }[];
  checks: { label: string; status: CheckStatus; statusLabel: string; detail: string }[];
  /** The note under each marked item: the scan's notes, or that it changed since. */
  notes: Record<string, { text: string; stale: boolean }>;
}

/**
 * JSON with keys sorted and empty values dropped, so a document that went
 * through another app (the iPhone's Swift re-encodes it, in its own key order
 * and without nulls) compares equal when its content is the same.
 */
function sameShape(value: unknown): string {
  const norm = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(norm);
    if (v && typeof v === "object") {
      const out: Record<string, unknown> = {};
      for (const k of Object.keys(v).sort()) {
        const x = (v as Record<string, unknown>)[k];
        if (x !== undefined && x !== null) out[k] = norm(x);
      }
      return out;
    }
    return v;
  };
  return JSON.stringify(norm(value));
}

/** `noun` is "line" or "paragraph". */
export function scanCard(noun: string, scan: ScanResult, doc: Doc): ScanCardView {
  const n = scan.flags.length;
  const nouns = (k: number) => (k === 1 ? noun : `${noun}s`);
  const stale = sameShape(scan.snapshot) !== sameShape(doc);
  const unchanged = (id: string) => textOf(scan.snapshot, id) === textOf(doc, id) && textOf(doc, id) !== "";
  const open = scan.flags.filter((f) => unchanged(f.id)).map((f) => ({ id: f.id, text: textOf(doc, f.id), note: f.notes[0] ?? "" }));
  const notes: ScanCardView["notes"] = {};
  for (const f of scan.flags) {
    if (textOf(doc, f.id) === "") continue;
    notes[f.id] = unchanged(f.id) ? { text: f.notes.join(" "), stale: false } : { text: "Changed since the scan. Re-scan to check it.", stale: true };
  }
  return {
    score: scan.score,
    grade: gradeOf(scan.score),
    stale,
    heading: n === 0 ? "Nothing to fix. This reads cleanly." : stale ? "You've made changes since this scan" : `${n} ${nouns(n)} to look at`,
    body:
      n === 0
        ? "Download it, or keep editing and scan again."
        : stale
          ? `${open.length} of the ${n} marked ${nouns(n)} ${open.length === 1 ? "is" : "are"} unchanged. Re-scan to update the score.`
          : `They're marked on the page. Change them the same way as any ${noun}: edit, replace from your library, move or remove.`,
    open,
    checks: scan.checks.map((c) => ({ ...c, statusLabel: STATUS_LABEL[c.status] })),
    notes,
  };
}

/** What a scan says when it's done, for a screen reader. */
export function scanAnnouncement(noun: string, scan: ScanResult): string {
  const n = scan.flags.length;
  return `Scan done. Score ${scan.score} of 100. ${n ? `${n} ${n === 1 ? noun : `${noun}s`} to look at.` : "Nothing to fix."}`;
}

const fill = (t: string, app: Application) => fillPlaceholders(t, app.job);

/** The resume as it will be sent: {company} and {role} filled in. */
export function finalDraft(d: Draft, app: Application): Draft {
  return {
    ...d,
    headline: fill(d.headline, app),
    summary: fill(d.summary, app),
    roles: d.roles.map((r) => ({ ...r, bullets: r.bullets.map((b) => ({ ...b, text: fill(b.text, app) })) })),
    projects: d.projects.map((p) => ({ ...p, bullets: p.bullets.map((b) => ({ ...b, text: fill(b.text, app) })) })),
  };
}

const blankMessage = (blanks: string[], what: string) => `Fill ${blanks.map((b) => `{${b}}`).join(", ")} in your ${what} first. Nothing was downloaded.`;

/**
 * What a download writes: the resume (for both documents' name and contact
 * line), the letter's text, and the file name without its extension. A
 * document with a blank still to fill is never written: `problem` says which.
 */
export type DocExport = { ok: false; problem: string } | { ok: true; resume: Resume; text: string; fileBase: string };

export function exportDoc(kind: DocKind, app: Application, g: Pick<Generated, "draft" | "letter">, lib: CareerLibrary): DocExport {
  const d = finalDraft(baseDraft(app, g), app);
  const resume = draftToResume(d, lib, app);
  if (kind === "resume") {
    const included = [d.summary, d.headline, ...d.roles.filter((r) => r.include).flatMap((r) => r.bullets.map((b) => b.text)), ...d.projects.filter((p) => p.include).flatMap((p) => p.bullets.map((b) => b.text))];
    const blanks = blanksIn(included.join("\n"));
    if (blanks.length) return { ok: false, problem: blankMessage(blanks, "resume") };
    return { ok: true, resume, text: "", fileBase: fileBaseName(resume) };
  }
  const letter = baseLetter(app, g);
  const text = letterText({ ...letter, name: lib.profile.name || letter.name, blocks: letter.blocks.map((b) => ({ ...b, text: fill(b.text, app) })) });
  const blanks = blanksIn(text);
  if (blanks.length) return { ok: false, problem: blankMessage(blanks, "cover letter") };
  return { ok: true, resume, text, fileBase: `${fileBaseName(resume)}-cover-letter` };
}

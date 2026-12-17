/**
 * The one-step packet for the iPhone app: paste a posting, get the resume,
 * letter, fit and send options in one screen, and edit on the document. The
 * same engine calls the web app's packet screen makes (src/components/packet),
 * gathered into a few functions so Swift only shows what they return.
 */
import * as application from "../../src/lib/engine/application.ts";
import * as career from "../../src/lib/engine/career.ts";
import * as edit from "../../src/lib/engine/edit.ts";
import * as generator from "../../src/lib/engine/generate.ts";
import * as job from "../../src/lib/engine/job.ts";
import * as libraryOps from "../../src/lib/engine/library-ops.ts";
import * as score from "../../src/lib/engine/score.ts";
import { contactLine, toPlainText } from "../../src/lib/export/text.ts";
import { analyzeText } from "../../src/lib/ats-text.ts";
import { fileBaseName } from "../../src/lib/resume.ts";
import type { Resume } from "../../src/lib/types.ts";

type App = application.Application;
type Lib = career.CareerLibrary;
type Generated = generator.Generated;
type Edits = edit.PacketEdits;

const SOURCE_LABEL: Record<generator.LetterBlock["source"], string> = {
  library: "Your paragraph",
  resume: "From a resume line",
  template: "Fixed wording, your facts",
};

/** The options the web app generates a saved application with. */
function optionsFor(app: App | null, url: string): generator.GenerateOptions {
  return app
    ? { id: app.id, title: app.job.title || undefined, company: app.job.company || undefined, url: app.job.url || undefined, ignored: app.ignored }
    : { url: url || undefined };
}

/** Generate the packet for a posting, or for a saved application that hasn't been sent. */
export function packetGenerate(posting: string, lib: Lib, app: App | null, url: string): Generated {
  return generator.generate(app ? app.job.posting : posting, career.normalizeLibrary(lib), optionsFor(app, url));
}

/** The edits to start from: the application's own, else the generated ones. */
export function packetEdits(generated: Generated, app: App | null): Edits {
  return { draft: app?.draft ?? generated.draft, letter: app?.letter ?? generated.letter };
}

function build(generated: Generated, edits: Edits, lib: Lib, posting: string) {
  const meta = {
    id: generated.resume.id,
    job: { title: generated.job.title, company: generated.job.company, url: generated.resume.job?.url ?? "", posting },
    createdAt: generated.resume.createdAt,
    updatedAt: generated.resume.updatedAt,
  };
  const resume = application.draftToResume(edits.draft, career.normalizeLibrary(lib), meta);
  return { resume, score: score.scoreResume(resume, generated.job), letter: generator.letterText(edits.letter) };
}

const LANES = [
  { id: "shown", test: (r: score.RequirementScore) => r.status === "shown" },
  { id: "partly", test: (r: score.RequirementScore) => r.status === "listed" || r.status === "related" },
  { id: "missing", test: (r: score.RequirementScore) => r.status === "missing" },
] as const;

function scoreView(s: score.ScoreBreakdown) {
  const lanes: Record<string, { id: string; text: string; why: string }[]> = {};
  for (const l of LANES) lanes[l.id] = s.requirements.filter(l.test).map((r) => ({ id: r.id, text: r.text, why: r.why }));
  return {
    alignment: s.alignment,
    readiness: s.readiness,
    coverage: s.coverage,
    keywords: s.keywords,
    format: s.format,
    quality: s.quality,
    weights: { coverage: score.WEIGHTS.coverage, keywords: score.WEIGHTS.keywords },
    shown: lanes.shown,
    partly: lanes.partly,
    missing: lanes.missing,
  };
}

function jobView(j: job.JobProfile, seniority: generator.Seniority | null) {
  return {
    title: j.title,
    company: j.company,
    level: seniority?.level ?? "",
    yearsRequired: j.yearsRequired ?? null,
    required: j.requirements.filter((r) => r.kind === "required").map((r) => r.text),
    preferred: j.requirements.filter((r) => r.kind === "preferred").map((r) => r.text),
    responsibilities: j.requirements.filter((r) => r.kind === "responsibility").map((r) => r.text),
    keywords: j.keywords.slice(0, 30).map((k) => k.term),
  };
}

/**
 * The web ATS scanner's report (src/components/site/Scanner.tsx) for the
 * resume as it will be sent: its plain text, as a parser sees it, against the
 * posting. Checks are ordered worst first, so the fixes lead.
 */
function scanView(resume: Resume, posting: string, title: string, company: string) {
  const r = analyzeText(toPlainText(resume), posting, title);
  const rank = { fail: 0, warn: 1, pass: 2 } as const;
  return {
    score: r.score,
    grade: r.grade,
    keywordScore: r.keywordScore,
    // The company's own name is in every posting and says nothing about the person.
    missingKeywords: (r.keywords ?? [])
      .filter((k) => !k.matched && k.term.toLowerCase() !== company.trim().toLowerCase())
      .slice(0, 12)
      .map((k) => k.term),
    checks: [...r.checks]
      .sort((a, b) => rank[a.status] - rank[b.status])
      .map((c) => ({ id: c.id, category: c.category, label: c.label, status: c.status, detail: c.detail, tip: c.tip ?? null })),
  };
}

function alt(a: generator.Alternative) {
  return { id: a.id, text: a.text, of: a.of ?? null, why: a.reasons[0] ?? "" };
}

/** The resume and letter laid out for editing, with the choices for each line. */
function editorView(generated: Generated, edits: Edits, resume: Resume) {
  const d = edits.draft;
  const pool = generated.alternatives.pool;
  const owner = (id: string, kind: "role" | "project", title: string, subtitle: string, include: boolean, bullets: application.DraftBullet[]) => ({
    id,
    kind,
    title,
    subtitle,
    include,
    bullets: bullets.map((b) => ({ id: b.id, text: b.text, sourceId: b.sourceId ?? null, choices: edit.choicesFor(pool[id], d, b).map(alt) })),
    add: edit.bulletChoices(pool[id], d).map(alt),
  });
  const used = (list: generator.Alternative[], current: string) => list.filter((a) => a.text.trim() !== current.trim()).map(alt);
  return {
    name: resume.basics.name,
    contact: contactLine(resume),
    headline: { text: d.headline, choices: used(generated.alternatives.headlines, d.headline) },
    summary: { text: d.summary, choices: used(generated.alternatives.summaries, d.summary) },
    owners: [
      ...d.roles.map((r) => owner(r.roleId, "role", [r.title, r.company].filter(Boolean).join(", "), [[r.start, r.end].filter(Boolean).join(" – "), r.location].filter(Boolean).join(" · "), r.include, r.bullets)),
      ...d.projects.map((p) => owner(p.projectId, "project", p.name, p.link, p.include, p.bullets)),
    ],
    skills: d.skills,
    credentials: d.credentials.filter((c) => c.include).map((c) => [c.title, c.org, c.year].filter(Boolean).join(", ")),
    letter: {
      greeting: edits.letter.greeting,
      signoff: edits.letter.signoff,
      name: edits.letter.name,
      blocks: edits.letter.blocks.map((b) => ({
        id: b.id,
        text: b.text,
        source: SOURCE_LABEL[b.source],
        choices: edit.letterChoices(generated.alternatives.letter[b.part], edits.letter).map(alt),
      })),
    },
  };
}

/**
 * Everything the packet screen shows. A sent application shows the packet
 * frozen as it left; otherwise `generated` and `edits` are required.
 * `before` (the edits before the last change) adds how the score moved.
 */
export function packetView(generated: Generated | null, edits: Edits | null, lib: Lib, posting: string, app: App | null, before: Edits | null, label: string | null) {
  if (app?.sent) {
    const parsed = job.parseJob(app.job.posting, app.ignored);
    const j = { ...parsed, title: app.job.title || parsed.title, company: app.job.company || parsed.company };
    const s = score.scoreResume(app.sent.resume, j);
    return {
      frozen: { at: app.sent.at, via: app.sent.via },
      job: jobView(j, null),
      score: scoreView(s),
      scan: scanView(app.sent.resume, app.job.posting, j.title, j.company),
      matched: null,
      resume: app.sent.resume,
      resumeText: toPlainText(app.sent.resume),
      letter: app.sent.letter,
      fileBase: fileBaseName(app.sent.resume),
      editor: null,
      change: null,
    };
  }
  if (!generated || !edits) throw new Error("Nothing to show: generate the packet first.");
  const built = build(generated, edits, lib, posting);
  let change = null;
  if (before && label) {
    const c = score.explainChange(build(generated, before, lib, posting).score, built.score);
    change = { label, alignment: c.alignment, readiness: c.readiness, reasons: c.reasons.slice(0, 2) };
  }
  return {
    frozen: null,
    job: jobView(generated.job, generated.seniority),
    score: scoreView(built.score),
    scan: scanView(built.resume, posting, generated.job.title, generated.job.company),
    matched: { skills: generated.matched.skills, related: generated.matched.related.map((r) => `${r.skill} (via ${r.via})`), missing: generated.matched.missing },
    resume: built.resume,
    resumeText: toPlainText(built.resume),
    letter: built.letter,
    fileBase: fileBaseName(built.resume),
    editor: editorView(generated, edits, built.resume),
    change,
  };
}

const DRAFT_EDITS = {
  replaceBullet: edit.replaceBullet,
  addBullet: edit.addBullet,
  removeBullet: edit.removeBullet,
  moveBullet: edit.moveBullet,
  editBullet: edit.editBullet,
  setIncluded: edit.setIncluded,
  setHeadline: edit.setHeadline,
  setSummary: edit.setSummary,
} as Record<string, (d: application.Draft, ...args: unknown[]) => application.Draft>;

const LETTER_EDITS = {
  replaceLetterBlock: edit.replaceLetterBlock,
  editLetterBlock: edit.editLetterBlock,
  removeLetterBlock: edit.removeLetterBlock,
  moveLetterBlock: edit.moveLetterBlock,
} as Record<string, (l: generator.Letter, ...args: unknown[]) => generator.Letter>;

/** Apply one edit by name (an edit.ts function) to the packet's draft or letter. */
export function packetEdit(edits: Edits, name: string, args: unknown[]): Edits {
  if (DRAFT_EDITS[name]) return { ...edits, draft: DRAFT_EDITS[name](edits.draft, ...args) };
  if (LETTER_EDITS[name]) return { ...edits, letter: LETTER_EDITS[name](edits.letter, ...args) };
  throw new Error(`Unknown packet edit: ${name}`);
}

/** A saved, unsent application with the packet's latest edits. */
export function packetKeepEdits(app: App, edits: Edits): App {
  return { ...app, draft: edits.draft, letter: edits.letter, updatedAt: Date.now() };
}

/**
 * Save the packet as it was sent: freeze it onto the application (a new one
 * for a fresh packet), with the status the user picked. As the web app's
 * packet screen does.
 */
export function packetSave(generated: Generated, edits: Edits, lib: Lib, posting: string, url: string, app: App | null, status: application.AppStatus, via: string): App {
  const built = build(generated, edits, lib, posting);
  const packet = { via, resume: built.resume, letter: built.letter, alignment: built.score.alignment, readiness: built.score.readiness };
  if (app) return application.setStatus(application.freezePacket({ ...app, draft: edits.draft, letter: edits.letter }, packet), status);
  let next = application.createApplication(posting);
  next = {
    ...next,
    job: { ...next.job, title: generated.job.title, company: generated.job.company, url },
    draft: edits.draft,
    letter: edits.letter,
    step: "review",
    furthest: "review",
    baseline: { alignment: built.score.alignment, readiness: built.score.readiness },
    statusLog: [{ status: "saved", at: next.createdAt }],
  };
  return application.setStatus(application.freezePacket(next, packet), status);
}

/**
 * Keep a wording in the library: another wording of a line, or a headline or
 * summary. Returns the library and whether anything was added (a wording much
 * like one already there is not).
 */
export function packetKeep(lib: Lib, kind: "line" | "headline" | "summary", text: string, sourceId: string, appId: string, title: string) {
  const size = (l: Lib) => l.headlines.length + l.summaries.length + career.allAchievements(l).reduce((n, x) => n + x.achievement.variants.length, 0);
  const next = kind === "line" ? libraryOps.addWording(lib, sourceId, text, appId) : kind === "headline" ? libraryOps.addHeadline(lib, text, title) : libraryOps.addSummary(lib, text, title);
  const added = size(next) > size(lib);
  const where = kind === "line" ? "as another wording of that line" : `in your ${kind === "headline" ? "headlines" : "summaries"}`;
  return {
    library: added ? next : lib,
    added,
    message: added
      ? kind === "line"
        ? "Kept in your library as another wording of that line."
        : `Added to your ${kind === "headline" ? "headlines" : "summaries"}.`
      : `A wording much like this one is already in your library ${where}, so nothing was added.`,
  };
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** The cover letter as a printable page, for the letter PDF. */
export function letterHTML(text: string, resume: Resume): string {
  const paragraphs = text
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => `<p>${esc(p).replace(/\n/g, "<br>")}</p>`)
    .join("");
  const contact = contactLine(resume);
  return `<!doctype html><html><head><meta charset="utf-8"><style>
body{font-family:Helvetica,Arial,sans-serif;color:#141414;font-size:11pt;line-height:1.45;margin:0}
h1{font-size:18pt;margin:0 0 2pt}.contact{color:#5a5a5a;font-size:10pt;margin:0 0 26pt}p{margin:0 0 10pt}
</style></head><body>${resume.basics.name ? `<h1>${esc(resume.basics.name)}</h1>` : ""}${contact ? `<p class="contact">${esc(contact)}</p>` : ""}${paragraphs}</body></html>`;
}

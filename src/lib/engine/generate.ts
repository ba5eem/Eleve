import type { Resume } from "../types.ts";
import { uid } from "../resume.ts";
import { ACTION_VERBS } from "../ats.ts";
import { sortRoles, usableLibrary, yearsOfExperience, type Achievement, type CareerLibrary, type LetterPart, type Role } from "./career.ts";
import { draftToResume, orderSkills, suggestedSummary, type Draft, type DraftBullet, type DraftProject, type DraftRole } from "./application.ts";
import { KIND_WEIGHT, parseJob, type JobProfile } from "./job.ts";
import { matchCareer, type MatchReport } from "./match.ts";
import { scoreResume, type ScoreBreakdown } from "./score.ts";
import { mentions } from "./skills.ts";
import { hasNumber, similarity, stem, tokens, words } from "./text.ts";

/**
 * One-shot generation: a pasted posting and the career library in, a
 * tailored resume, a cover letter, a score and ranked alternatives out.
 *
 * Nothing here writes new claims. Every resume line is a line from the
 * library; the letter is the user's own paragraphs, or fixed templates filled
 * with facts from the library (titles, companies, dates) and the user's own
 * achievement text.
 *
 * Ranking, in order:
 * 1. Read the posting into requirements, each weighted required ×3,
 *    responsibility ×1.5, preferred ×1 (job.ts).
 * 2. Match each requirement to library evidence: skills through aliases and
 *    abbreviations (k8s → Kubernetes), shared wording, skill families (match.ts).
 * 3. Weigh posting words by TF-IDF, so words common to every line count less,
 *    and accept one-letter typos on words of six letters or more.
 * 4. Score each achievement: evidence + wording + numbers + recency, and
 *    leadership words for senior postings.
 * 5. Pick lines per role with maximal marginal relevance: each next line must
 *    add something, so two lines never prove the same requirement.
 */

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type SeniorityLevel = "intern" | "junior" | "mid" | "senior" | "staff" | "principal" | "manager" | "director";

export interface Seniority {
  level: SeniorityLevel;
  /** Where the level came from: a word in the title, or the years asked for. */
  source: "title" | "years" | "default";
  /** 0 (intern) to 6 (director and up). */
  rank: number;
}

export interface Alternative {
  /** Library id of the achievement, variant or paragraph. */
  id: string;
  text: string;
  /** Relevance to this posting, 0-100. */
  relevance: number;
  /** Plain-language reasons, e.g. "Shows Kubernetes". */
  reasons: string[];
  /** For another wording of a library line: the line's id. */
  of?: string;
}

export interface LetterBlock {
  id: string;
  part: LetterPart;
  text: string;
  /** "library": the user's own paragraph; "template": fixed wording filled with library facts; "resume": built around one of the user's achievements. */
  source: "library" | "template" | "resume";
  /** Library paragraph or achievement id. */
  sourceId?: string;
}

export interface Letter {
  greeting: string;
  blocks: LetterBlock[];
  signoff: string;
  name: string;
}

export interface GenerateOptions {
  id?: string;
  /** Overrides for what the posting reader found. */
  title?: string;
  company?: string;
  url?: string;
  ignored?: string[];
  /** The current time (a Date or milliseconds), for recency and years of experience. */
  now?: Date | number;
}

export interface Generated {
  job: JobProfile;
  seniority: Seniority;
  draft: Draft;
  resume: Resume;
  letter: Letter;
  score: ScoreBreakdown;
  /** Job skills the library shows, related ones with the bridge, and those it lacks. */
  matched: { skills: string[]; related: { skill: string; via: string }[]; missing: string[] };
  alternatives: {
    /** Role or project id → the unused lines from that role or project, best first. */
    bullets: Record<string, Alternative[]>;
    /** Role or project id → every line from that role or project, best first, used or not. */
    pool: Record<string, Alternative[]>;
    headlines: Alternative[];
    summaries: Alternative[];
    /** Letter paragraphs from the library, best first, by part. */
    letter: Record<LetterPart, Alternative[]>;
  };
}

// ---------------------------------------------------------------------------
// Seniority
// ---------------------------------------------------------------------------

const LEVELS: { level: SeniorityLevel; rank: number; re: RegExp }[] = [
  { level: "director", rank: 6, re: /\b(director|head of|vp|vice president|chief|cto|cio)\b/i },
  { level: "principal", rank: 5, re: /\b(principal|distinguished|fellow)\b/i },
  { level: "manager", rank: 4, re: /\b(manager|mgr)\b/i },
  { level: "staff", rank: 4, re: /\bstaff\b/i },
  { level: "senior", rank: 3, re: /\b(senior|sr\.?|lead)\b/i },
  { level: "junior", rank: 1, re: /\b(junior|jr\.?|entry[- ]level|graduate|associate)\b/i },
  { level: "intern", rank: 0, re: /\b(intern|internship|apprentice)\b/i },
];

/** The level a posting is hiring for, from its title, else from the years it asks for. */
export function seniorityOf(job: Pick<JobProfile, "title" | "yearsRequired">): Seniority {
  const hit = LEVELS.find((l) => l.re.test(job.title));
  if (hit) return { level: hit.level, rank: hit.rank, source: "title" };
  const y = job.yearsRequired;
  if (y != null) {
    if (y >= 8) return { level: "staff", rank: 4, source: "years" };
    if (y >= 5) return { level: "senior", rank: 3, source: "years" };
    if (y >= 2) return { level: "mid", rank: 2, source: "years" };
    return { level: "junior", rank: 1, source: "years" };
  }
  return { level: "mid", rank: 2, source: "default" };
}

const LEADERSHIP = /\b(led|lead|mentor\w*|coach\w*|own(ed|ing)?|architect\w*|manag\w*|hired|hiring|direct\w*|drove|spearhead\w*|set (the )?direction|strategy|roadmap)\b/i;

// ---------------------------------------------------------------------------
// Term weights (TF-IDF) and fuzzy matching
// ---------------------------------------------------------------------------

/** Short forms common in postings and resumes that the skills dictionary doesn't cover. */
const ABBREVIATIONS: Record<string, string> = {
  mgmt: "management", mgr: "manager", dev: "development", devs: "developers", eng: "engineering", infra: "infrastructure",
  ops: "operations", perf: "performance", prod: "production", env: "environment", envs: "environments", config: "configuration",
  auth: "authentication", admin: "administration", biz: "business", cx: "customer experience", ux: "user experience",
  qa: "quality assurance", sla: "service level", kpi: "metrics", kpis: "metrics", roi: "return on investment", b2b: "business",
};

function expand(text: string): string {
  return text.replace(/\b[a-z0-9]{2,5}\b/gi, (w) => ABBREVIATIONS[w.toLowerCase()] ?? w);
}

const termsOf = (text: string) => tokens(expand(text));

/**
 * Long words as written, each with the term it stems to. A typo can stop a
 * suffix from stemming ("deploymnet" stays whole while "deployment" becomes
 * "deploy"), so typo matching compares the words as written, not their stems.
 */
const rawLongWords = (text: string) => words(expand(text)).filter((x) => x.length >= 6 && !/\d/.test(x)).map((x) => ({ word: x, term: stem(x) }));

/** Damerau-style check: equal, or one insertion, deletion, substitution or swap apart. Only for words of six letters or more. */
export function fuzzyEqual(a: string, b: string): boolean {
  if (a === b) return true;
  if (a.length < 6 || b.length < 6 || Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  if (a.length === b.length) {
    if (a.slice(i + 1) === b.slice(i + 1)) return true; // substitution
    return a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2); // swap
  }
  const [long, short] = a.length > b.length ? [a, b] : [b, a];
  return long.slice(i + 1) === short.slice(i);
}

interface Weights {
  /** Posting term → weight (kind weight × tf × idf). */
  terms: Map<string, number>;
  /** Long terms, for fuzzy lookups. */
  long: string[];
  /** Long posting words as written → the term they count as. */
  raw: Map<string, string>;
}

function postingWeights(job: JobProfile, corpus: string[]): Weights {
  const reqDocs = job.requirements.map((r) => new Set(termsOf(r.text)));
  const docs = [...reqDocs, ...corpus.map((t) => new Set(termsOf(t)))];
  const df = new Map<string, number>();
  for (const d of docs) for (const t of d) df.set(t, (df.get(t) ?? 0) + 1);
  const idf = (t: string) => Math.log((docs.length + 1) / ((df.get(t) ?? 0) + 1)) + 1;
  const terms = new Map<string, number>();
  job.requirements.forEach((r) => {
    for (const t of termsOf(r.text)) terms.set(t, (terms.get(t) ?? 0) + KIND_WEIGHT[r.kind] * idf(t));
  });
  const raw = new Map<string, string>();
  for (const r of job.requirements) for (const { word, term } of rawLongWords(r.text)) if (terms.has(term)) raw.set(word, term);
  return { terms, long: [...terms.keys()].filter((t) => t.length >= 6), raw };
}

/** Weighted share of posting vocabulary a line uses, with fuzzy matches counting 80%. */
function wordingScore(text: string, w: Weights): { score: number; hits: string[] } {
  let got = 0;
  const hits: string[] = [];
  const seen = new Set<string>();
  for (const t of termsOf(text)) {
    if (seen.has(t)) continue;
    seen.add(t);
    const exact = w.terms.get(t);
    if (exact) {
      got += exact;
      hits.push(t);
      continue;
    }
    if (t.length >= 6) {
      const near = w.long.find((p) => fuzzyEqual(p, t));
      if (near) {
        got += w.terms.get(near)! * 0.8;
        hits.push(near);
      }
    }
  }
  // Typos inside a suffix: compare the words as written.
  for (const { word, term } of rawLongWords(text)) {
    if (w.terms.has(term) || hits.some((h) => h === term)) continue;
    let near: string | undefined;
    for (const [pw, pt] of w.raw) if (fuzzyEqual(pw, word)) { near = pt; break; }
    if (near && !hits.includes(near)) {
      got += w.terms.get(near)! * 0.8;
      hits.push(near);
    }
  }
  return { score: got / Math.sqrt(Math.max(4, seen.size)), hits };
}

// ---------------------------------------------------------------------------
// Ranking achievements
// ---------------------------------------------------------------------------

interface Ranked {
  a: Achievement;
  ownerId: string;
  /** 0-1 after normalizing. */
  rel: number;
  reqs: Set<string>;
  reasons: string[];
}

function recencyOf(role: Role | undefined, now: Date): number {
  if (!role) return 0.9;
  const end = role.end && !/present|current|now/i.test(role.end) ? Number(role.end.match(/(19|20)\d{2}/)?.[0]) : now.getFullYear();
  if (!end) return 0.85;
  return Math.max(0.6, 1 - Math.max(0, now.getFullYear() - end) * 0.05);
}

function rankAchievements(lib: CareerLibrary, job: JobProfile, report: MatchReport, w: Weights, seniority: Seniority, now: Date): Map<string, Ranked> {
  const evidence = new Map(report.achievements.map((r) => [r.located.achievement.id, r]));
  const reqText = new Map(job.requirements.map((r) => [r.id, r]));
  const out = new Map<string, Ranked>();
  const raw: { r: Ranked; e: number; t: number; bonus: number }[] = [];
  const add = (a: Achievement, ownerId: string, role?: Role) => {
    const ev = evidence.get(a.id);
    const wording = wordingScore(a.text, w);
    const reasons: string[] = [];
    const skills = [...job.requiredSkills, ...job.preferredSkills].filter((s) => a.skills.includes(s) || mentions(a.text, s));
    if (skills.length) reasons.push(`Shows ${skills.slice(0, 3).join(", ")}`);
    for (const id of ev?.requirementIds ?? []) {
      const req = reqText.get(id);
      if (req && !req.skills.some((s) => skills.includes(s)) && reasons.length < 3) reasons.push(`Speaks to “${req.text.length > 60 ? `${req.text.slice(0, 57)}…` : req.text}”`);
    }
    let bonus = (hasNumber(a.text) ? 0.12 : 0) * recencyOf(role, now);
    if (hasNumber(a.text)) reasons.push("Has a measurable result");
    if (seniority.rank >= 3 && LEADERSHIP.test(a.text)) {
      bonus += 0.1;
      reasons.push("Shows leadership for a senior role");
    }
    const r: Ranked = { a, ownerId, rel: 0, reqs: new Set(ev?.requirementIds ?? []), reasons };
    raw.push({ r, e: (ev?.score ?? 0) * recencyOf(role, now), t: wording.score * recencyOf(role, now), bonus });
  };
  for (const role of lib.roles) for (const a of role.achievements) add(a, role.id, role);
  for (const p of lib.projects) for (const a of p.achievements) add(a, p.id);
  const maxE = Math.max(1e-9, ...raw.map((x) => x.e));
  const maxT = Math.max(1e-9, ...raw.map((x) => x.t));
  for (const x of raw) {
    x.r.rel = Math.min(1, 0.6 * (x.e / maxE) + 0.3 * (x.t / maxT) + x.bonus);
    out.set(x.r.a.id, x.r);
  }
  return out;
}

/** The share of a line's requirements that lines already taken prove (1: it adds nothing new). */
function redundancy(reqs: Set<string>, proven: Set<string>): number {
  if (!reqs.size) return 0;
  let n = 0;
  for (const x of reqs) if (proven.has(x)) n++;
  return n / reqs.size;
}

/**
 * Maximal marginal relevance: take the most relevant line, then each next
 * line by its relevance, discounted by how much it repeats lines already
 * taken (in wording, or in the requirements it proves) and, less, by
 * requirements proven elsewhere on the resume. The discount scales with
 * relevance, so a relevant line that overlaps still beats an irrelevant one,
 * but a line that adds something new beats one that only repeats.
 */
export function pickMMR<T extends { rel: number; text: string; reqs: Set<string> }>(items: T[], k: number, covered = new Set<string>(), penalty = 0.6): T[] {
  const pool = [...items];
  const picked: T[] = [];
  const proven = new Set<string>();
  while (picked.length < k && pool.length) {
    let best = -Infinity;
    let at = 0;
    pool.forEach((c, i) => {
      const repeat = Math.max(redundancy(c.reqs, proven), ...picked.map((p) => similarity(c.text, p.text)), 0);
      const elsewhere = c.reqs.size ? [...c.reqs].filter((r) => covered.has(r)).length / c.reqs.size : 0;
      const v = c.rel * (1 - penalty * repeat - 0.15 * elsewhere);
      if (v > best + 1e-12) {
        best = v;
        at = i;
      }
    });
    const [next] = pool.splice(at, 1);
    // A near-copy of a line already taken is never worth a slot.
    if (picked.some((p) => similarity(p.text, next.text) >= 0.72)) continue;
    picked.push(next);
    next.reqs.forEach((r) => {
      covered.add(r);
      proven.add(r);
    });
  }
  return picked;
}

// ---------------------------------------------------------------------------
// Variants: headlines and summaries
// ---------------------------------------------------------------------------

function rankVariants(list: { id: string; text: string }[], job: JobProfile, w: Weights, boostTitle: boolean): Alternative[] {
  const titleTerms = new Set(termsOf(job.title));
  const scored = list
    .filter((v) => v.text.trim())
    .map((v) => {
      const wording = wordingScore(v.text, w);
      const skills = [...job.requiredSkills, ...job.preferredSkills].filter((s) => mentions(v.text, s));
      const titleHit = termsOf(v.text).filter((t) => titleTerms.has(t)).length / Math.max(1, titleTerms.size);
      const raw = wording.score + skills.length * 0.5 + (boostTitle ? titleHit * 3 : titleHit);
      const reasons = [...(titleHit ? ["Close to the job title"] : []), ...(skills.length ? [`Names ${skills.slice(0, 3).join(", ")}`] : [])];
      return { id: v.id, text: v.text, raw, reasons };
    });
  const max = Math.max(1e-9, ...scored.map((s) => s.raw));
  return scored.map((s) => ({ id: s.id, text: s.text, relevance: Math.round((s.raw / max) * 100), reasons: s.reasons })).sort((a, b) => b.relevance - a.relevance);
}

// ---------------------------------------------------------------------------
// Letter
// ---------------------------------------------------------------------------

/** Fill {company} and {role} in a user's paragraph. Unknown values leave neutral wording. */
export function fillPlaceholders(text: string, job: Pick<JobProfile, "title" | "company">): string {
  return text
    .replace(/\{company\}/gi, job.company || "your team")
    .replace(/\{(role|title|position)\}/gi, job.title || "this role");
}

/** Who a letter is addressed to. */
export const greetingFor = (company: string) => (company ? `Dear ${company} hiring team,` : "Dear hiring team,");

const lowerFirst = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);
const stripEnd = (s: string) => s.trim().replace(/[.;]+$/, "");

/**
 * A paragraph around one of the user's own achievements. Only facts from the
 * library: role, company and the line itself. `again` is true when the
 * paragraph before was from the same role, so it doesn't repeat the lead-in.
 */
function paragraphFromAchievement(a: Achievement, role: Role | undefined, again = false): string {
  const text = stripEnd(a.text);
  const first = words(text)[0] ?? "";
  const where = again ? "In the same role" : role ? `As ${role.title || "part of the team"}${role.company ? ` at ${role.company}` : ""}` : "In one of my projects";
  return ACTION_VERBS.has(first) ? `${where}, I ${lowerFirst(text)}.` : `${where}: ${text}.`;
}

function buildLetter(lib: CareerLibrary, job: JobProfile, ranked: Ranked[], picked: Set<string>, w: Weights, now: Date): { letter: Letter; alternatives: Record<LetterPart, Alternative[]> } {
  const byPart = (part: LetterPart) => rankVariants((lib.letterParagraphs ?? []).filter((p) => p.part === part), job, w, false);
  const alternatives: Record<LetterPart, Alternative[]> = { opening: byPart("opening"), body: byPart("body"), closing: byPart("closing") };
  const roles = sortRoles(lib.roles);
  const recent = roles[0];
  const years = Math.floor(yearsOfExperience(lib.roles, now));
  const role = job.title || "this role";
  const company = job.company;
  const blocks: LetterBlock[] = [];

  const opening = alternatives.opening[0];
  if (opening) blocks.push({ id: uid(), part: "opening", text: fillPlaceholders(opening.text, job), source: "library", sourceId: opening.id });
  else {
    const facts = recent
      ? ` I bring ${years >= 1 ? `${years} year${years === 1 ? "" : "s"} of experience` : "hands-on experience"}, most recently as ${recent.title || "a member of the team"}${recent.company ? ` at ${recent.company}` : ""}.`
      : "";
    blocks.push({ id: uid(), part: "opening", text: `I'm applying for the ${role} position${company ? ` at ${company}` : ""}.${facts}`, source: "template" });
  }

  // Body: the user's own paragraphs that fit, then their strongest resume lines
  // that fit, then, for a posting that little matches, their other paragraphs
  // and resume lines, so a letter is never just an opening and a closing.
  const bodies = alternatives.body.filter((b) => b.relevance > 0).slice(0, 2);
  for (const b of bodies) blocks.push({ id: uid(), part: "body", text: fillPlaceholders(b.text, job), source: "library", sourceId: b.id });
  const roleById = new Map(lib.roles.map((r) => [r.id, r]));
  const used = new Set<string>();
  let last = "";
  const fromResume = (minRel: number) => {
    const need = 2 - blocks.filter((b) => b.part === "body").length;
    if (need <= 0) return;
    // Strongest achievements already on the resume, from different requirements.
    const pool = ranked.filter((r) => picked.has(r.a.id) && r.rel >= minRel && !used.has(r.a.id)).map((r) => ({ ...r, text: r.a.text }));
    for (const r of pickMMR(pool, need, new Set(), 0.8)) {
      const role = roleById.get(r.ownerId);
      blocks.push({ id: uid(), part: "body", text: paragraphFromAchievement(r.a, role, !!role && last === r.ownerId), source: "resume", sourceId: r.a.id });
      used.add(r.a.id);
      last = r.ownerId;
    }
  };
  fromResume(Number.MIN_VALUE);
  for (const b of alternatives.body) {
    if (blocks.filter((x) => x.part === "body").length >= 2) break;
    if (bodies.includes(b)) continue;
    blocks.push({ id: uid(), part: "body", text: fillPlaceholders(b.text, job), source: "library", sourceId: b.id });
  }
  fromResume(0);

  const closing = alternatives.closing[0];
  if (closing) blocks.push({ id: uid(), part: "closing", text: fillPlaceholders(closing.text, job), source: "library", sourceId: closing.id });
  else
    blocks.push({
      id: uid(),
      part: "closing",
      text: `Thank you for considering my application. I'd welcome the chance to talk about the ${role} role${company ? ` and how I can help ${company}` : ""}.`,
      source: "template",
    });

  return {
    letter: { greeting: greetingFor(company), blocks, signoff: "Sincerely,", name: lib.profile.name },
    alternatives,
  };
}

/** The letter as plain text, ready to copy or email. */
export function letterText(letter: Letter): string {
  return [letter.greeting, ...letter.blocks.map((b) => b.text), [letter.signoff, letter.name].filter(Boolean).join("\n")].filter((x) => x.trim()).join("\n\n");
}

// ---------------------------------------------------------------------------
// Generate
// ---------------------------------------------------------------------------

/** Lines per role: more for recent roles, fewer for old ones, within about two pages. */
function linesFor(index: number, role: Role, now: Date): number {
  const end = role.end && !/present|current|now/i.test(role.end) ? Number(role.end.match(/(19|20)\d{2}/)?.[0]) : now.getFullYear();
  if (end && now.getFullYear() - end > 10) return 2;
  return index === 0 ? 5 : index === 1 ? 4 : 3;
}
const LINE_BUDGET = 20;

const toBullet = (a: Achievement): DraftBullet => ({ id: uid(), text: a.text, sourceId: a.id });
const toAlt = (r: Ranked): Alternative => ({ id: r.a.id, text: r.a.text, relevance: Math.round(r.rel * 100), reasons: r.reasons });

/** Every line with its other wordings right after it. A wording ranks with the line it rewords. */
const withWordings = (items: Ranked[]): Alternative[] =>
  items.flatMap((r) => [
    toAlt(r),
    ...(r.a.variants ?? [])
      .filter((v) => v.text.trim())
      .map((v, i): Alternative => ({ id: `${r.a.id}~${i}`, of: r.a.id, text: v.text, relevance: Math.round(r.rel * 100), reasons: ["Your other wording of this line", ...r.reasons] })),
  ]);

export function generate(posting: string, library: CareerLibrary, opts: GenerateOptions = {}): Generated {
  // Items marked review, planned and the like stay in the library but out of packets.
  const lib = usableLibrary(library);
  const now = opts.now != null ? new Date(opts.now) : new Date();
  const parsed = parseJob(posting, opts.ignored ?? []);
  const job: JobProfile = { ...parsed, title: opts.title || parsed.title, company: opts.company || parsed.company };
  const seniority = seniorityOf(job);
  const report = matchCareer(job, lib, { now });
  const corpus = [...lib.roles.flatMap((r) => r.achievements.map((a) => a.text)), ...lib.projects.flatMap((p) => p.achievements.map((a) => a.text)), ...lib.summaries.map((s) => s.text)];
  const w = postingWeights(job, corpus);
  const ranked = rankAchievements(lib, job, report, w, seniority, now);
  const covered = new Set<string>();
  const picked = new Set<string>();
  const bulletAlts: Record<string, Alternative[]> = {};
  const pool: Record<string, Alternative[]> = {};
  let budget = LINE_BUDGET;

  const roles: DraftRole[] = sortRoles(lib.roles).map((role, i) => {
    const items = role.achievements.filter((a) => a.text.trim()).map((a) => ({ ...ranked.get(a.id)!, text: a.text }));
    const k = Math.max(Math.min(2, items.length), Math.min(linesFor(i, role, now), budget));
    const chosen = pickMMR(items.sort((a, b) => b.rel - a.rel), k, covered);
    budget -= chosen.length;
    chosen.forEach((c) => picked.add(c.a.id));
    bulletAlts[role.id] = items.filter((x) => !picked.has(x.a.id)).sort((a, b) => b.rel - a.rel).map(toAlt);
    pool[role.id] = withWordings(items);
    return { roleId: role.id, title: role.title, company: role.company, location: role.location, start: role.start, end: role.end, include: chosen.length > 0, bullets: chosen.map((c) => toBullet(c.a)) };
  });

  const relevantProjects = new Set(report.projects.map((p) => p.project.id));
  const projects: DraftProject[] = lib.projects.map((p) => {
    const items = p.achievements.filter((a) => a.text.trim()).map((a) => ({ ...ranked.get(a.id)!, text: a.text }));
    const chosen = pickMMR(items.sort((a, b) => b.rel - a.rel), 2, covered);
    chosen.forEach((c) => picked.add(c.a.id));
    bulletAlts[p.id] = items.filter((x) => !picked.has(x.a.id)).sort((a, b) => b.rel - a.rel).map(toAlt);
    pool[p.id] = withWordings(items);
    return { projectId: p.id, name: p.name, link: p.link, description: p.description, include: relevantProjects.has(p.id), bullets: chosen.map((c) => toBullet(c.a)) };
  });

  const headlines = rankVariants(lib.headlines, job, w, true);
  const summaries = rankVariants(lib.summaries, job, w, false);
  const recent = sortRoles(lib.roles)[0];
  const draft: Draft = {
    headline: headlines[0]?.text ?? recent?.title ?? "",
    summary: summaries[0]?.text ?? suggestedSummary(lib, job, report, now),
    roles,
    projects,
    skills: orderSkills(lib, job, report),
    credentials: lib.credentials.map((c) => ({ ...c, include: true })),
  };
  const id = opts.id ?? uid();
  const stamp = now.getTime();
  const resume = draftToResume(draft, lib, { id, job: { title: job.title, company: job.company, url: opts.url ?? "", posting }, createdAt: stamp, updatedAt: stamp });
  const score = scoreResume(resume, job);
  const { letter, alternatives: letterAlts } = buildLetter(lib, job, [...ranked.values()], picked, w, now);

  return {
    job,
    seniority,
    draft,
    resume,
    letter,
    score,
    matched: { skills: report.matchingSkills, related: report.relatedSkills.map((r) => ({ skill: r.skill, via: r.via })), missing: report.missingSkills },
    alternatives: { bullets: bulletAlts, pool, headlines, summaries, letter: letterAlts },
  };
}

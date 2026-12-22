import { uid } from "../resume.ts";
import { DUPLICATE_THRESHOLD, jaccard, normalizeText, similarity, tokenSet } from "./text.ts";
import { skillsIn } from "./skills.ts";

/**
 * The career library: canonical facts about a person's working life.
 *
 * It is the reusable source every application draws from. Applications copy
 * what they need into their own draft, so tailoring wording for one job
 * never rewrites these facts or any earlier application.
 */

export type Origin = "import" | "manual" | "application" | "legacy" | "sample";

export interface Achievement {
  id: string;
  text: string;
  /** Canonical skill names detected in the text or added by the user. */
  skills: string[];
  origin: Origin;
  createdAt: number;
  updatedAt: number;
  /** Ids of applications that used this achievement. */
  usedIn: string[];
  /** Alternative wordings written for specific applications. */
  variants: { text: string; appId: string; at: number }[];
  /** Informational labels from an import, e.g. "status: review". Never used to pick content. */
  tags?: string[];
}

export interface Role {
  id: string;
  company: string;
  title: string;
  location: string;
  start: string;
  end: string;
  achievements: Achievement[];
  /** Informational labels from an import, e.g. "status: review". Never used to pick content. */
  tags?: string[];
}

export interface Project {
  id: string;
  name: string;
  link: string;
  description: string;
  achievements: Achievement[];
  /** Informational labels from an import, e.g. "status: review". Never used to pick content. */
  tags?: string[];
}

export interface Credential {
  id: string;
  kind: "education" | "certification";
  /** Degree or certificate name. */
  title: string;
  /** School or issuing body. */
  org: string;
  year: string;
  /** Informational labels from an import, e.g. "status: review". Never used to pick content. */
  tags?: string[];
}

/** A reusable summary or headline. */
export interface Variant {
  id: string;
  text: string;
  /** What it was written for, e.g. "Platform Engineer – Acme". */
  label: string;
  createdAt: number;
  usedIn: string[];
  /** Informational labels from an import, e.g. "status: review". Never used to pick content. */
  tags?: string[];
}

/** Where a cover letter paragraph goes. */
export type LetterPart = "opening" | "body" | "closing";
export const LETTER_PARTS: LetterPart[] = ["opening", "body", "closing"];

/**
 * A reusable cover letter paragraph, written by the user. Letters are put
 * together from these and never claim anything they don't say.
 */
export interface LetterParagraph extends Variant {
  part: LetterPart;
  /** Skills or topics it speaks to, used to pick it for a posting. */
  skills: string[];
}

export interface Profile {
  name: string;
  email: string;
  phone: string;
  location: string;
  links: string[];
}

export interface CareerLibrary {
  version: 2;
  profile: Profile;
  headlines: Variant[];
  summaries: Variant[];
  roles: Role[];
  projects: Project[];
  /** Achievements not linked to a role or project yet. */
  loose: Achievement[];
  skills: string[];
  credentials: Credential[];
  /** Cover letter paragraphs. Libraries saved before this existed have none. */
  letterParagraphs: LetterParagraph[];
  /** Informational labels per skill, keyed by lower-case skill name. */
  skillTags?: Record<string, string[]>;
  updatedAt: number;
}

export function emptyLibrary(): CareerLibrary {
  return {
    version: 2,
    profile: { name: "", email: "", phone: "", location: "", links: [] },
    headlines: [],
    summaries: [],
    roles: [],
    projects: [],
    loose: [],
    skills: [],
    credentials: [],
    letterParagraphs: [],
    updatedAt: 0,
  };
}

export function newAchievement(text: string, origin: Origin, extraSkills: string[] = []): Achievement {
  const now = Date.now();
  const clean = text.trim().replace(/^[-*•·●▪◦]\s*/, "");
  return {
    id: uid(),
    text: clean,
    skills: [...new Set([...skillsIn(clean), ...extraSkills])],
    origin,
    createdAt: now,
    updatedAt: now,
    usedIn: [],
    variants: [],
  };
}

export function newRole(p: Partial<Omit<Role, "achievements">> = {}, bullets: string[] = [], origin: Origin = "manual"): Role {
  return {
    id: p.id || uid(),
    company: p.company ?? "",
    title: p.title ?? "",
    location: p.location ?? "",
    start: p.start ?? "",
    end: p.end ?? "",
    achievements: bullets.filter((b) => b.trim()).map((b) => newAchievement(b, origin)),
  };
}

export function newProject(p: Partial<Omit<Project, "achievements">> = {}, bullets: string[] = [], origin: Origin = "manual"): Project {
  return {
    id: p.id || uid(),
    name: p.name ?? "",
    link: p.link ?? "",
    description: p.description ?? "",
    achievements: bullets.filter((b) => b.trim()).map((b) => newAchievement(b, origin)),
  };
}

export function newVariant(text: string, label = ""): Variant {
  return { id: uid(), text: text.trim(), label, createdAt: Date.now(), usedIn: [] };
}

export function newCredential(kind: Credential["kind"], title: string, org = "", year = ""): Credential {
  return { id: uid(), kind, title: title.trim(), org: org.trim(), year: year.trim() };
}

// ---------------------------------------------------------------------------
// Status tags
// ---------------------------------------------------------------------------

/** Statuses that mean "use it". Any other status (review, planned…) holds an item back from packets. */
export const USABLE_STATUSES = ["ready", "done", "complete", "completed", "confirmed", "verified", "approved"];
/** Statuses offered when changing one in the library. */
export const STATUS_CHOICES = ["ready", "done", "review", "planned"];
const STATUS_TAG = /^status:\s*(.+)$/i;

/** The status in an item's tags, lower-cased, or null when it has none. */
export function statusOf(tags: string[] | undefined): string | null {
  for (const t of tags ?? []) {
    const m = t.match(STATUS_TAG);
    if (m) return m[1].trim().toLowerCase();
  }
  return null;
}

export const isStatusTag = (tag: string) => STATUS_TAG.test(tag);

/** True when an item's status says not to use it yet. Items without a status are usable. */
export function isHeld(tags: string[] | undefined): boolean {
  const s = statusOf(tags);
  return s != null && !USABLE_STATUSES.includes(s);
}

/** A placeholder other than {company} and {role} that a letter can't fill. */
const UNFILLABLE = /\{(?!(?:company|role|title|position)\})\w+\}/i;

/**
 * The library as packets see it: items whose status holds them back are left
 * out (a held role or project takes its lines with it), and so are letter
 * paragraphs with placeholders Elevé can't fill. The library itself keeps them.
 */
export function usableLibrary(lib: CareerLibrary): CareerLibrary {
  const ok = (x: { tags?: string[] }) => !isHeld(x.tags);
  const lines = (list: Achievement[]) => list.filter(ok);
  return {
    ...lib,
    headlines: lib.headlines.filter(ok),
    summaries: lib.summaries.filter(ok),
    roles: lib.roles.filter(ok).map((r) => ({ ...r, achievements: lines(r.achievements) })),
    projects: lib.projects.filter(ok).map((p) => ({ ...p, achievements: lines(p.achievements) })),
    loose: lines(lib.loose),
    skills: lib.skills.filter((s) => !isHeld(lib.skillTags?.[s.toLowerCase()])),
    credentials: lib.credentials.filter(ok),
    letterParagraphs: (lib.letterParagraphs ?? []).filter((p) => ok(p) && !UNFILLABLE.test(p.text)),
  };
}

// ---------------------------------------------------------------------------
// Queries
// ---------------------------------------------------------------------------

export type EvidenceOwner =
  | { kind: "role"; role: Role }
  | { kind: "project"; project: Project }
  | { kind: "loose" };

export interface LocatedAchievement {
  achievement: Achievement;
  owner: EvidenceOwner;
  /** Human label for where this came from, e.g. "Senior Engineer, Northwind". */
  where: string;
}

export function roleLabel(r: Pick<Role, "title" | "company">): string {
  return [r.title, r.company].filter(Boolean).join(", ") || "Untitled role";
}

/** Every achievement in the library with its owner. */
export function allAchievements(lib: CareerLibrary): LocatedAchievement[] {
  return [
    ...lib.roles.flatMap((role) => role.achievements.map((achievement) => ({ achievement, owner: { kind: "role", role } as EvidenceOwner, where: roleLabel(role) }))),
    ...lib.projects.flatMap((project) =>
      project.achievements.map((achievement) => ({ achievement, owner: { kind: "project", project } as EvidenceOwner, where: project.name || "Project" })),
    ),
    ...lib.loose.map((achievement) => ({ achievement, owner: { kind: "loose" } as EvidenceOwner, where: "Other achievements" })),
  ];
}

export function findAchievement(lib: CareerLibrary, id: string): LocatedAchievement | undefined {
  return allAchievements(lib).find((a) => a.achievement.id === id);
}

export function isLibraryEmpty(lib: CareerLibrary): boolean {
  return !lib.roles.length && !lib.projects.length && !lib.loose.length && !lib.skills.length && !lib.summaries.length;
}

/** Nothing at all in it, not even a name: `isLibraryEmpty` only asks whether there's anything to build a resume from. */
export function holdsNothing(lib: CareerLibrary): boolean {
  const { name, email, phone, location, links } = lib.profile;
  return isLibraryEmpty(lib) && !lib.headlines.length && !lib.letterParagraphs?.length && !lib.credentials.length && ![name, email, phone, location, ...links].some((x) => x.trim());
}

export function librarySize(lib: CareerLibrary) {
  return {
    roles: lib.roles.length,
    projects: lib.projects.length,
    achievements: allAchievements(lib).length,
    skills: lib.skills.length,
    credentials: lib.credentials.length,
  };
}

/** Parse a resume-style date ("Mar 2021", "2021", "03/2021", "Present") to a fractional year. */
export function parseYear(s: string, now = new Date()): number | null {
  const t = s.trim().toLowerCase();
  if (!t) return null;
  if (/present|current|now|today/.test(t)) return now.getFullYear() + now.getMonth() / 12;
  const y = t.match(/(19|20)\d{2}/);
  if (!y) return null;
  const months = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
  const mName = months.findIndex((m) => t.includes(m));
  const mNum = t.match(/^(\d{1,2})[/.-]/);
  const month = mName >= 0 ? mName : mNum ? Math.min(11, Number(mNum[1]) - 1) : 0;
  return Number(y[0]) + month / 12;
}

/** Total years of experience, merging overlapping roles. */
export function yearsOfExperience(roles: Pick<Role, "start" | "end">[], now = new Date()): number {
  const spans = roles
    .map((r) => [parseYear(r.start, now), parseYear(r.end || "present", now)] as const)
    .filter((s): s is readonly [number, number] => s[0] != null && s[1] != null && s[1] >= s[0])
    .sort((a, b) => a[0] - b[0]);
  let total = 0;
  let cur: [number, number] | null = null;
  for (const [a, b] of spans) {
    if (!cur || a > cur[1]) {
      if (cur) total += cur[1] - cur[0];
      cur = [a, b];
    } else cur[1] = Math.max(cur[1], b);
  }
  if (cur) total += cur[1] - cur[0];
  return Math.round(total * 10) / 10;
}

/** Most recent first, by end date then start date. */
export function sortRoles<T extends Pick<Role, "start" | "end">>(roles: T[]): T[] {
  const key = (r: T) => (parseYear(r.end || "present") ?? 0) * 100 + (parseYear(r.start) ?? 0);
  return roles.map((r, i) => ({ r, i, k: key(r) })).sort((a, b) => b.k - a.k || a.i - b.i).map((x) => x.r);
}

// ---------------------------------------------------------------------------
// Duplicate detection
// ---------------------------------------------------------------------------

export interface DuplicateHit {
  located: LocatedAchievement;
  similarity: number;
}

/** Achievements that say nearly the same thing as `text`. */
export function findSimilarAchievements(lib: CareerLibrary, text: string, threshold = DUPLICATE_THRESHOLD): DuplicateHit[] {
  return allAchievements(lib)
    .map((located) => ({ located, similarity: similarity(located.achievement.text, text) }))
    .filter((h) => h.similarity >= threshold)
    .sort((a, b) => b.similarity - a.similarity);
}

type RoleIdentity = Pick<Role, "company" | "title"> & Partial<Pick<Role, "start" | "end">>;

/** A role's date span, or null when its start isn't a date we can read. */
function span(r: RoleIdentity): [number, number] | null {
  const start = parseYear(r.start ?? "");
  if (start == null) return null;
  const end = parseYear(r.end || "present") ?? start;
  return [start, Math.max(start, end)];
}

/**
 * Are two roles the same job? Same company, and either the same title with
 * dates that don't rule it out, or a similar title over overlapping dates.
 * Separate stints (a rehire years later, "Engineer" 2011–2012 and 2021–2023)
 * and promotions with similar titles over different years stay separate.
 */
export function sameRole(a: RoleIdentity, b: RoleIdentity): boolean {
  if (normalizeText(a.company) !== normalizeText(b.company)) return false;
  const exactTitle = normalizeText(a.title) === normalizeText(b.title);
  if (!exactTitle && similarity(a.title, b.title) < 0.5) return false;
  const sa = span(a);
  const sb = span(b);
  // The same title may touch or slightly overrun (month-level dates are
  // imprecise); a similar title must truly overlap, so a promotion that
  // starts the year the old title ended stays its own role.
  const slack = exactTitle ? 0.25 : -0.01;
  if (sa && sb) return sa[0] <= sb[1] + slack && sb[0] <= sa[1] + slack;
  // Without dates on both sides only an identical title is a safe match.
  return exactTitle;
}

/** Case-insensitive unique skill list, keeping the first spelling. */
export function uniqueSkills(list: string[]): string[] {
  const seen = new Set<string>();
  return list
    .map((s) => s.trim())
    .filter((s) => {
      const k = s.toLowerCase();
      if (!s || seen.has(k)) return false;
      seen.add(k);
      return true;
    });
}

/**
 * Near-duplicate lookup over a growing list of texts: an exact match on
 * normalized text, or token overlap (Jaccard) at or above the duplicate
 * threshold. Only texts sharing a token are compared.
 */
class DuplicateIndex {
  private exact = new Set<string>();
  private sets: Set<string>[] = [];
  private byToken = new Map<string, number[]>();
  constructor(texts: string[]) {
    texts.forEach((t) => this.add(t));
  }
  add(text: string) {
    this.exact.add(normalizeText(text));
    const set = tokenSet(text);
    const i = this.sets.push(set) - 1;
    for (const t of set) {
      const list = this.byToken.get(t);
      if (list) list.push(i);
      else this.byToken.set(t, [i]);
    }
  }
  has(text: string): boolean {
    if (this.exact.has(normalizeText(text))) return true;
    const set = tokenSet(text);
    const seen = new Set<number>();
    for (const t of set) {
      for (const i of this.byToken.get(t) ?? []) {
        if (seen.has(i)) continue;
        seen.add(i);
        if (jaccard(set, this.sets[i]) >= DUPLICATE_THRESHOLD) return true;
      }
    }
    return false;
  }
}

export interface MergeReport {
  rolesAdded: number;
  achievementsAdded: number;
  duplicatesSkipped: number;
  skillsAdded: number;
  projectsAdded: number;
  credentialsAdded: number;
  letterParagraphsAdded: number;
}

function mergeTags(target: { tags?: string[] }, tags: string[] | undefined) {
  if (tags?.length) target.tags = uniqueSkills([...(target.tags ?? []), ...tags]);
}

/**
 * Merge `incoming` into `base` without creating duplicates: roles with the
 * same company and title are combined, near-identical achievements are
 * skipped, and skills are de-duplicated case-insensitively.
 */
export function mergeLibraries(base: CareerLibrary, incoming: CareerLibrary): { library: CareerLibrary; report: MergeReport } {
  const lib: CareerLibrary = structuredClone(base);
  const report: MergeReport = { rolesAdded: 0, achievementsAdded: 0, duplicatesSkipped: 0, skillsAdded: 0, projectsAdded: 0, credentialsAdded: 0, letterParagraphsAdded: 0 };
  // Duplicate checks against everything already in the library, indexed once
  // (normalized text and token sets) instead of re-tokenizing the whole
  // library for every incoming achievement. Same rule as `similarity`.
  const index = new DuplicateIndex(allAchievements(lib).map((x) => x.achievement.text));
  const addAchievements = (target: Achievement[], items: Achievement[]) => {
    for (const a of items) {
      if (index.has(a.text)) report.duplicatesSkipped++;
      else {
        target.push(a);
        index.add(a.text);
        report.achievementsAdded++;
      }
    }
  };

  for (const p of ["name", "email", "phone", "location"] as const) if (!lib.profile[p] && incoming.profile[p]) lib.profile[p] = incoming.profile[p];
  lib.profile.links = uniqueSkills([...lib.profile.links, ...incoming.profile.links]);

  for (const role of incoming.roles) {
    const existing = lib.roles.find((r) => sameRole(r, role));
    if (existing) {
      for (const k of ["location", "start", "end"] as const) if (!existing[k] && role[k]) existing[k] = role[k];
      mergeTags(existing, role.tags);
      addAchievements(existing.achievements, role.achievements);
    } else {
      const copy = { ...role, achievements: [] as Achievement[] };
      lib.roles.push(copy);
      report.rolesAdded++;
      addAchievements(copy.achievements, role.achievements);
    }
  }
  for (const project of incoming.projects) {
    const existing = lib.projects.find((p) => normalizeText(p.name) === normalizeText(project.name));
    if (existing) {
      mergeTags(existing, project.tags);
      addAchievements(existing.achievements, project.achievements);
    }
    else {
      const copy = { ...project, achievements: [] as Achievement[] };
      lib.projects.push(copy);
      report.projectsAdded++;
      addAchievements(copy.achievements, project.achievements);
    }
  }
  addAchievements(lib.loose, incoming.loose);

  const before = lib.skills.length;
  const had = new Set(lib.skills.map((s) => s.toLowerCase()));
  lib.skills = uniqueSkills([...lib.skills, ...incoming.skills]);
  report.skillsAdded = lib.skills.length - before;
  for (const [k, tags] of Object.entries(incoming.skillTags ?? {})) {
    // A skill already here keeps its status: importing a resume must not hold back one that's in use.
    const merged = uniqueSkills([...(lib.skillTags?.[k] ?? []), ...(had.has(k) ? tags.filter((t) => !isStatusTag(t)) : tags)]);
    if (merged.length) lib.skillTags = { ...lib.skillTags, [k]: merged };
  }

  for (const c of incoming.credentials) {
    if (!lib.credentials.some((x) => normalizeText(x.title) === normalizeText(c.title))) {
      lib.credentials.push(c);
      report.credentialsAdded++;
    } else report.duplicatesSkipped++;
  }
  for (const v of incoming.summaries) {
    if (!lib.summaries.some((x) => similarity(x.text, v.text) >= 0.9)) lib.summaries.push(v);
    else report.duplicatesSkipped++;
  }
  for (const v of incoming.headlines) {
    if (!lib.headlines.some((x) => normalizeText(x.text) === normalizeText(v.text))) lib.headlines.push(v);
    else report.duplicatesSkipped++;
  }
  lib.letterParagraphs ??= [];
  for (const p of incoming.letterParagraphs ?? []) {
    if (lib.letterParagraphs.some((x) => similarity(x.text, p.text) >= 0.9)) {
      report.duplicatesSkipped++;
      continue;
    }
    lib.letterParagraphs.push(p);
    report.letterParagraphsAdded++;
  }
  lib.roles = sortRoles(lib.roles);
  lib.updatedAt = Date.now();
  return { library: lib, report };
}

/**
 * Fill in missing fields so older or hand-edited data still loads. Records
 * that can't be used (an achievement whose text isn't text, a credential of
 * an unknown kind, a role that isn't an object) are dropped and counted in
 * `skipped`.
 */
export function normalizeLibrary(input: unknown, skipped: { count: number } = { count: 0 }): CareerLibrary {
  const base = emptyLibrary();
  if (!input || typeof input !== "object" || Array.isArray(input)) return base;
  const i = input as Record<string, unknown>;
  const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
  const str = (v: unknown) => (typeof v === "string" ? v : typeof v === "number" ? String(v) : "");
  const num = (v: unknown, d: number) => (typeof v === "number" && Number.isFinite(v) ? v : d);
  const strings = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);
  /** Keep the items `make` accepts; count the rest as skipped. */
  const list = <T>(v: unknown, make: (x: Record<string, unknown>) => T | null): T[] => {
    if (!Array.isArray(v)) return [];
    const out: T[] = [];
    for (const x of v) {
      const made = isObj(x) ? make(x) : null;
      if (made) out.push(made);
      else skipped.count++;
    }
    return out;
  };
  const now = Date.now();
  /** `{ tags }` when there are any, so untagged records keep their old shape. */
  const tagsOf = (x: Record<string, unknown>) => {
    const tags = strings(x.tags).filter((t) => t.trim());
    return tags.length ? { tags } : {};
  };
  const ach = (a: Record<string, unknown>): Achievement | null => {
    // Text may be blank while someone is still typing it; it must be text.
    if (typeof a.text !== "string") return null;
    const text = a.text;
    return {
      id: str(a.id) || uid(),
      text,
      skills: strings(a.skills),
      origin: (["import", "manual", "application", "legacy", "sample"].includes(a.origin as string) ? a.origin : "manual") as Origin,
      createdAt: num(a.createdAt, now),
      updatedAt: num(a.updatedAt, now),
      usedIn: strings(a.usedIn),
      variants: list(a.variants, (v) => (typeof v.text === "string" ? { text: str(v.text), appId: str(v.appId), at: num(v.at, now) } : null)),
      ...tagsOf(a),
    };
  };
  const variant = (v: Record<string, unknown>): Variant | null =>
    typeof v.text === "string" ? { id: str(v.id) || uid(), text: str(v.text), label: str(v.label), createdAt: num(v.createdAt, now), usedIn: strings(v.usedIn), ...tagsOf(v) } : null;
  const profile = isObj(i.profile) ? i.profile : {};
  return {
    version: 2,
    profile: { name: str(profile.name), email: str(profile.email), phone: str(profile.phone), location: str(profile.location), links: strings(profile.links) },
    headlines: list(i.headlines, variant),
    summaries: list(i.summaries, variant),
    roles: list(i.roles, (r) => ({
      ...newRole({ id: str(r.id) || undefined, company: str(r.company), title: str(r.title), location: str(r.location), start: str(r.start), end: str(r.end) }),
      achievements: list(r.achievements, ach),
      ...tagsOf(r),
    })),
    projects: list(i.projects, (p) => ({
      ...newProject({ id: str(p.id) || undefined, name: str(p.name), link: str(p.link), description: str(p.description) }),
      achievements: list(p.achievements, ach),
      ...tagsOf(p),
    })),
    loose: list(i.loose, ach),
    skills: strings(i.skills),
    credentials: list(i.credentials, (c) =>
      typeof c.title === "string" && (c.kind === "education" || c.kind === "certification")
        ? { id: str(c.id) || uid(), kind: c.kind, title: str(c.title), org: str(c.org), year: str(c.year), ...tagsOf(c) }
        : null,
    ),
    letterParagraphs: list(i.letterParagraphs, (p) => {
      const v = variant(p);
      return v ? { ...v, part: LETTER_PARTS.includes(p.part as LetterPart) ? (p.part as LetterPart) : "body", skills: strings(p.skills) } : null;
    }),
    ...skillTagsOf(i.skillTags),
    updatedAt: num(i.updatedAt, 0),
  };

  function skillTagsOf(v: unknown): { skillTags?: Record<string, string[]> } {
    if (!isObj(v)) return {};
    const out: Record<string, string[]> = {};
    for (const [k, tags] of Object.entries(v)) {
      const list = strings(tags).filter((t) => t.trim());
      if (list.length) out[k.toLowerCase()] = list;
    }
    return Object.keys(out).length ? { skillTags: out } : {};
  }
}

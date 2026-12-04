import { uid } from "../resume.ts";
import { DUPLICATE_THRESHOLD, normalizeText, similarity } from "./text.ts";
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
}

export interface Role {
  id: string;
  company: string;
  title: string;
  location: string;
  start: string;
  end: string;
  achievements: Achievement[];
}

export interface Project {
  id: string;
  name: string;
  link: string;
  description: string;
  achievements: Achievement[];
}

export interface Credential {
  id: string;
  kind: "education" | "certification";
  /** Degree or certificate name. */
  title: string;
  /** School or issuing body. */
  org: string;
  year: string;
}

/** A reusable summary or headline. */
export interface Variant {
  id: string;
  text: string;
  /** What it was written for, e.g. "Platform Engineer – Acme". */
  label: string;
  createdAt: number;
  usedIn: string[];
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

export function sameRole(a: Pick<Role, "company" | "title">, b: Pick<Role, "company" | "title">): boolean {
  return normalizeText(a.company) === normalizeText(b.company) && (normalizeText(a.title) === normalizeText(b.title) || similarity(a.title, b.title) >= 0.5);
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

export interface MergeReport {
  rolesAdded: number;
  achievementsAdded: number;
  duplicatesSkipped: number;
  skillsAdded: number;
  projectsAdded: number;
  credentialsAdded: number;
}

/**
 * Merge `incoming` into `base` without creating duplicates: roles with the
 * same company and title are combined, near-identical achievements are
 * skipped, and skills are de-duplicated case-insensitively.
 */
export function mergeLibraries(base: CareerLibrary, incoming: CareerLibrary): { library: CareerLibrary; report: MergeReport } {
  const lib: CareerLibrary = structuredClone(base);
  const report: MergeReport = { rolesAdded: 0, achievementsAdded: 0, duplicatesSkipped: 0, skillsAdded: 0, projectsAdded: 0, credentialsAdded: 0 };
  const addAchievements = (target: Achievement[], items: Achievement[]) => {
    for (const a of items) {
      const dup = findSimilarAchievements(lib, a.text).length > 0 || target.some((t) => similarity(t.text, a.text) >= DUPLICATE_THRESHOLD);
      if (dup) report.duplicatesSkipped++;
      else {
        target.push(a);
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
    if (existing) addAchievements(existing.achievements, project.achievements);
    else {
      const copy = { ...project, achievements: [] as Achievement[] };
      lib.projects.push(copy);
      report.projectsAdded++;
      addAchievements(copy.achievements, project.achievements);
    }
  }
  addAchievements(lib.loose, incoming.loose);

  const before = lib.skills.length;
  lib.skills = uniqueSkills([...lib.skills, ...incoming.skills]);
  report.skillsAdded = lib.skills.length - before;

  for (const c of incoming.credentials) {
    if (!lib.credentials.some((x) => normalizeText(x.title) === normalizeText(c.title))) {
      lib.credentials.push(c);
      report.credentialsAdded++;
    }
  }
  for (const v of incoming.summaries) if (!lib.summaries.some((x) => similarity(x.text, v.text) >= 0.9)) lib.summaries.push(v);
  for (const v of incoming.headlines) if (!lib.headlines.some((x) => normalizeText(x.text) === normalizeText(v.text))) lib.headlines.push(v);
  lib.roles = sortRoles(lib.roles);
  lib.updatedAt = Date.now();
  return { library: lib, report };
}

/** Fill in missing fields so older or hand-edited data still loads. */
export function normalizeLibrary(input: unknown): CareerLibrary {
  const base = emptyLibrary();
  if (!input || typeof input !== "object") return base;
  const i = input as Partial<CareerLibrary>;
  const arr = <T>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : []);
  const ach = (a: Partial<Achievement>): Achievement => ({
    id: a.id || uid(),
    text: String(a.text ?? ""),
    skills: arr<string>(a.skills),
    origin: (a.origin as Origin) ?? "manual",
    createdAt: a.createdAt ?? Date.now(),
    updatedAt: a.updatedAt ?? Date.now(),
    usedIn: arr<string>(a.usedIn),
    variants: arr(a.variants),
  });
  return {
    version: 2,
    profile: { ...base.profile, ...(i.profile ?? {}), links: arr<string>(i.profile?.links) },
    headlines: arr<Variant>(i.headlines),
    summaries: arr<Variant>(i.summaries),
    roles: arr<Role>(i.roles).map((r) => ({ ...newRole(r), achievements: arr<Achievement>(r.achievements).map(ach) })),
    projects: arr<Project>(i.projects).map((p) => ({ ...newProject(p), achievements: arr<Achievement>(p.achievements).map(ach) })),
    loose: arr<Achievement>(i.loose).map(ach),
    skills: arr<string>(i.skills),
    credentials: arr<Credential>(i.credentials),
    updatedAt: i.updatedAt ?? 0,
  };
}

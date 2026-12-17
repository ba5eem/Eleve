import {
  allAchievements,
  findSimilarAchievements,
  isStatusTag,
  newAchievement,
  newCredential,
  newProject,
  newRole,
  newVariant,
  sortRoles,
  uniqueSkills,
  type Achievement,
  type CareerLibrary,
  type Credential,
  type LetterParagraph,
  type LetterPart,
  type Origin,
  type Profile,
  type Project,
  type Role,
} from "./career.ts";
import { canonicalSkill, skillsIn } from "./skills.ts";
import { normalizeText, similarity } from "./text.ts";

/**
 * Pure update functions for the career library. Each returns a new library
 * and never mutates its input, so stores can use them directly and tests can
 * check them in isolation.
 */

export type Target = { kind: "role"; id: string } | { kind: "project"; id: string } | { kind: "loose" };

const touch = (lib: CareerLibrary): CareerLibrary => ({ ...lib, updatedAt: Date.now() });

function mapAchievements(lib: CareerLibrary, fn: (list: Achievement[]) => Achievement[]): CareerLibrary {
  return touch({
    ...lib,
    roles: lib.roles.map((r) => ({ ...r, achievements: fn(r.achievements) })),
    projects: lib.projects.map((p) => ({ ...p, achievements: fn(p.achievements) })),
    loose: fn(lib.loose),
  });
}

export function addAchievement(lib: CareerLibrary, target: Target, text: string, origin: Origin = "manual", skills: string[] = []): { library: CareerLibrary; achievement: Achievement } {
  const achievement = newAchievement(text, origin, skills.map(canonicalSkill));
  const next = structuredClone(lib);
  if (target.kind === "role") {
    const r = next.roles.find((x) => x.id === target.id);
    if (r) r.achievements.unshift(achievement);
    else next.loose.unshift(achievement);
  } else if (target.kind === "project") {
    const p = next.projects.find((x) => x.id === target.id);
    if (p) p.achievements.unshift(achievement);
    else next.loose.unshift(achievement);
  } else next.loose.unshift(achievement);
  return { library: touch(next), achievement };
}

export function updateAchievement(lib: CareerLibrary, id: string, text: string): CareerLibrary {
  return mapAchievements(lib, (list) => list.map((a) => (a.id === id ? { ...a, text, skills: [...new Set([...skillsIn(text), ...a.skills.filter((s) => !skillsIn(a.text).includes(s))])], updatedAt: Date.now() } : a)));
}

export function removeAchievement(lib: CareerLibrary, id: string): CareerLibrary {
  return mapAchievements(lib, (list) => list.filter((a) => a.id !== id));
}

/** Move a line to a role, a project or the unassigned list, at the end. Unknown ids leave the library as it was. */
export function moveAchievement(lib: CareerLibrary, id: string, target: Target): CareerLibrary {
  const found = [...lib.roles.flatMap((r) => r.achievements), ...lib.projects.flatMap((p) => p.achievements), ...lib.loose].find((a) => a.id === id);
  if (!found) return lib;
  if (target.kind === "role" && !lib.roles.some((r) => r.id === target.id)) return lib;
  if (target.kind === "project" && !lib.projects.some((p) => p.id === target.id)) return lib;
  const without = mapAchievements(lib, (list) => list.filter((a) => a.id !== id));
  return touch({
    ...without,
    roles: without.roles.map((r) => (target.kind === "role" && r.id === target.id ? { ...r, achievements: [...r.achievements, found] } : r)),
    projects: without.projects.map((p) => (target.kind === "project" && p.id === target.id ? { ...p, achievements: [...p.achievements, found] } : p)),
    loose: target.kind === "loose" ? [...without.loose, found] : without.loose,
  });
}

export function markUsed(lib: CareerLibrary, ids: string[], appId: string): CareerLibrary {
  const set = new Set(ids);
  return mapAchievements(lib, (list) => list.map((a) => (set.has(a.id) && !a.usedIn.includes(appId) ? { ...a, usedIn: [...a.usedIn, appId] } : a)));
}

/** Save a tailored wording next to the canonical achievement (the original stays as it is). */
export function addWording(lib: CareerLibrary, id: string, text: string, appId: string): CareerLibrary {
  return mapAchievements(lib, (list) =>
    list.map((a) => (a.id === id && normalizeText(a.text) !== normalizeText(text) && !a.variants.some((v) => normalizeText(v.text) === normalizeText(text)) ? { ...a, variants: [...a.variants, { text, appId, at: Math.max(Date.now(), ...a.variants.map((v) => v.at + 1)) }] } : a)),
  );
}

/** Change one of a line's other wordings; an empty text removes it. */
export function updateWording(lib: CareerLibrary, id: string, index: number, text: string): CareerLibrary {
  if (!text.trim()) return removeWording(lib, id, index);
  return mapAchievements(lib, (list) => list.map((a) => (a.id === id ? { ...a, variants: a.variants.map((v, i) => (i === index ? { ...v, text: text.trim() } : v)) } : a)));
}

/** Set a wording's text as typed, without tidying; tidy with updateWording when editing ends. */
export function setWordingText(lib: CareerLibrary, id: string, index: number, text: string): CareerLibrary {
  return mapAchievements(lib, (list) => list.map((a) => (a.id === id ? { ...a, variants: a.variants.map((v, i) => (i === index ? { ...v, text } : v)) } : a)));
}

/** Remove one of a line's other wordings. With `at`, only if the wording at `index` is still that one. */
export function removeWording(lib: CareerLibrary, id: string, index: number, at?: number): CareerLibrary {
  return mapAchievements(lib, (list) => list.map((a) => (a.id === id ? { ...a, variants: a.variants.filter((v, i) => i !== index || (at !== undefined && v.at !== at)) } : a)));
}

export type VariantList = "headlines" | "summaries";

/** Change a headline or summary; an empty text removes it. */
export function updateVariant(lib: CareerLibrary, list: VariantList, id: string, text: string): CareerLibrary {
  if (!text.trim()) return removeVariant(lib, list, id);
  return touch({ ...lib, [list]: lib[list].map((v) => (v.id === id ? { ...v, text: list === "headlines" ? text.replace(/\s+/g, " ").trim() : text.trim() } : v)) });
}

export function removeVariant(lib: CareerLibrary, list: VariantList, id: string): CareerLibrary {
  return touch({ ...lib, [list]: lib[list].filter((v) => v.id !== id) });
}

export function addSkills(lib: CareerLibrary, skills: string[]): CareerLibrary {
  return touch({ ...lib, skills: uniqueSkills([...lib.skills, ...skills.map(canonicalSkill)]) });
}

export function removeSkill(lib: CareerLibrary, skill: string): CareerLibrary {
  const key = skill.toLowerCase();
  const next: CareerLibrary = { ...lib, skills: lib.skills.filter((s) => s.toLowerCase() !== key) };
  if (lib.skillTags?.[key]) {
    const { [key]: _gone, ...rest } = lib.skillTags;
    next.skillTags = rest;
  }
  return touch(next);
}

/** Something in the library that can carry informational tags. */
export type Tagged =
  | { kind: "achievement" | "role" | "project" | "credential" | "headline" | "summary" | "letter"; id: string }
  | { kind: "skill"; skill: string };

/** Remove one informational tag, e.g. once the user has checked a "status: review" item. */
export function removeTag(lib: CareerLibrary, target: Tagged, tag: string): CareerLibrary {
  return replaceTag(lib, target, tag, null);
}

/** Change an item's status, e.g. from "review" to "ready" once the work is done. */
export function setTagStatus(lib: CareerLibrary, target: Tagged, status: string): CareerLibrary {
  const current = target.kind === "skill" ? lib.skillTags?.[target.skill.toLowerCase()] : findTagged(lib, target)?.tags;
  const old = current?.find(isStatusTag);
  const tag = `status: ${status.trim().toLowerCase()}`;
  if (!old) {
    if (target.kind === "skill") {
      const key = target.skill.toLowerCase();
      return touch({ ...lib, skillTags: { ...lib.skillTags, [key]: [tag, ...(lib.skillTags?.[key] ?? [])] } });
    }
    return replaceTag(lib, target, null, tag);
  }
  return replaceTag(lib, target, old, tag);
}

function findTagged(lib: CareerLibrary, target: Exclude<Tagged, { kind: "skill" }>): { tags?: string[] } | undefined {
  const lists: Record<typeof target.kind, { id: string; tags?: string[] }[]> = {
    achievement: [...lib.roles.flatMap((r) => r.achievements), ...lib.projects.flatMap((p) => p.achievements), ...lib.loose],
    role: lib.roles,
    project: lib.projects,
    credential: lib.credentials,
    headline: lib.headlines,
    summary: lib.summaries,
    letter: lib.letterParagraphs ?? [],
  };
  return lists[target.kind].find((x) => x.id === target.id);
}

/** Replace `from` with `to` in an item's tags; a null `from` adds `to` first, a null `to` removes `from`. */
function replaceTag(lib: CareerLibrary, target: Tagged, from: string | null, to: string | null): CareerLibrary {
  const swap = (list: string[] = []): string[] => {
    const out = from == null ? (to ? [to, ...list] : list) : list.flatMap((t) => (t === from ? (to ? [to] : []) : [t]));
    return [...new Set(out)];
  };
  const drop = <T extends { id: string; tags?: string[] }>(x: T, id: string): T => {
    if (x.id !== id) return x;
    const tags = swap(x.tags);
    const { tags: _old, ...rest } = x;
    return (tags.length ? { ...rest, tags } : rest) as T;
  };
  switch (target.kind) {
    case "skill": {
      const key = target.skill.toLowerCase();
      const tags = swap(lib.skillTags?.[key]);
      const { [key]: _old, ...rest } = lib.skillTags ?? {};
      return touch({ ...lib, skillTags: tags.length ? { ...rest, [key]: tags } : rest });
    }
    case "achievement":
      return mapAchievements(lib, (list) => list.map((a) => drop(a, target.id)));
    case "role":
      return touch({ ...lib, roles: lib.roles.map((r) => drop(r, target.id)) });
    case "project":
      return touch({ ...lib, projects: lib.projects.map((p) => drop(p, target.id)) });
    case "credential":
      return touch({ ...lib, credentials: lib.credentials.map((c) => drop(c, target.id)) });
    case "headline":
      return touch({ ...lib, headlines: lib.headlines.map((h) => drop(h, target.id)) });
    case "summary":
      return touch({ ...lib, summaries: lib.summaries.map((h) => drop(h, target.id)) });
    case "letter":
      return touch({ ...lib, letterParagraphs: lib.letterParagraphs.map((h) => drop(h, target.id)) });
  }
}

export function addSummary(lib: CareerLibrary, text: string, label: string): CareerLibrary {
  if (!text.trim() || lib.summaries.some((s) => similarity(s.text, text) >= 0.9)) return lib;
  return touch({ ...lib, summaries: [newVariant(text, label), ...lib.summaries] });
}

export function addHeadline(lib: CareerLibrary, text: string, label: string): CareerLibrary {
  if (!text.trim() || lib.headlines.some((s) => normalizeText(s.text) === normalizeText(text))) return lib;
  return touch({ ...lib, headlines: [...lib.headlines, newVariant(text, label)] });
}

/** Add a cover letter paragraph. A near-copy of one already in the library is not added again. */
export function addLetterParagraph(lib: CareerLibrary, text: string, part: LetterPart, label = ""): CareerLibrary {
  if (!text.trim() || lib.letterParagraphs.some((p) => similarity(p.text, text) >= 0.9)) return lib;
  const paragraph: LetterParagraph = { ...newVariant(text.trim(), label), part, skills: skillsIn(text) };
  return touch({ ...lib, letterParagraphs: [...lib.letterParagraphs, paragraph] });
}

/** Change a cover letter paragraph's text or part. */
export function updateLetterParagraph(lib: CareerLibrary, id: string, patch: { text?: string; part?: LetterPart }): CareerLibrary {
  if (!lib.letterParagraphs.some((p) => p.id === id)) return lib;
  return touch({
    ...lib,
    letterParagraphs: lib.letterParagraphs.map((p) =>
      p.id !== id ? p : { ...p, ...patch, ...(patch.text != null ? { skills: skillsIn(patch.text) } : {}) },
    ),
  });
}

export function removeLetterParagraph(lib: CareerLibrary, id: string): CareerLibrary {
  if (!lib.letterParagraphs.some((p) => p.id === id)) return lib;
  return touch({ ...lib, letterParagraphs: lib.letterParagraphs.filter((p) => p.id !== id) });
}

export function sortLibrary(lib: CareerLibrary): CareerLibrary {
  return { ...lib, roles: sortRoles(lib.roles) };
}

/** Returns the most similar existing achievement, for "this looks like one you already have". */
export function similarTo(lib: CareerLibrary, text: string) {
  return findSimilarAchievements(lib, text)[0] ?? null;
}

export function achievementCount(lib: CareerLibrary): number {
  return allAchievements(lib).length;
}

// ---------------------------------------------------------------------------
// Typing a library in: profile, roles, projects, credentials
// ---------------------------------------------------------------------------

export type RoleFields = Pick<Role, "title" | "company" | "location" | "start" | "end">;
export type ProjectFields = Pick<Project, "name" | "link" | "description">;
export type CredentialFields = Pick<Credential, "kind" | "title" | "org" | "year">;

const tidy = <T extends Record<string, unknown>>(o: T): T => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, typeof v === "string" ? v.replace(/\s+/g, " ").trim() : v])) as T;

export function setProfile(lib: CareerLibrary, profile: Profile): CareerLibrary {
  const p = tidy({ ...profile, links: [] as string[] });
  return touch({ ...lib, profile: { ...p, links: uniqueSkills(profile.links.map((l) => l.trim()).filter(Boolean)) } });
}

/** Add a role, kept in date order. */
export function addRole(lib: CareerLibrary, fields: RoleFields): { library: CareerLibrary; role: Role } {
  const role = newRole(tidy(fields));
  return { library: touch({ ...lib, roles: sortRoles([...lib.roles, role]) }), role };
}

export function updateRole(lib: CareerLibrary, id: string, fields: Partial<RoleFields>): CareerLibrary {
  if (!lib.roles.some((r) => r.id === id)) return lib;
  return touch({ ...lib, roles: sortRoles(lib.roles.map((r) => (r.id === id ? { ...r, ...tidy(fields) } : r))) });
}

/** Remove a role. Its lines move to the unassigned list, so nothing written is lost. */
export function removeRole(lib: CareerLibrary, id: string): CareerLibrary {
  const role = lib.roles.find((r) => r.id === id);
  if (!role) return lib;
  return touch({ ...lib, roles: lib.roles.filter((r) => r.id !== id), loose: [...lib.loose, ...role.achievements] });
}

export function addProject(lib: CareerLibrary, fields: ProjectFields): { library: CareerLibrary; project: Project } {
  const project = newProject(tidy(fields));
  return { library: touch({ ...lib, projects: [...lib.projects, project] }), project };
}

export function updateProject(lib: CareerLibrary, id: string, fields: Partial<ProjectFields>): CareerLibrary {
  if (!lib.projects.some((p) => p.id === id)) return lib;
  return touch({ ...lib, projects: lib.projects.map((p) => (p.id === id ? { ...p, ...tidy(fields) } : p)) });
}

/** Remove a project. Its lines move to the unassigned list. */
export function removeProject(lib: CareerLibrary, id: string): CareerLibrary {
  const project = lib.projects.find((p) => p.id === id);
  if (!project) return lib;
  return touch({ ...lib, projects: lib.projects.filter((p) => p.id !== id), loose: [...lib.loose, ...project.achievements] });
}

export function addCredential(lib: CareerLibrary, fields: CredentialFields): CareerLibrary {
  if (!fields.title.trim()) return lib;
  return touch({ ...lib, credentials: [...lib.credentials, newCredential(fields.kind, fields.title, fields.org, fields.year)] });
}

export function updateCredential(lib: CareerLibrary, id: string, fields: Partial<CredentialFields>): CareerLibrary {
  if (!lib.credentials.some((c) => c.id === id)) return lib;
  return touch({ ...lib, credentials: lib.credentials.map((c) => (c.id === id ? { ...c, ...tidy(fields) } : c)) });
}

export function removeCredential(lib: CareerLibrary, id: string): CareerLibrary {
  if (!lib.credentials.some((c) => c.id === id)) return lib;
  return touch({ ...lib, credentials: lib.credentials.filter((c) => c.id !== id) });
}

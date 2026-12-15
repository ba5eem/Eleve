import {
  allAchievements,
  findSimilarAchievements,
  newAchievement,
  newVariant,
  sortRoles,
  uniqueSkills,
  type Achievement,
  type CareerLibrary,
  type LetterParagraph,
  type LetterPart,
  type Origin,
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

export function markUsed(lib: CareerLibrary, ids: string[], appId: string): CareerLibrary {
  const set = new Set(ids);
  return mapAchievements(lib, (list) => list.map((a) => (set.has(a.id) && !a.usedIn.includes(appId) ? { ...a, usedIn: [...a.usedIn, appId] } : a)));
}

/** Save a tailored wording next to the canonical achievement (the original stays as it is). */
export function addWording(lib: CareerLibrary, id: string, text: string, appId: string): CareerLibrary {
  return mapAchievements(lib, (list) =>
    list.map((a) => (a.id === id && normalizeText(a.text) !== normalizeText(text) && !a.variants.some((v) => normalizeText(v.text) === normalizeText(text)) ? { ...a, variants: [...a.variants, { text, appId, at: Date.now() }] } : a)),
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

export function removeWording(lib: CareerLibrary, id: string, index: number): CareerLibrary {
  return mapAchievements(lib, (list) => list.map((a) => (a.id === id ? { ...a, variants: a.variants.filter((_, i) => i !== index) } : a)));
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
  const drop = <T extends { id: string; tags?: string[] }>(x: T, id: string): T => {
    if (x.id !== id || !x.tags?.includes(tag)) return x;
    const tags = x.tags.filter((t) => t !== tag);
    const { tags: _old, ...rest } = x;
    return (tags.length ? { ...rest, tags } : rest) as T;
  };
  switch (target.kind) {
    case "skill": {
      const key = target.skill.toLowerCase();
      const tags = (lib.skillTags?.[key] ?? []).filter((t) => t !== tag);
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

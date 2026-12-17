/** One changeable line: a resume bullet or a letter paragraph. */
export interface Bullet {
  id: string;
  text: string;
}

/** A role, a project, or a letter's body: a heading plus lines that can move. */
export interface Group {
  id: string;
  kind: "role" | "project" | "letter";
  title: string;
  org: string;
  dates: string;
  location?: string;
  bullets: Bullet[];
}

/** Another wording from the library that can replace a line. */
export interface Alternative {
  id: string;
  text: string;
  /** Where the line lives in the library. */
  source: string;
  /** Which part of the posting it supports. */
  matches: string[];
  /** How the system rates it for this posting. */
  fit: "Strong match" | "Good match" | "Some overlap" | "Suggested by Claude";
}

/**
 * The document model the editor works on. A resume and a cover letter are
 * both a set of fixed lines (summary, skills) plus groups of lines that can
 * be reordered and moved between groups.
 */
export interface Doc {
  singles: Record<string, string>;
  groups: Group[];
}

/** Library alternatives, by line id. */
export type Alts = Record<string, Alternative[]>;

export type Loc = { group: number; index: number };

export function findBullet(doc: Doc, id: string): Loc | null {
  for (let g = 0; g < doc.groups.length; g++) {
    const i = doc.groups[g].bullets.findIndex((b) => b.id === id);
    if (i >= 0) return { group: g, index: i };
  }
  return null;
}

export function textOf(doc: Doc, id: string): string {
  if (id in doc.singles) return doc.singles[id];
  const at = findBullet(doc, id);
  return at ? doc.groups[at.group].bullets[at.index].text : "";
}

export function setText(doc: Doc, id: string, text: string): Doc {
  if (id in doc.singles) return { ...doc, singles: { ...doc.singles, [id]: text } };
  return {
    ...doc,
    groups: doc.groups.map((g) => ({ ...g, bullets: g.bullets.map((b) => (b.id === id ? { ...b, text } : b)) })),
  };
}

export function removeBullet(doc: Doc, id: string): Doc {
  return { ...doc, groups: doc.groups.map((g) => ({ ...g, bullets: g.bullets.filter((b) => b.id !== id) })) };
}

/** Move a bullet to `index` in group `to`, where `index` counts the group's bullets without the moved one. */
export function moveBullet(doc: Doc, id: string, to: number, index: number): Doc {
  const at = findBullet(doc, id);
  if (!at) return doc;
  const bullet = doc.groups[at.group].bullets[at.index];
  const groups = doc.groups.map((g) => ({ ...g, bullets: g.bullets.filter((b) => b.id !== id) }));
  const list = groups[to].bullets;
  groups[to] = { ...groups[to], bullets: [...list.slice(0, index), bullet, ...list.slice(index)] };
  return { ...doc, groups };
}

export const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

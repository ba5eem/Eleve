import type { Draft, DraftBullet } from "./application.ts";
import type { Alternative, Letter, LetterBlock } from "./generate.ts";
import { uid } from "../resume.ts";

/**
 * Edits to a generated packet. Every function returns a new draft or letter
 * and leaves its input alone, so an undo stack can hold the old ones.
 *
 * "Owner" is a role id or a project id: the place a line sits on the resume.
 */

export interface PacketEdits {
  draft: Draft;
  letter: Letter;
}

function mapBullets(d: Draft, ownerId: string, fn: (bullets: DraftBullet[]) => DraftBullet[]): Draft {
  return {
    ...d,
    roles: d.roles.map((r) => (r.roleId === ownerId ? { ...r, bullets: fn(r.bullets) } : r)),
    projects: d.projects.map((p) => (p.projectId === ownerId ? { ...p, bullets: fn(p.bullets) } : p)),
  };
}

function move<T>(list: T[], index: number, delta: number): T[] {
  const to = index + delta;
  if (index < 0 || to < 0 || to >= list.length) return list;
  const next = [...list];
  const [item] = next.splice(index, 1);
  next.splice(to, 0, item);
  return next;
}

/** Library lines already on the resume, by achievement id. */
export function usedSources(d: Draft): Set<string> {
  return new Set([...d.roles, ...d.projects].flatMap((o) => o.bullets.map((b) => b.sourceId).filter((x): x is string => !!x)));
}

/** Lines from this role or project that aren't on the resume, best first. A line already shown in one wording isn't offered in another. */
export function bulletChoices(pool: Alternative[] | undefined, d: Draft): Alternative[] {
  const used = usedSources(d);
  return (pool ?? []).filter((a) => !used.has(a.of ?? a.id));
}

/** What a line on the resume can become: its own other wordings first, then the role's unused lines. */
export function choicesFor(pool: Alternative[] | undefined, d: Draft, bullet: DraftBullet): Alternative[] {
  const same = bullet.sourceId ? (pool ?? []).filter((a) => (a.of ?? a.id) === bullet.sourceId && a.text !== bullet.text) : [];
  return [...same, ...bulletChoices(pool, d)];
}

/** Put a library line in place of another. */
export function replaceBullet(d: Draft, ownerId: string, bulletId: string, alt: Pick<Alternative, "id" | "text" | "of">): Draft {
  return mapBullets(d, ownerId, (bs) => bs.map((b) => (b.id === bulletId ? { id: b.id, text: alt.text, sourceId: alt.of ?? alt.id } : b)));
}

/** Add a library line at the end of a role or project. */
export function addBullet(d: Draft, ownerId: string, alt: Pick<Alternative, "id" | "text" | "of">): Draft {
  return mapBullets(d, ownerId, (bs) => [...bs, { id: uid(), text: alt.text, sourceId: alt.of ?? alt.id }]);
}

export function removeBullet(d: Draft, ownerId: string, bulletId: string): Draft {
  return mapBullets(d, ownerId, (bs) => bs.filter((b) => b.id !== bulletId));
}

export function moveBullet(d: Draft, ownerId: string, bulletId: string, delta: -1 | 1): Draft {
  return mapBullets(d, ownerId, (bs) => move(bs, bs.findIndex((b) => b.id === bulletId), delta));
}

/**
 * Move a line to position `index` in another role or project (or the same
 * one), where `index` counts the target's lines without the moved one. A line
 * that isn't found, or a target that doesn't exist, leaves the draft as it was.
 */
export function moveBulletTo(d: Draft, bulletId: string, toOwnerId: string, index: number): Draft {
  const all = [...d.roles.flatMap((r) => r.bullets), ...d.projects.flatMap((p) => p.bullets)];
  const bullet = all.find((b) => b.id === bulletId);
  const exists = d.roles.some((r) => r.roleId === toOwnerId) || d.projects.some((p) => p.projectId === toOwnerId);
  if (!bullet || !exists) return d;
  const strip = (bs: DraftBullet[]) => bs.filter((b) => b.id !== bulletId);
  const put = (bs: DraftBullet[]) => {
    const list = strip(bs);
    const at = Math.max(0, Math.min(index, list.length));
    return [...list.slice(0, at), bullet, ...list.slice(at)];
  };
  return {
    ...d,
    roles: d.roles.map((r) => ({ ...r, bullets: r.roleId === toOwnerId ? put(r.bullets) : strip(r.bullets) })),
    projects: d.projects.map((p) => ({ ...p, bullets: p.projectId === toOwnerId ? put(p.bullets) : strip(p.bullets) })),
  };
}

/** The user's own rewording. It keeps its link to the library line it started from. */
export function editBullet(d: Draft, ownerId: string, bulletId: string, text: string): Draft {
  const clean = text.replace(/\s+/g, " ").trim();
  if (!clean) return removeBullet(d, ownerId, bulletId);
  return mapBullets(d, ownerId, (bs) => bs.map((b) => (b.id === bulletId ? { ...b, text: clean } : b)));
}

/** Show or hide a whole role or project. */
export function setIncluded(d: Draft, ownerId: string, include: boolean): Draft {
  return {
    ...d,
    roles: d.roles.map((r) => (r.roleId === ownerId ? { ...r, include } : r)),
    projects: d.projects.map((p) => (p.projectId === ownerId ? { ...p, include } : p)),
  };
}

export function setHeadline(d: Draft, headline: string): Draft {
  return { ...d, headline: headline.replace(/\s+/g, " ").trim() };
}

export function setSummary(d: Draft, summary: string): Draft {
  return { ...d, summary: summary.trim() };
}

// ---------------------------------------------------------------------------
// Letter
// ---------------------------------------------------------------------------

/** Library paragraphs for this part of the letter that aren't in it yet, best first. */
export function letterChoices(alts: Alternative[] | undefined, letter: Letter): Alternative[] {
  const used = new Set(letter.blocks.map((b) => b.sourceId).filter(Boolean));
  return (alts ?? []).filter((a) => !used.has(a.id));
}

/** Use one of the user's paragraphs (text already filled in for this job) in place of a block. */
export function replaceLetterBlock(letter: Letter, blockId: string, alt: Pick<Alternative, "id" | "text">): Letter {
  return { ...letter, blocks: letter.blocks.map((b): LetterBlock => (b.id === blockId ? { ...b, text: alt.text, source: "library", sourceId: alt.id } : b)) };
}

export function editLetterBlock(letter: Letter, blockId: string, text: string): Letter {
  const clean = text.trim();
  if (!clean) return removeLetterBlock(letter, blockId);
  return { ...letter, blocks: letter.blocks.map((b) => (b.id === blockId ? { ...b, text: clean } : b)) };
}

export function removeLetterBlock(letter: Letter, blockId: string): Letter {
  return { ...letter, blocks: letter.blocks.filter((b) => b.id !== blockId) };
}

export function moveLetterBlock(letter: Letter, blockId: string, delta: -1 | 1): Letter {
  return { ...letter, blocks: move(letter.blocks, letter.blocks.findIndex((b) => b.id === blockId), delta) };
}

// ---------------------------------------------------------------------------
// Undo
// ---------------------------------------------------------------------------

export interface Undoable<T> {
  value: T;
  label: string;
}

export const UNDO_LIMIT = 50;

/** Remember the state before an edit. The oldest entries fall off past the limit. */
export function pushUndo<T>(stack: Undoable<T>[], value: T, label: string, limit = UNDO_LIMIT): Undoable<T>[] {
  const next = [...stack, { value, label }];
  return next.length > limit ? next.slice(next.length - limit) : next;
}

import type { Alternative as UiAlternative, Alts, Doc, Group } from "../ui/doc.ts";
import type { Draft } from "../lib/engine/application.ts";
import type { Alternative, Generated, Letter } from "../lib/engine/generate.ts";
import type { CareerLibrary } from "../lib/engine/career.ts";
import { choicesFor, letterChoices } from "../lib/engine/edit.ts";

/**
 * The bridge between the engine's data (a Draft and a Letter) and the
 * editor's Doc. Line ids are the draft's bullet ids and letter block ids, and
 * group ids are role and project ids, so a change in the editor maps straight
 * back. Roles and projects left off the resume are kept as they were.
 */

export const LETTER_GROUP = "letter";

const datesOf = (start: string, end: string) => [start, end].filter(Boolean).join(" – ");

export function draftToDoc(d: Draft): Doc {
  const groups: Group[] = [
    ...d.roles.filter((r) => r.include).map((r): Group => ({ id: r.roleId, kind: "role", title: r.title, org: r.company, dates: datesOf(r.start, r.end), location: r.location || undefined, bullets: r.bullets.map(({ id, text }) => ({ id, text })) })),
    ...d.projects.filter((p) => p.include).map((p): Group => ({ id: p.projectId, kind: "project", title: p.description || "Project", org: p.name, dates: "", bullets: p.bullets.map(({ id, text }) => ({ id, text })) })),
  ];
  return { singles: { summary: d.summary, skills: d.skills.join(", ") }, groups };
}

/** Library lines by text, so a line replaced in the editor keeps a link to where it came from. */
function sourceIndex(pools: Alternative[][]): Map<string, string> {
  const m = new Map<string, string>();
  for (const list of pools) for (const a of list) if (!m.has(a.text)) m.set(a.text, a.of ?? a.id);
  return m;
}

/** Apply the editor's document to a draft: text, order and moves between roles. */
export function docToDraft(doc: Doc, d: Draft, pool: Record<string, Alternative[]> = {}): Draft {
  const before = new Map([...d.roles, ...d.projects].flatMap((o) => o.bullets.map((b) => [b.id, b] as const)));
  const sources = sourceIndex(Object.values(pool));
  const bulletsOf = (ownerId: string, fallback: Draft["roles"][number]["bullets"]) => {
    const g = doc.groups.find((x) => x.id === ownerId);
    if (!g) return fallback;
    return g.bullets.map((b) => {
      const was = before.get(b.id);
      if (was && was.text === b.text) return was;
      const sourceId = sources.get(b.text) ?? was?.sourceId;
      return sourceId ? { id: b.id, text: b.text, sourceId } : { id: b.id, text: b.text };
    });
  };
  const skills = (doc.singles.skills ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  return {
    ...d,
    summary: doc.singles.summary ?? d.summary,
    skills,
    roles: d.roles.map((r) => ({ ...r, bullets: bulletsOf(r.roleId, r.bullets) })),
    projects: d.projects.map((p) => ({ ...p, bullets: bulletsOf(p.projectId, p.bullets) })),
  };
}

export function letterToDoc(letter: Letter): Doc {
  return { singles: {}, groups: [{ id: LETTER_GROUP, kind: "letter", title: "", org: "Letter", dates: "", bullets: letter.blocks.map(({ id, text }) => ({ id, text })) }] };
}

/** Apply the editor's document to a letter. Paragraphs keep their part; one replaced from the library takes the new paragraph's id. */
export function docToLetter(doc: Doc, letter: Letter, alts: Generated["alternatives"]["letter"] | undefined): Letter {
  const lines = doc.groups.find((g) => g.id === LETTER_GROUP)?.bullets ?? [];
  const before = new Map(letter.blocks.map((b) => [b.id, b]));
  const sources = sourceIndex(Object.values(alts ?? {}));
  return {
    ...letter,
    blocks: lines.flatMap((l) => {
      const was = before.get(l.id);
      if (!was) return [];
      if (was.text === l.text) return [was];
      const sourceId = sources.get(l.text);
      return [sourceId ? { ...was, text: l.text, source: "library" as const, sourceId } : { ...was, text: l.text }];
    }),
  };
}

/** Where a library line lives, in words. */
function placeOf(lib: CareerLibrary, id: string): string {
  for (const r of lib.roles) if (r.achievements.some((a) => a.id === id)) return `${r.title}, ${r.company}`;
  for (const p of lib.projects) if (p.achievements.some((a) => a.id === id)) return p.name;
  return "Your library";
}

export const fitOf = (relevance: number): UiAlternative["fit"] => (relevance >= 70 ? "Strong match" : relevance >= 45 ? "Good match" : "Some overlap");

function toUi(a: Alternative, source: string): UiAlternative {
  return { id: a.id, text: a.text, source, matches: a.reasons, fit: fitOf(a.relevance) };
}

/** What each line on the resume can become, for the replace panel. */
export function resumeAlts(d: Draft, g: Pick<Generated, "alternatives">, lib: CareerLibrary): Alts {
  const out: Alts = {};
  for (const o of [...d.roles.map((r) => ({ id: r.roleId, include: r.include, bullets: r.bullets })), ...d.projects.map((p) => ({ id: p.projectId, include: p.include, bullets: p.bullets }))]) {
    if (!o.include) continue;
    for (const b of o.bullets) {
      const list = choicesFor(g.alternatives.pool[o.id], d, b);
      if (list.length) out[b.id] = list.map((a) => toUi(a, placeOf(lib, a.of ?? a.id)));
    }
  }
  const summaries = g.alternatives.summaries.filter((a) => a.text !== d.summary);
  if (summaries.length) out.summary = summaries.map((a) => toUi(a, "Your summaries"));
  return out;
}

/** What each paragraph of the letter can become. */
export function letterAlts(letter: Letter, g: Pick<Generated, "alternatives">): Alts {
  const out: Alts = {};
  for (const b of letter.blocks) {
    const list = letterChoices(g.alternatives.letter[b.part], letter);
    if (list.length) out[b.id] = list.map((a) => toUi(a, `Your ${b.part} paragraphs`));
  }
  return out;
}

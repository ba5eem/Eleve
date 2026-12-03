import type { Resume, Snippet, SnippetKind } from "./types.ts";
import { uid } from "./resume.ts";
import { containsAny, type Keyword } from "./keywords.ts";

export const KIND_LABEL: Record<SnippetKind, string> = {
  summary: "Summaries",
  headline: "Headlines",
  bullet: "Bullets",
  skill: "Skills",
};

const norm = (s: string) => s.trim().replace(/\s+/g, " ").toLowerCase();

export function newSnippet(kind: SnippetKind, text: string, context = "", tags: string[] = []): Snippet {
  const now = Date.now();
  return { id: uid(), kind, text: text.trim(), context, tags, createdAt: now, updatedAt: now, usedCount: 0 };
}

export function isDuplicate(library: Snippet[], kind: SnippetKind, text: string): boolean {
  const n = norm(text);
  return library.some((s) => s.kind === kind && norm(s.text) === n);
}

/** Collect every summary, headline, bullet and skill from a resume (no duplicates). */
export function harvestResume(r: Resume, library: Snippet[]): Snippet[] {
  const out: Snippet[] = [];
  const push = (kind: SnippetKind, text: string, context = "") => {
    if (!text.trim() || isDuplicate([...library, ...out], kind, text)) return;
    out.push(newSnippet(kind, text, context));
  };
  push("headline", r.basics.headline, r.label);
  push("summary", r.basics.summary, r.label);
  for (const e of r.experience) {
    const ctx = [e.company, e.role].filter(Boolean).join(" – ");
    e.bullets.forEach((b) => push("bullet", b, ctx));
  }
  for (const g of r.skills) g.items.forEach((s) => push("skill", s, g.name));
  return out;
}

export interface RankedSnippet {
  snippet: Snippet;
  score: number;
  hits: string[];
}

/** Rank snippets by how many (weighted) posting keywords they mention. */
export function rankSnippets(snippets: Snippet[], keywords: Keyword[]): RankedSnippet[] {
  return snippets
    .map((snippet) => {
      const lower = `${snippet.text} ${snippet.tags.join(" ")}`.toLowerCase();
      const matched = keywords.filter((k) => containsAny(lower, k.aliases));
      return { snippet, score: matched.reduce((s, k) => s + k.weight, 0), hits: matched.map((k) => k.term) };
    })
    .sort((a, b) => b.score - a.score || b.snippet.usedCount - a.snippet.usedCount || b.snippet.updatedAt - a.snippet.updatedAt);
}

export function normalizeSnippet(s: Partial<Snippet>): Snippet | null {
  if (!s || typeof s.text !== "string" || !s.text.trim()) return null;
  const kind: SnippetKind = ["summary", "headline", "bullet", "skill"].includes(s.kind as string) ? (s.kind as SnippetKind) : "bullet";
  const base = newSnippet(kind, s.text, s.context ?? "", Array.isArray(s.tags) ? s.tags : []);
  return { ...base, id: s.id || base.id, createdAt: s.createdAt ?? base.createdAt, updatedAt: s.updatedAt ?? base.updatedAt, usedCount: s.usedCount ?? 0 };
}

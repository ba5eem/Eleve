import type { Snippet, SnippetKind } from "./types.ts";
import { uid } from "./resume.ts";

/**
 * Snippets were the reusable content of Elevé version 1. They are only read
 * now, to migrate them into the career library (see engine/migrate.ts).
 */

const norm = (s: string) => s.trim().replace(/\s+/g, " ").toLowerCase();

export function newSnippet(kind: SnippetKind, text: string, context = "", tags: string[] = []): Snippet {
  const now = Date.now();
  return { id: uid(), kind, text: text.trim(), context, tags, createdAt: now, updatedAt: now, usedCount: 0 };
}

export function isDuplicate(library: Snippet[], kind: SnippetKind, text: string): boolean {
  const n = norm(text);
  return library.some((s) => s.kind === kind && norm(s.text) === n);
}

export function normalizeSnippet(s: Partial<Snippet>): Snippet | null {
  if (!s || typeof s.text !== "string" || !s.text.trim()) return null;
  const kind: SnippetKind = ["summary", "headline", "bullet", "skill"].includes(s.kind as string) ? (s.kind as SnippetKind) : "bullet";
  const base = newSnippet(kind, s.text, s.context ?? "", Array.isArray(s.tags) ? s.tags : []);
  return { ...base, id: s.id || base.id, createdAt: s.createdAt ?? base.createdAt, updatedAt: s.updatedAt ?? base.updatedAt, usedCount: s.usedCount ?? 0 };
}

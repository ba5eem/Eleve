"use client";

import { useEffect, useState } from "react";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import { idbStorage } from "./idb-storage";
import type { Resume, Snippet, SnippetKind } from "./types";
import { harvestResume, isDuplicate, newSnippet, normalizeSnippet } from "./snippets";

interface LibraryState {
  snippets: Snippet[];
  /** Returns false when the same text is already saved. */
  save: (kind: SnippetKind, text: string, context?: string) => boolean;
  update: (id: string, patch: Partial<Pick<Snippet, "text" | "context" | "tags" | "kind">>) => void;
  remove: (id: string) => void;
  markUsed: (id: string) => void;
  harvest: (r: Resume) => number;
  importMany: (items: Partial<Snippet>[]) => number;
}

/**
 * The content library: summaries, headlines, bullets and skills you write
 * once and reuse across resume versions. Stored in IndexedDB separately
 * from the resumes, so deleting a version never deletes library content.
 */
export const useLibrary = create<LibraryState>()(
  persist(
    (set, get) => ({
      snippets: [],
      save: (kind, text, context = "") => {
        if (!text.trim() || isDuplicate(get().snippets, kind, text)) return false;
        set((s) => ({ snippets: [newSnippet(kind, text, context), ...s.snippets] }));
        return true;
      },
      update: (id, patch) =>
        set((s) => ({ snippets: s.snippets.map((x) => (x.id === id ? { ...x, ...patch, updatedAt: Date.now() } : x)) })),
      remove: (id) => set((s) => ({ snippets: s.snippets.filter((x) => x.id !== id) })),
      markUsed: (id) => set((s) => ({ snippets: s.snippets.map((x) => (x.id === id ? { ...x, usedCount: x.usedCount + 1 } : x)) })),
      harvest: (r) => {
        const fresh = harvestResume(r, get().snippets);
        if (fresh.length) set((s) => ({ snippets: [...fresh, ...s.snippets] }));
        return fresh.length;
      },
      importMany: (items) => {
        const fresh: Snippet[] = [];
        for (const item of items) {
          const sn = normalizeSnippet(item);
          if (sn && !isDuplicate([...get().snippets, ...fresh], sn.kind, sn.text)) fresh.push(sn);
        }
        if (fresh.length) set((s) => ({ snippets: [...fresh, ...s.snippets] }));
        return fresh.length;
      },
    }),
    { name: "eleve:library:v1", version: 1, storage: idbStorage },
  ),
);

/** True once the library has loaded from IndexedDB. */
export function useLibraryHydrated(): boolean {
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => {
    if (useLibrary.persist.hasHydrated()) setHydrated(true);
    return useLibrary.persist.onFinishHydration(() => setHydrated(true));
  }, []);
  return hydrated;
}

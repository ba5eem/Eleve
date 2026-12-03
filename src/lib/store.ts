"use client";

import { useEffect, useState } from "react";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import { idbStorage } from "./idb-storage";
import type { Resume } from "./types";
import { cloneResume, emptyResume, normalizeResume } from "./resume";
import { sampleResume } from "./sample";

interface State {
  resumes: Resume[];
  seeded: boolean;
  add: (r: Resume) => string;
  create: (label?: string) => string;
  duplicate: (id: string) => string | null;
  update: (id: string, fn: (draft: Resume) => void) => void;
  replace: (r: Resume) => void;
  remove: (id: string) => void;
  importMany: (items: Partial<Resume>[]) => number;
  seedIfEmpty: () => void;
}

/**
 * All data lives in IndexedDB (see idb-storage.ts). Exports (JSON backup) are
 * the way to move data between browsers.
 */
export const useResumes = create<State>()(
  persist(
    (set, get) => ({
      resumes: [],
      seeded: false,
      add: (r) => {
        set((s) => ({ resumes: [r, ...s.resumes] }));
        return r.id;
      },
      create: (label) => get().add(emptyResume(label)),
      duplicate: (id) => {
        const src = get().resumes.find((r) => r.id === id);
        return src ? get().add(cloneResume(src)) : null;
      },
      update: (id, fn) =>
        set((s) => ({
          resumes: s.resumes.map((r) => {
            if (r.id !== id) return r;
            const draft = structuredClone(r);
            fn(draft);
            draft.updatedAt = Date.now();
            return draft;
          }),
        })),
      replace: (next) =>
        set((s) => ({ resumes: s.resumes.map((r) => (r.id === next.id ? { ...next, updatedAt: Date.now() } : r)) })),
      remove: (id) => set((s) => ({ resumes: s.resumes.filter((r) => r.id !== id) })),
      importMany: (items) => {
        const existing = new Set(get().resumes.map((r) => r.id));
        const fresh = items.map((i) => {
          const r = normalizeResume(i);
          // Avoid clobbering an existing version that has the same id.
          return existing.has(r.id) ? cloneResume(r, r.label) : r;
        });
        set((s) => ({ resumes: [...fresh, ...s.resumes] }));
        return fresh.length;
      },
      seedIfEmpty: () => {
        if (!get().seeded && get().resumes.length === 0) set({ resumes: [sampleResume()], seeded: true });
        else if (!get().seeded) set({ seeded: true });
      },
    }),
    {
      name: "eleve:v1",
      version: 1,
      storage: idbStorage,
    },
  ),
);

/** True once persisted state has loaded on the client (avoids SSR mismatch). */
export function useHydrated(): boolean {
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => {
    const done = () => setHydrated(true);
    if (useResumes.persist.hasHydrated()) done();
    return useResumes.persist.onFinishHydration(done);
  }, []);
  return hydrated;
}

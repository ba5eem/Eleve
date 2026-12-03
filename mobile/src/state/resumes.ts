import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { Resume } from "@shared/types.ts";
import { cloneResume, emptyResume, normalizeResume } from "@shared/resume.ts";
import { sampleResume } from "@shared/sample.ts";
import { deviceStorage } from "./storage";

interface State {
  resumes: Resume[];
  seeded: boolean;
  hydrated: boolean;
  add: (r: Resume) => string;
  create: (label?: string) => string;
  duplicate: (id: string) => string | null;
  update: (id: string, fn: (draft: Resume) => void) => void;
  replace: (r: Resume) => void;
  remove: (id: string) => void;
  importMany: (items: Partial<Resume>[]) => number;
}

export const useResumes = create<State>()(
  persist(
    (set, get) => ({
      resumes: [],
      seeded: false,
      hydrated: false,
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
      replace: (next) => set((s) => ({ resumes: s.resumes.map((r) => (r.id === next.id ? { ...next, updatedAt: Date.now() } : r)) })),
      remove: (id) => set((s) => ({ resumes: s.resumes.filter((r) => r.id !== id) })),
      importMany: (items) => {
        const existing = new Set(get().resumes.map((r) => r.id));
        const fresh = items.map((i) => {
          const r = normalizeResume(i);
          return existing.has(r.id) ? cloneResume(r, r.label) : r;
        });
        set((s) => ({ resumes: [...fresh, ...s.resumes] }));
        return fresh.length;
      },
    }),
    {
      name: "eleve:v1",
      version: 1,
      storage: deviceStorage,
      partialize: ({ resumes, seeded }) => ({ resumes, seeded }) as State,
      onRehydrateStorage: () => (state) => {
        if (!state) return;
        if (!state.seeded && state.resumes.length === 0) useResumes.setState({ resumes: [sampleResume()], seeded: true });
        useResumes.setState({ hydrated: true });
      },
    },
  ),
);

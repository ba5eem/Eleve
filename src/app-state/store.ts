"use client";

import { create } from "zustand";
import { onExternalChange, readRaw, revisionedStorage } from "@/lib/idb-storage";
import { createStores } from "@/lib/state/stores";
import { createApplication, type Application } from "@/lib/engine/application";
import { sameOpportunity } from "@/app-state/opportunity";

/**
 * The new interface's data, kept apart from the current app's until cutover
 * (docs/ARCHITECTURE.md, section 5). Same IndexedDB store and the same
 * revision checks, under its own keys.
 */
export const NEXT_KEYS = { career: "eleve:next:career", apps: "eleve:next:applications" };

export const { useCareer, useApplications, useLoad } = createStores(revisionedStorage(3), readRaw, { onExternalChange, keys: NEXT_KEYS });

/** True once both stores have loaded. */
export function useReady(): boolean {
  return useLoad((s) => s.career && s.apps);
}

const OPEN_KEY = "eleve:next:open";

/** The opportunity being worked on. Kept per browser so a reload comes back to it; read after the first render. */
export const useOpen = create<{ id: string | null; open: (id: string | null) => void; load: () => void }>()((set) => ({
  id: null,
  open: (id) => {
    try {
      if (id) localStorage.setItem(OPEN_KEY, id);
      else localStorage.removeItem(OPEN_KEY);
    } catch {
      // storage unavailable: kept for this visit only
    }
    set({ id });
  },
  load: () => {
    try {
      set({ id: localStorage.getItem(OPEN_KEY) });
    } catch {
      // storage unavailable
    }
  },
}));

/** Start an opportunity from a pasted posting or a Borderless link. One already saved with the same link or text is opened instead. */
export function startOpportunity(posting: string, job: Partial<Application["job"]> = {}): string {
  const { apps, add } = useApplications.getState();
  const same = sameOpportunity(apps, posting, job.url);
  if (same) return same.id;
  const app = createApplication(posting);
  add({ ...app, job: { ...app.job, title: job.title || app.job.title, company: job.company || app.job.company, url: job.url || app.job.url } });
  return app.id;
}

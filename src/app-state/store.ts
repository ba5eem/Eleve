"use client";

import { useEffect } from "react";
import { create } from "zustand";
import { dropRaw, eraseKeys, onExternalChange, readRaw, revisionedStorage, settle, useStorageStatus } from "@/lib/idb-storage";
import { APPS_KEY, CAREER_KEY, LEGACY_LIBRARY_KEY, LEGACY_RESUMES_KEY, createStores } from "@/lib/state/stores";
import { createApplication, type Application } from "@/lib/engine/application";
import { holdsNothing, isLibraryEmpty, mergeLibraries, normalizeLibrary, type CareerLibrary } from "@/lib/engine/career";
import { sameOpportunity } from "@/app-state/opportunity";

/**
 * The app's data: the career library and the opportunities, in IndexedDB
 * with revision checks (docs/ARCHITECTURE.md, section 8). These are the keys
 * the earlier interface used, so its library and applications open here, and
 * data from Elevé version 1 is still migrated once.
 */
export const APP_KEYS = { career: CAREER_KEY, apps: APPS_KEY };
/** Where the new interface kept its data while it was being built at /next/. Moved into APP_KEYS once, then removed. */
export const NEXT_KEYS = { career: "eleve:next:career", apps: "eleve:next:applications" };

export const { useCareer, useApplications, useLoad, migrateIfNeeded } = createStores(revisionedStorage(3), readRaw, { onExternalChange, keys: APP_KEYS });

function persisted<T>(raw: string | null, key: string): T | null {
  if (!raw) return null;
  try {
    return (JSON.parse(raw)?.state?.[key] as T) ?? null;
  } catch {
    return null;
  }
}

/**
 * Bring over what was saved at /next/: its library merges into this one
 * (nothing here is overwritten, duplicates are skipped) and its opportunities
 * are added (a copy here wins unless the other was changed later). The old
 * records are removed only once the merged ones are saved, so a failed save
 * keeps them for the next visit.
 */
export async function carryOverNext(): Promise<void> {
  const [rawCareer, rawApps] = await Promise.all([readRaw(NEXT_KEYS.career), readRaw(NEXT_KEYS.apps)]);
  if (rawCareer == null && rawApps == null) return;
  const lib = persisted<CareerLibrary>(rawCareer, "library");
  const apps = persisted<Application[]>(rawApps, "apps");
  if (lib) {
    const incoming = normalizeLibrary(lib);
    if (!isLibraryEmpty(incoming)) {
      const { replaceLibrary, library } = useCareer.getState();
      replaceLibrary(holdsNothing(library) ? incoming : mergeLibraries(library, incoming).library);
    }
  }
  if (Array.isArray(apps) && apps.length) useApplications.getState().importMany(apps);
  await settle();
  const health = useStorageStatus.getState().keys;
  if (health[CAREER_KEY] === "failed" || health[APPS_KEY] === "failed") return;
  await eraseKeys([NEXT_KEYS.career, NEXT_KEYS.apps]);
}

/** Copies of everything that earlier versions took before big changes. Nothing reads them now, so they're dropped on the next visit. */
export const SNAPSHOTS_KEY = "eleve:snapshots:v1";

/** Every record Erase everything removes besides the two stores: version 1 data, the /next/ copies and the old snapshots. */
export const LEFTOVER_KEYS = [LEGACY_RESUMES_KEY, LEGACY_LIBRARY_KEY, NEXT_KEYS.career, NEXT_KEYS.apps, SNAPSHOTS_KEY];

const useMoved = create<{ done: boolean }>()(() => ({ done: false }));
let moving: Promise<void> | null = null;

/** True once both stores have loaded and any data from version 1 or /next/ has been brought in. */
export function useReady(): boolean {
  const loaded = useLoad((s) => s.career && s.apps);
  const done = useMoved((s) => s.done);
  useEffect(() => {
    if (!loaded || moving) return;
    moving = migrateIfNeeded()
      .then(carryOverNext)
      .then(() => dropRaw(SNAPSHOTS_KEY))
      .catch(() => {
        // Never block the app on a move; the old records stay where they were.
      })
      .finally(() => useMoved.setState({ done: true }));
  }, [loaded]);
  return loaded && done;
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

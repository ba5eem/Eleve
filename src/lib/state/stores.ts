import { create } from "zustand";
import { persist, type PersistStorage } from "zustand/middleware";
import { emptyLibrary, normalizeLibrary, type CareerLibrary } from "../engine/career.ts";
import { migrateApplication, type Application } from "../engine/application.ts";
import { migrateLegacy, readPersisted } from "../engine/migrate.ts";
import { mergeApplications } from "../engine/backup.ts";

/**
 * Persisted stores for the web app. The storage is passed in (IndexedDB with
 * revision checks on the web; anything that implements PersistStorage in
 * tests).
 *
 * - career:       the career library (canonical facts), key "eleve:career:v2"
 * - applications: one entry per job, key "eleve:applications:v2"
 *
 * Both records are at schema version 3. Records from version 2 load through
 * merge(), which converts them (statuses, missing letter paragraphs); the
 * converted copy is saved with the next change. Records from a newer version
 * are refused by the storage and left untouched.
 *
 * Data from the first version of Elevé ("eleve:v1" resumes and
 * "eleve:library:v1" snippets) is migrated once and left in place.
 */

export const CAREER_KEY = "eleve:career:v2";
export const APPS_KEY = "eleve:applications:v2";
export const LEGACY_RESUMES_KEY = "eleve:v1";
export const LEGACY_LIBRARY_KEY = "eleve:library:v1";

export interface CareerState {
  library: CareerLibrary;
  /** Set once the one-time legacy migration has run. */
  migrated: boolean;
  /** What the migration brought over, shown once on the home screen. */
  migrationNote: string | null;
  setLibrary: (fn: (lib: CareerLibrary) => CareerLibrary) => void;
  replaceLibrary: (lib: CareerLibrary) => void;
  dismissNote: () => void;
  /** Empty the library in memory (erasing storage is the caller's job). Version 1 data is not brought back: `migrated` stays set. */
  reset: () => void;
}

export interface AppsState {
  apps: Application[];
  add: (app: Application) => void;
  update: (id: string, fn: (app: Application) => Application) => void;
  remove: (id: string) => void;
  /** Add applications; one already here is replaced only by a more recently changed copy. */
  importMany: (apps: Application[]) => { added: number; updated: number };
  /** Delete every application. */
  clear: () => void;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyStorage = PersistStorage<any>;

/** Load progress, kept outside the persisted stores so marking a store loaded never writes it. */
export interface LoadState {
  career: boolean;
  apps: boolean;
}

export interface StoreOptions {
  /** Register a callback that reloads a store when another tab saves its key. */
  onExternalChange?: (key: string, reload: () => void) => void;
  /** Storage keys, so a second app (the new interface at /next/) keeps its own data. Defaults to CAREER_KEY and APPS_KEY. */
  keys?: { career: string; apps: string };
}

export function createStores(storage: AnyStorage, readRaw: (key: string) => Promise<string | null>, options: StoreOptions = {}) {
  const careerKey = options.keys?.career ?? CAREER_KEY;
  const appsKey = options.keys?.apps ?? APPS_KEY;
  const useLoad = create<LoadState>()(() => ({ career: false, apps: false }));
  const useCareer = create<CareerState>()(
    persist(
      (set) => ({
        library: emptyLibrary(),
        migrated: false,
        migrationNote: null,
        setLibrary: (fn) => set((s) => ({ library: { ...fn(s.library), updatedAt: Date.now() } })),
        replaceLibrary: (library) => set({ library: normalizeLibrary(library) }),
        dismissNote: () => set({ migrationNote: null }),
        reset: () => set({ library: emptyLibrary(), migrated: true, migrationNote: null }),
      }),
      {
        name: careerKey,
        // Version 3 added cover letter paragraphs; normalizeLibrary fills them in for older records.
        version: 3,
        migrate: (persisted) => persisted as CareerState,
        storage,
        partialize: ({ library, migrated, migrationNote }) => ({ library, migrated, migrationNote }) as CareerState,
        merge: (persisted, current) => {
          const p = (persisted ?? {}) as Partial<CareerState>;
          return { ...current, ...p, library: normalizeLibrary(p.library) };
        },
        onRehydrateStorage: () => () => useLoad.setState({ career: true }),
      },
    ),
  );

  const useApplications = create<AppsState>()(
    persist(
      (set, get) => ({
        apps: [],
        add: (app) => set((s) => ({ apps: [app, ...s.apps] })),
        update: (id, fn) => set((s) => ({ apps: s.apps.map((a) => (a.id === id ? { ...fn(a), updatedAt: Date.now() } : a)) })),
        remove: (id) => set((s) => ({ apps: s.apps.filter((a) => a.id !== id) })),
        importMany: (incoming) => {
          const { apps, added, updated } = mergeApplications(get().apps, incoming);
          if (added || updated) set({ apps });
          return { added, updated };
        },
        clear: () => set({ apps: [] }),
      }),
      {
        name: appsKey,
        // Version 3 renamed the statuses; merge() converts older records as they load.
        version: 3,
        migrate: (persisted) => persisted as AppsState,
        storage,
        partialize: ({ apps }) => ({ apps }) as AppsState,
        merge: (persisted, current) => {
          const p = (persisted ?? {}) as Partial<AppsState>;
          return { ...current, apps: Array.isArray(p.apps) ? p.apps.map(migrateApplication) : [] };
        },
        onRehydrateStorage: () => () => useLoad.setState({ apps: true }),
      },
    ),
  );

  /**
   * One-time migration from version 1. Safe to call repeatedly: it only runs
   * when nothing has been migrated yet and the new stores are empty.
   */
  async function migrateIfNeeded(): Promise<void> {
    const career = useCareer.getState();
    if (career.migrated) return;
    const appsEmpty = useApplications.getState().apps.length === 0;
    const libEmpty = career.library.roles.length === 0 && career.library.skills.length === 0;
    if (!appsEmpty || !libEmpty) {
      useCareer.setState({ migrated: true });
      return;
    }
    try {
      const [rawResumes, rawLibrary] = await Promise.all([readRaw(LEGACY_RESUMES_KEY), readRaw(LEGACY_LIBRARY_KEY)]);
      const result = migrateLegacy({ resumes: readPersisted(rawResumes, "resumes"), snippets: readPersisted(rawLibrary, "snippets") });
      const moved = result.summary.resumes + result.summary.snippets;
      useCareer.setState({
        library: moved ? result.library : useCareer.getState().library,
        migrated: true,
        migrationNote: moved
          ? `We moved your saved resumes into your new career library${result.applications.length ? ` and ${result.applications.length} tailored version${result.applications.length > 1 ? "s" : ""} into Applications` : ""}. Nothing was deleted.`
          : null,
      });
      if (result.applications.length) useApplications.getState().importMany(result.applications);
    } catch {
      // Never block the app on migration; the old data stays where it was.
      useCareer.setState({ migrated: true });
    }
  }

  options.onExternalChange?.(careerKey, () => void useCareer.persist.rehydrate());
  options.onExternalChange?.(appsKey, () => void useApplications.persist.rehydrate());

  return { useCareer, useApplications, useLoad, migrateIfNeeded };
}

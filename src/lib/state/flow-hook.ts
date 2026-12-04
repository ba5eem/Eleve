import { useCallback, useDeferredValue, useMemo } from "react";
import { analyze, match, scoreDraft, type Application } from "../engine/application.ts";
import { effectiveLibrary, type FlowState } from "../engine/flow.ts";
import type { CareerLibrary } from "../engine/career.ts";
import type { createStores } from "./stores.ts";

type Stores = ReturnType<typeof createStores>;

/**
 * Builds the `useFlow(id)` hook for a platform's stores. Everything a step
 * needs: the application, the library as this application sees it, the
 * analyzed job, the match report and the current scores. Heavy analysis runs
 * on deferred values so typing stays smooth. Shared by web and iPhone.
 */
export function createUseFlow({ useCareer, useApplications }: Pick<Stores, "useCareer" | "useApplications">) {
  return function useFlow(id: string) {
    const app = useApplications((s) => s.apps.find((a) => a.id === id));
    const update = useApplications((s) => s.update);
    const library = useCareer((s) => s.library);
    const setLibrary = useCareer((s) => s.setLibrary);

    const dApp = useDeferredValue(app);
    const dLib = useDeferredValue(library);

    const lib = useMemo(() => (dApp ? effectiveLibrary(dApp, dLib) : dLib), [dApp, dLib]);
    const job = useMemo(() => (dApp ? analyze(dApp) : null), [dApp?.job.posting, dApp?.job.title, dApp?.job.company, dApp?.ignored]); // eslint-disable-line react-hooks/exhaustive-deps
    const report = useMemo(() => (dApp && job ? match(dApp, lib, job) : null), [dApp, lib, job]);
    const score = useMemo(() => (dApp?.draft && job ? scoreDraft(dApp.draft, lib, dApp, job) : null), [dApp, lib, job]);

    const setApp = useCallback((fn: (a: Application) => Application) => update(id, fn), [update, id]);

    /** Apply a transition that may change both the application and the library. */
    const transition = useCallback(
      (fn: (s: FlowState) => FlowState) => {
        const a = useApplications.getState().apps.find((x) => x.id === id);
        if (!a) return;
        const before = useCareer.getState().library;
        const next = fn({ app: a, lib: before });
        if (next.lib !== before) setLibrary(() => next.lib);
        if (next.app !== a) update(id, () => next.app);
      },
      [id, setLibrary, update],
    );

    const changeLibrary = useCallback((fn: (l: CareerLibrary) => CareerLibrary) => setLibrary(fn), [setLibrary]);

    return { app, rawLibrary: library, lib, job, report, score, setApp, transition, changeLibrary };
  };
}

export type FlowApi = ReturnType<ReturnType<typeof createUseFlow>>;

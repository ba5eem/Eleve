"use client";

import { useEffect, useState } from "react";
import { idbStateStorage, idbStorage } from "./idb-storage";
import { createStores } from "./state/stores";

/** Web stores, persisted to IndexedDB. */
export const { useCareer, useApplications, migrateIfNeeded } = createStores(idbStorage!, async (key) => (await idbStateStorage.getItem(key)) as string | null);

/** True once both stores have loaded and any one-time migration has run. */
export function useReady(): boolean {
  const career = useCareer((s) => s.hydrated);
  const apps = useApplications((s) => s.hydrated);
  const [migrated, setMigrated] = useState(false);
  useEffect(() => {
    if (career && apps) migrateIfNeeded().finally(() => setMigrated(true));
  }, [career, apps]);
  return career && apps && migrated;
}

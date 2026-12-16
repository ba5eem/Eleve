"use client";

import { useEffect, useState } from "react";
import { eraseKeys, onExternalChange, readRaw, revisionedStorage, settle, useStorageStatus } from "./idb-storage";
import { APPS_KEY, CAREER_KEY, createStores } from "./state/stores";
import { emptyLibrary } from "./engine/career";
import { useSession } from "./state/session";
import { clearPacketCache } from "./generate-client";

/** Web stores, persisted to IndexedDB with revision checks. */
export const { useCareer, useApplications, useLoad, migrateIfNeeded } = createStores(revisionedStorage(3), readRaw, { onExternalChange });

/** True once both stores have loaded and any one-time migration has run. */
export function useReady(): boolean {
  const career = useLoad((s) => s.career);
  const apps = useLoad((s) => s.apps);
  const [migrated, setMigrated] = useState(false);
  useEffect(() => {
    if (career && apps) migrateIfNeeded().finally(() => setMigrated(true));
  }, [career, apps]);
  return career && apps && migrated;
}

/**
 * Erase everything Elevé keeps in this browser: the career library,
 * applications, version 1 data and any leftover copies, then start empty.
 * Other open tabs reload the empty data, or are asked to reload. Returns
 * false if something couldn't be removed.
 */
export async function eraseEverything(): Promise<boolean> {
  const ok = await eraseKeys();
  useCareer.setState({ library: emptyLibrary(), migrated: true, migrationNote: null });
  useApplications.setState({ apps: [] });
  // The posting being worked on and the last generated packet hold personal data too.
  useSession.getState().clear();
  try {
    sessionStorage.removeItem("eleve-session");
  } catch {
    // storage unavailable: nothing kept there
  }
  clearPacketCache();
  await settle();
  const health = useStorageStatus.getState().keys;
  return ok && health[CAREER_KEY] !== "failed" && health[APPS_KEY] !== "failed";
}

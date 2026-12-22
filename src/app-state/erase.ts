"use client";

import { create } from "zustand";
import { erasedLibrary } from "./library";
import { useOwner } from "./owner";
import { clearPacketCache } from "@/lib/generate-client";
import { eraseKeys, unreadableKey, useStorageStatus } from "@/lib/idb-storage";
import { clearShared } from "@/lib/shared-in";
import { APP_KEYS, LEFTOVER_KEYS, useApplications, useCareer, useOpen } from "./store";

/** Counts erasures, so screens that keep their own undo history can drop it. */
export const useErased = create<{ count: number }>()(() => ({ count: 0 }));

/**
 * Erase everything on this device: the library, every opportunity, the
 * sign-in with its API key, and the records the app no longer reads (version 1
 * data, the /next/ copies, unreadable copies kept by the storage, a posting
 * shared from another app). Resolves to false when something may still be
 * there, so the screen never says "erased" when it isn't.
 */
export async function eraseEverything(): Promise<boolean> {
  useApplications.getState().clear();
  useOpen.getState().open(null);
  useCareer.getState().replaceLibrary(erasedLibrary());
  const signedOut = useOwner.getState().forget();
  clearPacketCache();
  useErased.setState((s) => ({ count: s.count + 1 }));
  // After the stores are emptied: their saves go first (eraseKeys settles them), then the rest goes.
  // Resolves once that has reached storage, so "erased" is only said when a reload can't bring anything back
  // (version 1 data left in storage would otherwise be migrated again).
  const erased = await eraseKeys([...LEFTOVER_KEYS, ...[...Object.values(APP_KEYS), ...LEFTOVER_KEYS].map(unreadableKey)]);
  // The stores save their empty state themselves. Where that didn't reach storage (a full disk, a tab that fell
  // behind another one), the old record is still there: delete it instead.
  const health = useStorageStatus.getState().keys;
  const stuck = Object.values(APP_KEYS).filter((k) => ["failed", "conflict", "newer"].includes(health[k] ?? "ok"));
  const saved = !stuck.length || (await eraseKeys(stuck));
  const unshared = await clearShared();
  return signedOut && erased && saved && unshared;
}

export const ERASED = "Everything on this device is erased.";
export const ERASE_FAILED = "Some of your data couldn't be erased, so it may still be on this device. Try again. If that doesn't work, clear this site's data in your browser's settings.";

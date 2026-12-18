"use client";

import { create } from "zustand";
import { erasedLibrary } from "./library";
import { useOwner } from "./owner";
import { eraseKeys, unreadableKey } from "@/lib/idb-storage";
import { APP_KEYS, LEFTOVER_KEYS, useApplications, useCareer, useOpen } from "./store";

/** Counts erasures, so screens that keep their own undo history can drop it. */
export const useErased = create<{ count: number }>()(() => ({ count: 0 }));

/**
 * Erase everything on this device: the library, every opportunity, the
 * sign-in with its API key, and the records the app no longer reads (version 1
 * data, the /next/ copies, unreadable copies kept by the storage).
 */
export function eraseEverything(): void {
  useApplications.getState().clear();
  useOpen.getState().open(null);
  useCareer.getState().replaceLibrary(erasedLibrary());
  useOwner.getState().forget();
  useErased.setState((s) => ({ count: s.count + 1 }));
  // After the stores are emptied: their saves go first (eraseKeys settles them), then the rest goes.
  void eraseKeys([...LEFTOVER_KEYS, ...[...Object.values(APP_KEYS), ...LEFTOVER_KEYS].map(unreadableKey)]);
}

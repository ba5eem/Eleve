"use client";

import { create } from "zustand";
import { erasedLibrary } from "./library";
import { useOwner } from "./owner";
import { useApplications, useCareer, useOpen } from "./store";

/** Counts erasures, so screens that keep their own undo history can drop it. */
export const useErased = create<{ count: number }>()(() => ({ count: 0 }));

/** Erase everything on this device: the library, every opportunity, and the sign-in with its API key. */
export function eraseEverything(): void {
  useApplications.getState().clear();
  useOpen.getState().open(null);
  useCareer.getState().replaceLibrary(erasedLibrary());
  useOwner.getState().forget();
  useErased.setState((s) => ({ count: s.count + 1 }));
}

"use client";

import { useEffect, useState } from "react";
import { saveBlob } from "./export";
import { makeBackup } from "./engine/backup";
import type { CareerLibrary } from "./engine/career";
import type { Application } from "./engine/application";

const LAST_BACKUP_KEY = "eleve-last-backup";
const listeners = new Set<(t: number | null) => void>();

function readLastBackup(): number | null {
  try {
    const v = Number(localStorage.getItem(LAST_BACKUP_KEY));
    return Number.isFinite(v) && v > 0 ? v : null;
  } catch {
    return null;
  }
}

/** Download everything as an Elevé backup file and remember when. */
export function downloadBackup(library: CareerLibrary, applications: Application[]): void {
  const blob = new Blob([JSON.stringify(makeBackup(library, applications), null, 2)], { type: "application/json" });
  saveBlob(blob, `eleve-backup-${new Date().toISOString().slice(0, 10)}.json`);
  const now = Date.now();
  try {
    localStorage.setItem(LAST_BACKUP_KEY, String(now));
  } catch {
    // Private mode: the reminder just won't remember this download.
  }
  listeners.forEach((l) => l(now));
}

/** When a backup was last downloaded in this browser, or null if never. */
export function useLastBackup(): number | null {
  const [last, setLast] = useState<number | null>(null);
  useEffect(() => {
    setLast(readLastBackup());
    listeners.add(setLast);
    return () => void listeners.delete(setLast);
  }, []);
  return last;
}

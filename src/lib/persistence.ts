"use client";

import { useCallback, useEffect, useState } from "react";

/**
 * Whether the browser has agreed not to clear Elevé's data to free space,
 * and how much space it uses. Browsers that don't say are treated as "unknown",
 * never as protected.
 */
export interface Persistence {
  /** true: protected; false: may be cleared; null: the browser doesn't say. */
  persisted: boolean | null;
  /** Bytes this site uses, if the browser says. */
  usage: number | null;
  /** Ask again. Some browsers grant it only after a click, or once the app is installed. */
  ask: () => Promise<boolean>;
}

export function usePersistence(): Persistence {
  const [persisted, setPersisted] = useState<boolean | null>(null);
  const [usage, setUsage] = useState<number | null>(null);

  useEffect(() => {
    const storage = typeof navigator === "undefined" ? undefined : navigator.storage;
    if (!storage) return;
    let live = true;
    storage.persisted?.().then((p) => live && setPersisted(p), () => {});
    storage.estimate?.().then((e) => live && setUsage(e.usage ?? null), () => {});
    return () => {
      live = false;
    };
  }, []);

  const ask = useCallback(async () => {
    try {
      const ok = (await navigator.storage?.persist?.()) ?? false;
      setPersisted(ok);
      return ok;
    } catch {
      return false;
    }
  }, []);

  return { persisted, usage, ask };
}

/** "1.2 MB" */
export function formatBytes(n: number): string {
  if (n < 1024) return `${n} bytes`;
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

const DAY = 86_400_000;
/** How old a backup can get before an unprotected browser gets a reminder. */
export const BACKUP_STALE_DAYS = 14;

/** True when data could be cleared by the browser and no recent backup exists. */
export function atRisk(persisted: boolean | null, lastBackup: number | null, now = Date.now()): boolean {
  if (persisted === true) return false;
  return lastBackup == null || now - lastBackup > BACKUP_STALE_DAYS * DAY;
}

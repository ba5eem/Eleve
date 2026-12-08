"use client";

import { readFallback, readUnreadable, useStorageStatus, type KeyHealth } from "@/lib/idb-storage";
import { saveBlob } from "@/lib/export";

const MESSAGES: Record<Exclude<KeyHealth, "ok">, string> = {
  conflict: "Elevé was changed in another tab, so your latest changes here weren't saved. Reload to see the current version.",
  newer: "This browser has data saved by a newer version of Elevé. Saving is paused so it isn't overwritten. Reload to update the app.",
  fallback: "IndexedDB became available again and has a different copy from the fallback storage. Download the fallback copy to recover any edits made while IndexedDB was unavailable.",
  recovered: "Some saved data couldn't be read, so Elevé started without it. A copy was kept: download it before you erase anything.",
  failed: "Your latest changes couldn't be saved on this device. Check your browser's storage space, then reload.",
};
const ORDER: Exclude<KeyHealth, "ok">[] = ["newer", "conflict", "failed", "recovered", "fallback"];

/** Shows storage problems (conflicts, unreadable data, failed saves) above the app. */
export function StorageBanner() {
  const keys = useStorageStatus((s) => s.keys);
  const set = useStorageStatus((s) => s.set);
  const problem = ORDER.find((h) => Object.values(keys).includes(h));
  if (!problem) return null;
  const names = Object.entries(keys)
    .filter(([, h]) => h === problem)
    .map(([k]) => k);

  const download = async () => {
    for (const name of names) {
      const raw = problem === "fallback" ? readFallback(name) : await readUnreadable(name);
      if (raw != null) saveBlob(new Blob([raw], { type: "application/json" }), `${name.replace(/[^a-z0-9]+/gi, "-")}-${problem === "fallback" ? "fallback" : "unreadable"}.json`);
    }
  };

  return (
    <div role="alert" className="border-b border-amber-300 bg-amber-50 text-amber-950 dark:border-amber-700 dark:bg-amber-950 dark:text-amber-100 print:hidden">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 text-sm">
        <p className="min-w-0 flex-1">{MESSAGES[problem]}</p>
        {problem === "recovered" || problem === "fallback" ? (
          <>
            <button className="btn" onClick={download}>
              Download the copy
            </button>
            <button className="link" onClick={() => names.forEach((n) => set(n, "ok"))}>
              Dismiss
            </button>
          </>
        ) : (
          <button className="btn" onClick={() => window.location.reload()}>
            Reload
          </button>
        )}
      </div>
    </div>
  );
}

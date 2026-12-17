"use client";

import { readFallback, readUnreadable, useStorageStatus, type KeyHealth } from "@/lib/idb-storage";
import { makeBackup } from "@/lib/engine/backup";
import { saveBlob } from "@/lib/export";
import { NEXT_KEYS, useApplications, useCareer } from "@/app-state/store";

/* Storage problems for the new interface's own data (docs/ARCHITECTURE.md, section 11: "Saving fails"). */

const MESSAGES: Record<Exclude<KeyHealth, "ok">, string> = {
  newer: "This browser has data saved by a newer version of Elevé. Saving is paused so it isn't overwritten. Reload to update.",
  conflict: "Elevé was changed in another tab, so your latest changes here weren't saved. Download a backup of this tab, then reload.",
  failed: "Your latest changes couldn't be saved on this device. Download a backup now, then check your browser's storage space.",
  recovered: "Some saved data couldn't be read, so Elevé started without it. A copy was kept: download it before you change anything.",
  fallback: "Your browser's main storage is back and holds a different copy. Download the copy made while it was away, so no edits are lost.",
};
const ORDER: Exclude<KeyHealth, "ok">[] = ["newer", "conflict", "failed", "recovered", "fallback"];
const OURS = new Set(Object.values(NEXT_KEYS));

export function StorageAlert() {
  const keys = useStorageStatus((s) => s.keys);
  const set = useStorageStatus((s) => s.set);
  const mine = Object.entries(keys).filter(([k]) => OURS.has(k));
  const problem = ORDER.find((h) => mine.some(([, v]) => v === h));
  if (!problem) return null;
  const names = mine.filter(([, v]) => v === problem).map(([k]) => k);

  const backup = () => {
    const data = makeBackup(useCareer.getState().library, useApplications.getState().apps);
    saveBlob(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }), `eleve-backup-${data.exportedAt.slice(0, 10)}.json`);
  };
  const copies = async () => {
    for (const name of names) {
      const raw = problem === "fallback" ? readFallback(name) : await readUnreadable(name);
      if (raw != null) saveBlob(new Blob([raw], { type: "application/json" }), `${name.replace(/[^a-z0-9]+/gi, "-")}-${problem}.json`);
    }
  };
  const kept = problem === "recovered" || problem === "fallback";

  return (
    <div className="alert" role="alert">
      <div className="container alert__in">
        <p>{MESSAGES[problem]}</p>
        <div className="alert__actions">
          {problem !== "newer" && (
            <button type="button" className="btn btn--primary" onClick={kept ? copies : backup}>
              {kept ? "Download the copy" : "Download a backup"}
            </button>
          )}
          {kept ? (
            <button type="button" className="btn btn--quiet" onClick={() => names.forEach((n) => set(n, "ok"))}>
              Dismiss
            </button>
          ) : (
            <button type="button" className="btn btn--quiet" onClick={() => location.reload()}>
              Reload
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

"use client";

import { useEffect, useState } from "react";
import { formatBytes, usePersistence } from "@/lib/persistence";
import { listSnapshots, restoreSnapshot } from "@/lib/snapshots";
import { SNAPSHOT_LABEL, SNAPSHOT_LIMIT, type Snapshot } from "@/lib/engine/snapshots";
import { useApplications, useCareer } from "@/lib/store";
import { librarySize } from "@/lib/engine/career";
import { shortDate } from "./bits";
import { toast } from "@/components/ui";

const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;

/** Whether the browser may clear Elevé's data, and how to protect it. */
export function StorageProtection() {
  const { persisted, usage, ask } = usePersistence();
  return (
    <div className="mb-5 rounded-[14px] bg-wash px-4 py-3 text-sm" aria-live="polite">
      {persisted ? (
        <p>
          <strong className="font-semibold">Protected.</strong> This browser has agreed not to clear Elevé&apos;s data to free up space.
        </p>
      ) : (
        <>
          <p>
            <strong className="font-semibold">{persisted === false ? "Not protected yet." : "Protection unknown."}</strong> This browser may clear Elevé&apos;s data when space runs low, and Safari clears
            sites you haven&apos;t opened for a few weeks. Installing Elevé to your home screen or dock usually protects it. A recent backup always does.
          </p>
          {persisted === false && (
            <button
              className="btn btn-sm mt-2"
              onClick={async () => toast((await ask()) ? "Protected. This browser will keep Elevé's data." : "This browser didn't agree. Install Elevé, or keep a recent backup.")}
            >
              Ask to keep my data
            </button>
          )}
        </>
      )}
      {usage != null && usage > 0 && <p className="mt-1.5 text-[13px] text-muted">Elevé uses about {formatBytes(usage)} on this device.</p>}
    </div>
  );
}

/** The last few automatic copies, taken before big changes, each one restorable. */
export function SnapshotList() {
  const [list, setList] = useState<Snapshot[] | null>(null);
  const reload = () => listSnapshots().then(setList);
  // A restore, an import or a delete elsewhere on the page may have added a copy.
  const changed = useCareer((s) => s.library.updatedAt);
  const apps = useApplications((s) => s.apps.length);
  useEffect(() => {
    void reload();
  }, [changed, apps]);

  if (!list) return null;
  return (
    <div className="mt-6">
      <h3 className="font-semibold">Undo a big change</h3>
      <p className="mb-2 text-sm text-muted">Before a restore, an import or a delete, Elevé keeps a copy of everything on this device. The last {SNAPSHOT_LIMIT} are kept.</p>
      {list.length === 0 ? (
        <p className="text-sm text-muted">No copies yet.</p>
      ) : (
        <ul className="divide-y divide-line/60 rounded-[14px] bg-wash">
          {list.map((s) => {
            const size = librarySize(s.library);
            return (
              <li key={s.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 px-4 py-2.5 text-sm">
                <span className="min-w-0">
                  <span className="block font-semibold">{SNAPSHOT_LABEL[s.reason]}</span>
                  <span className="block text-[13px] text-muted">
                    {shortDate(s.at)} · {plural(size.roles, "role")}, {plural(size.achievements, "line")}, {plural(s.applications.length, "application")}
                  </span>
                </span>
                <button
                  className="btn btn-sm"
                  aria-label={`Restore the copy from ${shortDate(s.at)}: ${SNAPSHOT_LABEL[s.reason].toLowerCase()}`}
                  onClick={async () => {
                    if (!window.confirm("Put this copy back? It replaces your library and applications. What you have now is kept as another copy first, so you can switch back.")) return;
                    const ok = await restoreSnapshot(s.id);
                    toast(ok ? "Restored. Your previous data is kept as a copy." : "That copy couldn't be found.");
                    void reload();
                  }}
                >
                  Restore
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

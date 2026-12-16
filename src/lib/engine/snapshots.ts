import { normalizeLibrary, type CareerLibrary } from "./career.ts";
import type { Application } from "./application.ts";
import { normalizeApplication } from "./backup.ts";

/**
 * Local snapshots: a copy of the career library and applications taken just
 * before a change that touches a lot of data at once (restoring a backup,
 * importing a resume, deleting applications in bulk). The newest few are kept
 * on the device so a bad import can be undone without a backup file.
 */

export const SNAPSHOT_LIMIT = 5;

export type SnapshotReason = "restore" | "import" | "bulk-delete";

export interface Snapshot {
  id: string;
  at: number;
  reason: SnapshotReason;
  library: CareerLibrary;
  applications: Application[];
}

const REASONS: SnapshotReason[] = ["restore", "import", "bulk-delete"];

export const SNAPSHOT_LABEL: Record<SnapshotReason, string> = {
  restore: "Before restoring a backup",
  import: "Before importing a resume",
  "bulk-delete": "Before deleting an application",
};

/** Whether a library holds anything worth keeping a snapshot of. */
export function hasContent(lib: CareerLibrary): boolean {
  const p = lib.profile;
  return !!(
    p.name || p.email || p.phone || p.location || p.links.length ||
    lib.roles.length || lib.projects.length || lib.loose.length || lib.skills.length || lib.credentials.length ||
    lib.summaries.length || lib.headlines.length || (lib.letterParagraphs ?? []).length
  );
}

function uniqueId(list: Snapshot[], now: number): string {
  let n = 0;
  while (list.some((s) => s.id === `snap-${now}-${n}`)) n++;
  return `snap-${now}-${n}`;
}

/** Add a snapshot, newest first, keeping at most `limit`. Copies its inputs so later edits can't change it. */
export function addSnapshot(
  list: Snapshot[],
  library: CareerLibrary,
  applications: Application[],
  reason: SnapshotReason,
  now = Date.now(),
  limit = SNAPSHOT_LIMIT,
): Snapshot[] {
  const snap: Snapshot = { id: uniqueId(list, now), at: now, reason, library: structuredClone(library), applications: structuredClone(applications) };
  return [snap, ...list].slice(0, Math.max(1, limit));
}

/** Read stored snapshots, dropping any that are damaged. */
export function readSnapshots(input: unknown): Snapshot[] {
  if (!Array.isArray(input)) return [];
  const out: Snapshot[] = [];
  for (const s of input) {
    if (!s || typeof s !== "object") continue;
    const r = s as Record<string, unknown>;
    if (typeof r.id !== "string" || typeof r.at !== "number" || !REASONS.includes(r.reason as SnapshotReason)) continue;
    if (!r.library || typeof r.library !== "object" || !Array.isArray(r.applications)) continue;
    out.push({
      id: r.id,
      at: r.at,
      reason: r.reason as SnapshotReason,
      library: normalizeLibrary(r.library),
      applications: r.applications.map((a) => normalizeApplication(a, r.at as number)).filter((a): a is Application => !!a),
    });
  }
  return out.sort((a, b) => b.at - a.at).slice(0, SNAPSHOT_LIMIT);
}

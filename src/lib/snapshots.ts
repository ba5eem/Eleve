"use client";

import { readRaw, trackWrite, writeRaw } from "./idb-storage";
import { addSnapshot, hasContent, readSnapshots, type Snapshot, type SnapshotReason } from "./engine/snapshots";
import { useApplications, useCareer } from "./store";

/** Where the last few snapshots are kept. Erased with everything else by "Delete everything". */
export const SNAPSHOTS_KEY = "eleve:snapshots:v1";

export async function listSnapshots(): Promise<Snapshot[]> {
  try {
    const raw = await readRaw(SNAPSHOTS_KEY);
    return raw ? readSnapshots(JSON.parse(raw)) : [];
  } catch {
    return [];
  }
}

/**
 * Keep a copy of the current library and applications before a big change.
 * Best effort: a snapshot that can't be saved never blocks the change.
 */
export function takeSnapshot(reason: SnapshotReason): Promise<boolean> {
  const library = useCareer.getState().library;
  const applications = useApplications.getState().apps;
  if (!hasContent(library) && !applications.length) return Promise.resolve(false);
  // Tracked from the start, so an erase waits for it instead of being overtaken.
  return trackWrite(
    (async () => {
      const next = addSnapshot(await listSnapshots(), library, applications, reason);
      return writeRaw(SNAPSHOTS_KEY, JSON.stringify(next));
    })(),
  );
}

/** Put a snapshot back, replacing the current library and applications. A snapshot of the current state is taken first. */
export async function restoreSnapshot(id: string): Promise<boolean> {
  const snap = (await listSnapshots()).find((s) => s.id === id);
  if (!snap) return false;
  await takeSnapshot("restore");
  useCareer.getState().replaceLibrary(snap.library);
  useApplications.setState({ apps: snap.applications });
  return true;
}

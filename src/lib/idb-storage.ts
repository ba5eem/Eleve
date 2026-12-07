"use client";

import type { PersistStorage, StorageValue } from "zustand/middleware";
import { create } from "zustand";

/**
 * IndexedDB persistence for the app's Zustand stores.
 *
 * IndexedDB holds far more than localStorage and doesn't block the main
 * thread. Data saved by earlier versions in localStorage is moved over the
 * first time each key is read.
 *
 * Safety rules, each from a real way data was lost:
 *
 * - Revisions. Every saved record carries a revision number. A write only
 *   lands if the record still has the revision this tab last read or wrote,
 *   checked and written in one IndexedDB transaction. A tab that fell behind
 *   (another tab saved since) doesn't overwrite: its store is marked as in
 *   conflict and the page asks to reload. Tabs that are merely behind, with
 *   nothing unsaved, reload the record themselves when told of the change.
 * - Nothing is written for a key until it has been read, so a store that
 *   hasn't loaded can't save its empty starting state over real data.
 * - Unreadable or newer data is never overwritten silently. A record that
 *   isn't valid JSON is copied to "<key>:unreadable" first (it can be
 *   downloaded from the banner). A record from a newer version of Elevé is
 *   left alone and saving is paused until the page is reloaded.
 * - A write succeeds only once its transaction has committed. Failures are
 *   reported, not swallowed.
 * - Erasing removes every record Elevé owns, current and legacy, in both
 *   IndexedDB and localStorage, and tells other tabs.
 */
const DB_NAME = "eleve";
const STORE = "kv";
const CHANNEL = "eleve-storage";

export type KeyHealth =
  /** Loaded and saving normally. */
  | "ok"
  /** Another tab saved newer data; this tab's changes weren't saved. */
  | "conflict"
  /** The saved data is from a newer version of Elevé; saving is paused. */
  | "newer"
  /** The saved data couldn't be read; a copy was kept and the app started empty. */
  | "recovered"
  /** The last save failed. */
  | "failed";

export interface StorageStatus {
  keys: Record<string, KeyHealth>;
  set: (key: string, health: KeyHealth) => void;
}

/** Health of each persisted key, for the banner. Not persisted itself. */
export const useStorageStatus = create<StorageStatus>()((set) => ({
  keys: {},
  set: (key, health) => set((s) => (s.keys[key] === health ? s : { keys: { ...s.keys, [key]: health } })),
}));
const setHealth = (key: string, health: KeyHealth) => useStorageStatus.getState().set(key, health);

export const unreadableKey = (name: string) => `${name}:unreadable`;
const pendingKey = (name: string) => `${name}:pending`;

// --- IndexedDB -------------------------------------------------------------

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => req.result.createObjectStore(STORE);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    dbPromise.catch(() => (dbPromise = null));
  }
  return dbPromise;
}

/**
 * Run `work` in one transaction and resolve with its result once the
 * transaction has committed (not when a request succeeds: a transaction can
 * still abort after that).
 */
function transact<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore, done: (v: T) => void, abort: (e: unknown) => void) => void): Promise<T> {
  return openDb().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const t = db.transaction(STORE, mode);
        let result: T;
        let failure: unknown = null;
        t.oncomplete = () => (failure ? reject(failure) : resolve(result));
        t.onerror = () => reject(failure ?? t.error);
        t.onabort = () => reject(failure ?? t.error ?? new Error("Transaction aborted"));
        work(
          t.objectStore(STORE),
          (v) => (result = v),
          (e) => {
            failure = e;
            t.abort();
          },
        );
      }),
  );
}

const idbGet = (name: string) =>
  transact<string | null>("readonly", (s, done) => {
    const r = s.get(name);
    r.onsuccess = () => done((r.result as string | undefined) ?? null);
  });

const idbPut = (name: string, value: string) => transact<void>("readwrite", (s, done) => (s.put(value, name).onsuccess = () => done()));

function safeLocal(): Storage | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}
const hasIdb = () => typeof indexedDB !== "undefined";

/** Ask the browser not to evict our data under storage pressure (best effort). */
let persistRequested = false;
export async function requestPersistentStorage(): Promise<boolean> {
  if (persistRequested || typeof navigator === "undefined" || !navigator.storage?.persist) return false;
  persistRequested = true;
  try {
    return (await navigator.storage.persisted()) || (await navigator.storage.persist());
  } catch {
    return false;
  }
}

// --- Records ---------------------------------------------------------------

interface Record_ {
  state: unknown;
  version?: number;
  rev?: number;
}

/** Revision of a raw record: 0 when missing, -1 when unreadable. */
function revOf(raw: string | null): number {
  if (raw == null) return 0;
  try {
    const r = JSON.parse(raw) as Record_;
    return typeof r?.rev === "number" ? r.rev : 0;
  } catch {
    return -1;
  }
}

/**
 * Raw value of a key from wherever it lives, for the one-time version 1
 * migration. Doesn't take part in revisions.
 */
export async function readRaw(name: string): Promise<string | null> {
  if (!hasIdb()) return safeLocal()?.getItem(name) ?? null;
  try {
    return (await idbGet(name)) ?? safeLocal()?.getItem(name) ?? null;
  } catch {
    return safeLocal()?.getItem(name) ?? null;
  }
}

// --- Cross-tab notices -----------------------------------------------------

type Notice = { type: "saved"; name: string; rev: number } | { type: "erased" };
const channel: BroadcastChannel | null = typeof BroadcastChannel === "undefined" ? null : new BroadcastChannel(CHANNEL);
const reloaders = new Map<string, () => void>();

/** Called by a store so it can reload itself when another tab saves its key. */
export function onExternalChange(name: string, reload: () => void) {
  reloaders.set(name, reload);
}

channel?.addEventListener("message", (e: MessageEvent<Notice>) => {
  const n = e.data;
  const names = n.type === "erased" ? [...reloaders.keys()] : [n.name];
  for (const name of names) {
    const k = keys.get(name);
    if (!k || k.health === "newer") continue;
    if (n.type === "saved" && (k.rev ?? 0) >= n.rev) continue;
    // Changes not yet saved here would conflict: let the write find out.
    if (k.queued != null || k.writing) continue;
    if (n.type === "erased") k.rev = 0;
    reloaders.get(name)?.();
  }
});

// --- Per-key state ---------------------------------------------------------

interface KeyState {
  /** Revision this tab last read or wrote; null until the key was read. */
  rev: number | null;
  health: KeyHealth;
  /** Latest value waiting to be written (writes are coalesced). */
  queued: string | null;
  writing: Promise<void> | null;
}
const keys = new Map<string, KeyState>();
const keyState = (name: string) => {
  let k = keys.get(name);
  if (!k) keys.set(name, (k = { rev: null, health: "ok", queued: null, writing: null }));
  return k;
};
function mark(name: string, health: KeyHealth) {
  keyState(name).health = health;
  setHealth(name, health);
}

/**
 * Read a key. Applies a leftover write-ahead copy when it was based on the
 * saved revision, preserves unreadable data, and refuses newer data.
 */
async function load(name: string, version: number): Promise<StorageValue<unknown> | null> {
  const k = keyState(name);
  let raw: string | null;
  let fromIdb = hasIdb();
  try {
    if (fromIdb) {
      requestPersistentStorage();
      raw = await idbGet(name);
      if (raw == null) {
        // One-time move from localStorage (earlier versions of the app).
        const legacy = safeLocal()?.getItem(name) ?? null;
        if (legacy != null) {
          await idbPut(name, legacy);
          safeLocal()?.removeItem(name);
          raw = legacy;
        }
      }
    } else raw = safeLocal()?.getItem(name) ?? null;
  } catch {
    // Private mode or blocked IndexedDB: localStorage only.
    fromIdb = false;
    raw = safeLocal()?.getItem(name) ?? null;
  }
  k.rev = revOf(raw);

  // A write-ahead copy from a tab that closed mid-save wins, but only if it
  // was based on what is saved now.
  const pending = readPending(name);
  if (pending && pending.base === k.rev && k.rev >= 0) {
    try {
      await commit(name, pending.value, fromIdb);
      raw = pending.value;
    } catch {
      /* keep the saved copy */
    }
  }
  clearPending(name);

  if (raw == null) {
    mark(name, "ok");
    return null;
  }
  let parsed: Record_;
  try {
    parsed = JSON.parse(raw) as Record_;
    if (!parsed || typeof parsed !== "object" || !("state" in parsed)) throw new Error("not a store record");
  } catch {
    // Keep the bytes before anything can replace them.
    try {
      if (fromIdb) await idbPut(unreadableKey(name), raw);
      else safeLocal()?.setItem(unreadableKey(name), raw);
    } catch {
      // Couldn't keep a copy: don't let a save replace the original either.
      mark(name, "newer");
      return null;
    }
    mark(name, "recovered");
    return null;
  }
  if (typeof parsed.version === "number" && parsed.version > version) {
    mark(name, "newer");
    return null;
  }
  mark(name, "ok");
  return { state: parsed.state, version: parsed.version };
}

/** Write `value` if the saved revision is still `k.rev`; returns the new revision. */
async function commit(name: string, value: string, idb = hasIdb()): Promise<number> {
  const k = keyState(name);
  const base = k.rev ?? 0;
  const next = Math.max(base, 0) + 1;
  const record = withRev(value, next);
  if (idb) {
    await transact<void>("readwrite", (s, done, abort) => {
      const r = s.get(name);
      r.onsuccess = () => {
        if (revOf((r.result as string | undefined) ?? null) !== base) return abort(new ConflictError());
        s.put(record, name).onsuccess = () => done();
      };
    });
  } else {
    const ls = safeLocal();
    if (!ls) throw new Error("No storage");
    if (revOf(ls.getItem(name)) !== base) throw new ConflictError();
    ls.setItem(name, record);
  }
  k.rev = next;
  return next;
}

class ConflictError extends Error {
  constructor() {
    super("Saved by another tab");
  }
}

function withRev(value: string, rev: number): string {
  const r = JSON.parse(value) as Record_;
  return JSON.stringify({ ...r, rev });
}

function readPending(name: string): { base: number; value: string } | null {
  try {
    const raw = safeLocal()?.getItem(pendingKey(name));
    if (!raw) return null;
    const p = JSON.parse(raw) as { base: number; value: string };
    return typeof p.base === "number" && typeof p.value === "string" ? p : null;
  } catch {
    return null;
  }
}
function writePending(name: string, base: number, value: string) {
  try {
    safeLocal()?.setItem(pendingKey(name), JSON.stringify({ base, value }));
  } catch {
    /* quota or blocked: IndexedDB alone */
  }
}
function clearPending(name: string) {
  try {
    safeLocal()?.removeItem(pendingKey(name));
  } catch {
    /* ignore */
  }
}

/** Write the latest queued value, then anything queued meanwhile. */
function flush(name: string): Promise<void> {
  const k = keyState(name);
  if (k.writing) return k.writing;
  const run = async () => {
    while (k.queued != null && k.health !== "conflict" && k.health !== "newer") {
      const value = k.queued;
      k.queued = null;
      try {
        const rev = await commit(name, value);
        if (k.queued == null) clearPending(name);
        if (k.health !== "recovered") mark(name, "ok");
        channel?.postMessage({ type: "saved", name, rev } satisfies Notice);
      } catch (e) {
        clearPending(name);
        k.queued = null;
        mark(name, e instanceof ConflictError ? "conflict" : "failed");
      }
    }
  };
  k.writing = run().finally(() => (k.writing = null));
  return k.writing;
}

function save(name: string, value: string) {
  const k = keyState(name);
  // Not read yet, or saving is paused: don't write.
  if (k.rev == null || k.health === "conflict" || k.health === "newer") return Promise.resolve();
  k.queued = value;
  writePending(name, k.rev, value);
  return flush(name);
}

/** Zustand storage for a store saved under `name` at schema `version`. */
export function revisionedStorage<S>(version: number): PersistStorage<S> {
  return {
    getItem: (name) => load(name, version) as Promise<StorageValue<S> | null>,
    setItem: (name, value) => save(name, JSON.stringify(value)),
    removeItem: (name) => eraseKeys([name]).then(() => undefined),
  };
}

/** Wait for every queued save to finish (used before erasing and in tests). */
export async function settle(): Promise<void> {
  await Promise.all([...keys.keys()].map((n) => flush(n)));
}

/**
 * Delete records. With no list, every record Elevé owns: the whole IndexedDB
 * store and every "eleve:" key in localStorage (current, legacy, pending and
 * unreadable copies). Returns false if anything couldn't be removed.
 */
export async function eraseKeys(only?: string[]): Promise<boolean> {
  await settle();
  let ok = true;
  if (hasIdb()) {
    try {
      await transact<void>("readwrite", (s, done) => {
        if (only) {
          only.forEach((n) => s.delete(n));
          done();
        } else s.clear().onsuccess = () => done();
      });
    } catch {
      ok = false;
    }
  }
  const ls = safeLocal();
  if (ls) {
    try {
      const doomed: string[] = [];
      for (let i = 0; i < ls.length; i++) {
        const key = ls.key(i);
        if (key && (only ? only.some((n) => key === n || key === pendingKey(n)) : key.startsWith("eleve:"))) doomed.push(key);
      }
      doomed.forEach((key) => ls.removeItem(key));
    } catch {
      ok = false;
    }
  }
  for (const [name, k] of keys) {
    if (only && !only.includes(name)) continue;
    k.rev = 0;
    k.queued = null;
    mark(name, "ok");
  }
  channel?.postMessage({ type: "erased" } satisfies Notice);
  return ok;
}

/** The unreadable copy of a key, if one was kept. */
export async function readUnreadable(name: string): Promise<string | null> {
  return readRaw(unreadableKey(name));
}

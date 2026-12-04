"use client";

import { createJSONStorage, type StateStorage } from "zustand/middleware";

/**
 * Tiny IndexedDB key-value store used as the persistence layer for the
 * app's Zustand stores. IndexedDB holds far more than localStorage (often
 * hundreds of MB vs ~5 MB) and doesn't block the main thread.
 *
 * Data saved by earlier versions in localStorage is migrated automatically
 * the first time each key is read.
 */
const DB_NAME = "eleve";
const STORE = "kv";

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => req.result.createObjectStore(STORE);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }
  return dbPromise;
}

function tx<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return openDb().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const t = db.transaction(STORE, mode);
        const req = run(t.objectStore(STORE));
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
        // Commit right away instead of waiting for the event loop (where supported).
        if (mode === "readwrite") (t as IDBTransaction & { commit?: () => void }).commit?.();
      }),
  );
}

function safeLocal(): Storage | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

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

const hasIdb = () => typeof indexedDB !== "undefined";

/**
 * Write-ahead copy. IndexedDB writes are asynchronous, so a change made just
 * before the tab closes or reloads could be lost. Each write is first copied
 * synchronously to localStorage under a "pending" key, and the copy is removed
 * once IndexedDB has committed it. On the next read a leftover copy wins, since
 * it is newer. If localStorage is full or blocked, this is skipped.
 */
const pendingKey = (name: string) => `${name}:pending`;
function writePending(name: string, value: string) {
  try {
    safeLocal()?.setItem(pendingKey(name), value);
  } catch {
    /* quota or blocked: IndexedDB alone */
  }
}
function clearPending(name: string, value: string) {
  try {
    const ls = safeLocal();
    if (ls?.getItem(pendingKey(name)) === value) ls.removeItem(pendingKey(name));
  } catch {
    /* ignore */
  }
}

export const idbStateStorage: StateStorage = {
  async getItem(name) {
    if (!hasIdb()) return safeLocal()?.getItem(name) ?? null;
    try {
      requestPersistentStorage();
      const pending = safeLocal()?.getItem(pendingKey(name));
      if (pending != null) {
        await tx("readwrite", (s) => s.put(pending, name));
        clearPending(name, pending);
        return pending;
      }
      const value = await tx<string | undefined>("readonly", (s) => s.get(name) as IDBRequest<string | undefined>);
      if (value != null) return value;
      // One-time migration from localStorage (earlier versions of the app).
      const legacy = safeLocal()?.getItem(name);
      if (legacy != null) {
        await tx("readwrite", (s) => s.put(legacy, name));
        safeLocal()?.removeItem(name);
        return legacy;
      }
      return null;
    } catch {
      // Private mode or blocked IndexedDB: fall back to localStorage.
      return safeLocal()?.getItem(name) ?? null;
    }
  },
  async setItem(name, value) {
    if (!hasIdb()) return safeLocal()?.setItem(name, value);
    writePending(name, value);
    try {
      await tx("readwrite", (s) => s.put(value, name));
      clearPending(name, value);
    } catch {
      safeLocal()?.setItem(name, value);
    }
  },
  async removeItem(name) {
    if (!hasIdb()) return safeLocal()?.removeItem(name);
    try {
      try {
        safeLocal()?.removeItem(pendingKey(name));
      } catch {
        /* ignore */
      }
      await tx("readwrite", (s) => s.delete(name));
    } catch {
      safeLocal()?.removeItem(name);
    }
  },
};

export const idbStorage = createJSONStorage(() => idbStateStorage);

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
        const req = run(db.transaction(STORE, mode).objectStore(STORE));
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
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

export const idbStateStorage: StateStorage = {
  async getItem(name) {
    if (!hasIdb()) return safeLocal()?.getItem(name) ?? null;
    try {
      requestPersistentStorage();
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
    try {
      await tx("readwrite", (s) => s.put(value, name));
    } catch {
      safeLocal()?.setItem(name, value);
    }
  },
  async removeItem(name) {
    if (!hasIdb()) return safeLocal()?.removeItem(name);
    try {
      await tx("readwrite", (s) => s.delete(name));
    } catch {
      safeLocal()?.removeItem(name);
    }
  },
};

export const idbStorage = createJSONStorage(() => idbStateStorage);

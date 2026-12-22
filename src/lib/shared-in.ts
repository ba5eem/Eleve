"use client";

/*
 * A posting shared to the installed app. The service worker takes the share
 * (public/sw.js), keeps it in Cache Storage and opens /app/, so its text is
 * never in an address and never reaches the host. These names are the
 * worker's too.
 */

const CACHE = "eleve-share";
const KEY = "/__shared";

export interface SharedIn {
  title: string;
  text: string;
  url: string;
}

const available = () => typeof caches !== "undefined";

/** The posting waiting to be read, if any. Reading it removes it. */
export async function takeShared(): Promise<SharedIn | null> {
  if (!available()) return null;
  try {
    if (!(await caches.has(CACHE))) return null;
    const hit = await (await caches.open(CACHE)).match(KEY);
    const got = hit ? ((await hit.json()) as Partial<SharedIn>) : null;
    await caches.delete(CACHE);
    return got ? { title: String(got.title ?? ""), text: String(got.text ?? ""), url: String(got.url ?? "") } : null;
  } catch {
    return null;
  }
}

/**
 * Remove a share nobody opened, and any page earlier versions cached under an
 * address that held a posting. False when something couldn't be removed.
 */
export async function clearShared(): Promise<boolean> {
  if (!available()) return true;
  try {
    await caches.delete(CACHE);
    for (const name of await caches.keys()) {
      if (!name.startsWith("eleve-")) continue;
      const cache = await caches.open(name);
      for (const req of await cache.keys()) if (new URL(req.url).search) await cache.delete(req);
    }
    return true;
  } catch {
    return false;
  }
}

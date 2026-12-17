
/*
 * The owner's sign-in and Claude review, without the browser or the network:
 * the passphrase lock, the stored record, the review prompt, and reading the reply.
 *
 * The API key is encrypted with a key derived from the passphrase
 * (PBKDF2-SHA256 → AES-GCM-256). Only ciphertext is stored; the passphrase is
 * never stored. A known string is encrypted too, so a wrong passphrase is told
 * apart from a damaged record.
 */

export const OWNER_KEY = "eleve:next:owner";
const ITERATIONS = 310_000;
const CHECK = "eleve-owner-v1";

export interface Sealed {
  iv: string;
  ct: string;
}

export interface OwnerRecord {
  v: 1;
  email: string;
  salt: string;
  check: Sealed;
  /** The API key, sealed. Only there when the owner chose to save it. */
  key?: Sealed;
  model?: { id: string; label: string };
}

const enc = new TextEncoder();
const dec = new TextDecoder();
const b64 = (b: Uint8Array) => btoa(String.fromCharCode(...b));
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

export async function deriveKey(passphrase: string, salt: string): Promise<CryptoKey> {
  const base = await crypto.subtle.importKey("raw", enc.encode(passphrase), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({ name: "PBKDF2", hash: "SHA-256", salt: unb64(salt), iterations: ITERATIONS }, base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}

export async function seal(key: CryptoKey, text: string): Promise<Sealed> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, enc.encode(text)));
  return { iv: b64(iv), ct: b64(ct) };
}

/** Null when the key doesn't open it (wrong passphrase or a changed record). */
export async function open(key: CryptoKey, s: Sealed): Promise<string | null> {
  try {
    return dec.decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(s.iv) }, key, unb64(s.ct)));
  } catch {
    return null;
  }
}

export async function newRecord(email: string, passphrase: string): Promise<{ record: OwnerRecord; key: CryptoKey }> {
  const salt = b64(crypto.getRandomValues(new Uint8Array(16)));
  const key = await deriveKey(passphrase, salt);
  return { record: { v: 1, email: email.trim(), salt, check: await seal(key, CHECK) }, key };
}

/** The crypto key when the passphrase is right, otherwise null. */
export async function unlock(record: OwnerRecord, passphrase: string): Promise<CryptoKey | null> {
  const key = await deriveKey(passphrase, record.salt);
  return (await open(key, record.check)) === CHECK ? key : null;
}

const isSealed = (x: unknown): x is Sealed => !!x && typeof (x as Sealed).iv === "string" && typeof (x as Sealed).ct === "string";

export function readRecord(raw: string | null): OwnerRecord | null {
  if (!raw) return null;
  try {
    const r = JSON.parse(raw);
    if (r?.v !== 1 || typeof r.email !== "string" || typeof r.salt !== "string" || !isSealed(r.check)) return null;
    const model = r.model && typeof r.model.id === "string" ? { id: r.model.id, label: typeof r.model.label === "string" ? r.model.label : r.model.id } : undefined;
    return { v: 1, email: r.email, salt: r.salt, check: r.check, key: isSealed(r.key) ? r.key : undefined, model };
  } catch {
    return null;
  }
}

export { REVIEW_SYSTEM, parseReview, reviewLines, reviewPrompt, UnreadableReply, type ReviewKind } from "./review.ts";

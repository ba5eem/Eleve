import type { Doc } from "../ui/doc.ts";
import type { ReviewNote } from "../ui/scan.ts";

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

/* ---- the review --------------------------------------------------------- */

export type ReviewKind = "resume" | "letter";

/** The lines Claude sees: the id and text of each, as they are on screen. */
export function reviewLines(doc: Doc): { id: string; where: string; text: string }[] {
  const out: { id: string; where: string; text: string }[] = [];
  for (const [id, text] of Object.entries(doc.singles)) if (text.trim()) out.push({ id, where: id === "skills" ? "Skills" : id === "summary" ? "Summary" : id, text });
  for (const g of doc.groups)
    for (const b of g.bullets)
      if (b.text.trim()) out.push({ id: b.id, where: g.kind === "letter" ? "Paragraph" : [g.title, g.org].filter(Boolean).join(", "), text: b.text });
  return out;
}

export const REVIEW_SYSTEM = `You review a job seeker's resume or cover letter against one job posting, line by line, as an experienced recruiter would.

Mark only the lines worth changing for this posting: vague or weak wording, a missing result, a mismatch with what the posting asks for, or a line in the wrong voice. Leave good lines alone. A short list is better than a long one.

For each line you mark, write a note of one or two plain sentences saying what to change and why. Add a suggested rewrite when you can write a better line. A rewrite must keep to the facts already in that line and the rest of the document: never invent employers, numbers, dates, tools or results. Where a fact is missing, say so in the note instead of making one up.

Reply with JSON only, no other text, in exactly this shape:
{"notes":[{"id":"<line id>","note":"<what to change and why>","suggestion":"<rewritten line, or omit>"}]}
Use only the line ids given. If nothing needs changing, reply {"notes":[]}.`;

export function reviewPrompt(kind: ReviewKind, posting: string, doc: Doc): string {
  const lines = reviewLines(doc)
    .map((l) => `[${l.id}] (${l.where}) ${l.text}`)
    .join("\n");
  return `<posting>\n${posting.trim()}\n</posting>\n\n<${kind === "resume" ? "resume" : "cover_letter"}>\n${lines}\n</${kind === "resume" ? "resume" : "cover_letter"}>\n\nReview this ${kind === "resume" ? "resume" : "cover letter"} for the posting above.`;
}

export class UnreadableReply extends Error {
  constructor() {
    super("Claude's reply couldn't be read. Try again.");
  }
}

/** Read Claude's reply. Keeps notes on known lines only, one per line, trimmed. */
export function parseReview(text: string, ids: Iterable<string>): ReviewNote[] {
  const known = new Set(ids);
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end < start) throw new UnreadableReply();
  let data: unknown;
  try {
    data = JSON.parse(text.slice(start, end + 1));
  } catch {
    throw new UnreadableReply();
  }
  const notes = (data as { notes?: unknown })?.notes;
  if (!Array.isArray(notes)) throw new UnreadableReply();
  const out: ReviewNote[] = [];
  const seen = new Set<string>();
  for (const n of notes) {
    const id = typeof n?.id === "string" ? n.id : "";
    const note = typeof n?.note === "string" ? n.note.trim() : "";
    if (!known.has(id) || seen.has(id) || !note) continue;
    seen.add(id);
    const suggestion = typeof n.suggestion === "string" ? n.suggestion.trim() : "";
    out.push(suggestion ? { id, note, suggestion } : { id, note });
  }
  return out;
}

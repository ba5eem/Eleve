"use client";

import type Anthropic from "@anthropic-ai/sdk";
import { create } from "zustand";
import type { AdminState, ModelChoice } from "@/ui/AdminPanel";
import type { Doc } from "@/ui/doc";
import type { ReviewNote } from "@/ui/scan";
import { newRecord, open, OWNER_KEY, parseReview, readRecord, REVIEW_SYSTEM, reviewLines, reviewPrompt, seal, unlock, UnreadableReply, type OwnerRecord, type ReviewKind } from "./owner-core";

/*
 * The owner's sign-in, held in memory for this tab. The record in localStorage
 * holds the email, the salt, a check value and, only if the owner chose to
 * save it, the API key sealed with the passphrase. Nothing here is part of a
 * backup or an export. Requests go from the browser straight to Anthropic.
 */

interface Session {
  email: string;
  crypto: CryptoKey;
  apiKey: string | null;
  remembered: boolean;
  model: ModelChoice | null;
}

interface OwnerStore {
  state: AdminState;
  session: Session | null;
  load: () => void;
  setUp: (email: string, passphrase: string) => Promise<string | null>;
  signIn: (email: string, passphrase: string) => Promise<string | null>;
  loadModels: (key: string | null) => Promise<{ models: ModelChoice[] } | { error: string }>;
  saveKey: (key: string | null, model: ModelChoice, remember: boolean) => Promise<string | null>;
  signOut: () => void;
  forget: () => void;
}

const readStored = () => (typeof localStorage === "undefined" ? null : readRecord(localStorage.getItem(OWNER_KEY)));
const write = (r: OwnerRecord) => localStorage.setItem(OWNER_KEY, JSON.stringify(r));
const stateOf = (s: Session): AdminState => ({ kind: "open", email: s.email, key: s.apiKey ? { end: s.apiKey.slice(-4), remembered: s.remembered } : null, model: s.model });

// The SDK is loaded only when the owner talks to Anthropic, so nobody else downloads it.
type Sdk = typeof Anthropic;
const sdk = (): Promise<Sdk> => import("@anthropic-ai/sdk").then((m) => m.default);
const client = (A: Sdk, apiKey: string) => new A({ apiKey, dangerouslyAllowBrowser: true, maxRetries: 1 });

/** A message the owner can act on, for whatever went wrong talking to Anthropic. */
export function problemText(e: unknown, Anthropic?: Sdk): string {
  if (e instanceof UnreadableReply) return e.message;
  if (!Anthropic) return typeof navigator !== "undefined" && !navigator.onLine ? "Couldn't reach Anthropic. Check your connection and try again." : "Claude couldn't review this. Try again.";
  if (e instanceof Anthropic.AuthenticationError) return "Anthropic didn't accept this key. Check it in the Anthropic Console and paste it again.";
  if (e instanceof Anthropic.PermissionDeniedError) return "This key isn't allowed to use that. Check its workspace in the Anthropic Console.";
  if (e instanceof Anthropic.NotFoundError) return "Anthropic doesn't offer that model to this key any more. Choose another under Owner.";
  if (e instanceof Anthropic.RateLimitError) return "Anthropic says too many requests right now. Wait a minute and try again.";
  if (e instanceof Anthropic.APIConnectionError || (typeof navigator !== "undefined" && !navigator.onLine)) return "Couldn't reach Anthropic. Check your connection and try again.";
  if (e instanceof Anthropic.APIError && (e.status ?? 0) >= 500) return "Anthropic had a problem. Try again in a minute.";
  if (e instanceof Anthropic.APIError) return `Anthropic refused the request${e.status ? ` (${e.status})` : ""}. Try again, or choose another model under Owner.`;
  return "Claude couldn't review this. Try again.";
}

export const useOwner = create<OwnerStore>((set, get) => ({
  state: { kind: "setup" },
  session: null,
  load: () => {
    if (get().session) return;
    const r = readStored();
    set({ state: r ? { kind: "locked", email: r.email } : { kind: "setup" } });
  },
  setUp: async (email, passphrase) => {
    const { record, key } = await newRecord(email, passphrase);
    write(record);
    const session: Session = { email: record.email, crypto: key, apiKey: null, remembered: false, model: null };
    set({ session, state: stateOf(session) });
    return null;
  },
  signIn: async (email, passphrase) => {
    const r = readStored();
    if (!r) return "There's no sign-in on this browser. Start over to set one up.";
    const key = await unlock(r, passphrase);
    if (!key || email.trim().toLowerCase() !== r.email.toLowerCase()) return "That email and passphrase don't unlock this browser's sign-in.";
    const apiKey = r.key ? await open(key, r.key) : null;
    const session: Session = { email: r.email, crypto: key, apiKey, remembered: !!apiKey, model: r.model ?? null };
    set({ session, state: stateOf(session) });
    return null;
  },
  loadModels: async (key) => {
    const apiKey = key?.trim() || get().session?.apiKey;
    if (!apiKey) return { error: "Paste your API key first." };
    let A: Sdk | undefined;
    try {
      A = await sdk();
      const models: ModelChoice[] = [];
      for await (const m of client(A, apiKey).models.list({ limit: 100 })) models.push({ id: m.id, label: m.display_name || m.id });
      return models.length ? { models } : { error: "Anthropic lists no models for this key." };
    } catch (e) {
      return { error: problemText(e, A) };
    }
  },
  saveKey: async (key, model, remember) => {
    const s = get().session;
    const r = readStored();
    if (!s || !r) return "Sign in again first.";
    const apiKey = key?.trim() || s.apiKey;
    if (!apiKey) return "Paste your API key first.";
    const next: OwnerRecord = { ...r, model, key: remember ? await seal(s.crypto, apiKey) : undefined };
    write(next);
    const session: Session = { ...s, apiKey, remembered: remember, model };
    set({ session, state: stateOf(session) });
    return null;
  },
  signOut: () => {
    const s = get().session;
    set({ session: null, state: s ? { kind: "locked", email: s.email } : { kind: "setup" } });
  },
  forget: () => {
    localStorage.removeItem(OWNER_KEY);
    set({ session: null, state: { kind: "setup" } });
  },
}));

/** True when the owner is signed in with a key and a model, so a review can run. */
export const useCanReview = () => useOwner((o) => !!o.session?.apiKey && !!o.session.model);

/** Send the posting and the document's lines to Claude, and read back notes on lines. */
export async function reviewDoc(kind: ReviewKind, posting: string, doc: Doc): Promise<ReviewNote[]> {
  const s = useOwner.getState().session;
  if (!s?.apiKey || !s.model) throw new Error("Sign in under Owner and choose a model first.");
  const lines = reviewLines(doc);
  if (!lines.length) return [];
  let res: Anthropic.Message;
  let A: Sdk | undefined;
  try {
    A = await sdk();
    res = await client(A, s.apiKey).messages.create({
      model: s.model.id,
      max_tokens: 16000,
      system: REVIEW_SYSTEM,
      messages: [{ role: "user", content: reviewPrompt(kind, posting, doc) }],
    });
  } catch (e) {
    throw new Error(problemText(e, A));
  }
  if (res.stop_reason === "refusal") throw new Error("Claude declined to review this one. Try again, or choose another model under Owner.");
  const text = res.content.map((b) => (b.type === "text" ? b.text : "")).join("");
  try {
    return parseReview(text, lines.map((l) => l.id));
  } catch (e) {
    throw new Error(problemText(e));
  }
}

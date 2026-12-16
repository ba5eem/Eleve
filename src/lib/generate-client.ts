"use client";

import { generate, type GenerateOptions, type Generated } from "./engine/generate";
import type { CareerLibrary } from "./engine/career";

const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH || "";

/**
 * Generate in a Web Worker when the browser has one, else on the main thread.
 * A newer request supersedes an older one: the older promise resolves with
 * null, so a slow result never replaces a newer one on screen.
 */

let worker: Worker | null = null;
let failed = false;
let seq = 0;
const pending = new Map<number, (r: { result?: Generated; error?: string; ms?: number }) => void>();

function getWorker(): Worker | null {
  if (failed || typeof Worker === "undefined") return null;
  if (!worker) {
    try {
      // Built to public/ by scripts/copy-assets.mjs: framework-managed worker bundling isn't available in the static export.
      worker = new Worker(`${BASE_PATH}/generate-worker.js`);
      worker.onmessage = (e: MessageEvent<{ id: number; result?: Generated; error?: string; ms?: number }>) => {
        pending.get(e.data.id)?.(e.data);
        pending.delete(e.data.id);
      };
      worker.onerror = () => {
        failed = true;
        worker?.terminate();
        worker = null;
        // Anything still waiting is answered on the main thread.
        for (const [, resolve] of pending) resolve({ error: "worker-failed" });
        pending.clear();
      };
    } catch {
      failed = true;
      return null;
    }
  }
  return worker;
}

export interface GenerateOutcome {
  result: Generated;
  ms: number;
  where: "worker" | "main";
}

export async function generateInBackground(posting: string, library: CareerLibrary, options?: GenerateOptions): Promise<GenerateOutcome | null> {
  const id = ++seq;
  const w = getWorker();
  if (w) {
    const reply = await new Promise<{ result?: Generated; error?: string; ms?: number }>((resolve) => {
      pending.set(id, resolve);
      w.postMessage({ id, posting, library, options });
    });
    if (id !== seq) return null;
    if (reply.result) return { result: reply.result, ms: reply.ms ?? 0, where: "worker" };
    if (reply.error !== "worker-failed") throw new Error(reply.error ?? "Generation failed");
  }
  const started = performance.now();
  const result = generate(posting, library, options);
  return id === seq ? { result, ms: performance.now() - started, where: "main" } : null;
}

/** The last result, so moving from the paste screen to the packet doesn't generate twice. */
let last: { key: string; outcome: GenerateOutcome } | null = null;

const keyOf = (posting: string, library: CareerLibrary, options?: GenerateOptions) =>
  JSON.stringify([posting, library.updatedAt, library.roles.length, library.skills.length, options?.title ?? "", options?.company ?? "", options?.url ?? "", options?.ignored ?? []]);

/** Forget the cached result (after erasing everything). */
export function clearPacketCache(): void {
  last = null;
}

/** The cached result for these inputs, if the last run had them. */
export function cachedPacket(posting: string, library: CareerLibrary, options?: GenerateOptions): GenerateOutcome | null {
  return last && last.key === keyOf(posting, library, options) ? last.outcome : null;
}

/** Generate (or reuse the last result for the same inputs). Null when a newer request replaced this one. */
export async function generatePacket(posting: string, library: CareerLibrary, options?: GenerateOptions): Promise<GenerateOutcome | null> {
  const hit = cachedPacket(posting, library, options);
  if (hit) return hit;
  const outcome = await generateInBackground(posting, library, options);
  if (outcome) last = { key: keyOf(posting, library, options), outcome };
  return outcome;
}

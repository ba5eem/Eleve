/**
 * The shared engine as one JavaScript file for the native iPhone app, which
 * runs it in JavaScriptCore. Swift calls `EleveEngine.call(name, argsJson)`
 * and gets JSON back, so data crosses the bridge as plain JSON both ways.
 *
 * Built by `npm run ios:engine` (scripts/build-ios-engine.mjs).
 */
import * as application from "../../src/lib/engine/application.ts";
import * as career from "../../src/lib/engine/career.ts";
import * as flow from "../../src/lib/engine/flow.ts";
import * as imports from "../../src/lib/engine/import.ts";
import * as job from "../../src/lib/engine/job.ts";
import * as libraryOps from "../../src/lib/engine/library-ops.ts";
import * as matching from "../../src/lib/engine/match.ts";
import * as migrate from "../../src/lib/engine/migrate.ts";
import * as score from "../../src/lib/engine/score.ts";
import * as samples from "../../src/lib/engine/samples.ts";
import * as exportText from "../../src/lib/export/text.ts";
import * as exportHtml from "../../src/lib/export/html.ts";
import { setDeterministic } from "./determinism.ts";

// JavaScriptCore has no structuredClone. Engine data is plain JSON, so a JSON
// round trip is an exact copy.
const g = globalThis as { structuredClone?: <T>(v: T) => T };
if (typeof g.structuredClone !== "function") g.structuredClone = <T>(v: T): T => (v === undefined ? v : JSON.parse(JSON.stringify(v)));

type Fn = (...args: unknown[]) => unknown;
const api: Record<string, Fn> = {};
const modules = { application, career, flow, imports, job, libraryOps, matching, migrate, score, exportText, exportHtml };
for (const [moduleName, mod] of Object.entries(modules)) {
  for (const [name, value] of Object.entries(mod)) {
    if (typeof value !== "function") continue;
    if (api[name] && api[name] !== value) throw new Error(`Engine function "${name}" is exported by two modules (${moduleName})`);
    api[name] = value as Fn;
  }
}

api.sampleLibrary = samples.sampleLibrary as Fn;
api.samplePostings = () => ({ sample: samples.SAMPLE_POSTING, platform: samples.PLATFORM_POSTING, lowMatch: samples.LOW_MATCH_POSTING });
api.__setDeterministic = setDeterministic as Fn;
/** The state saved by the Expo app's zustand stores ({"state": {...}, "version": n}): one key of it, or null. */
api.__persistedState = ((raw: string | null, key: string) => {
  if (!raw) return null;
  try {
    return (JSON.parse(raw) as { state?: Record<string, unknown> })?.state?.[key] ?? null;
  } catch {
    return null;
  }
}) as Fn;
/** Shallow-merge plain fields into a value (for simple edits such as a job title). */
api.__merge = ((value: Record<string, unknown>, patch: Record<string, unknown>) => ({ ...value, ...patch })) as Fn;
/** Length of an array (0 for anything else), so Swift can walk engine arrays without modelling them. */
api.__length = ((value: unknown) => (Array.isArray(value) ? value.length : 0)) as Fn;
/** Read one field of a value, so Swift can pass parts of engine data along without modelling them. */
api.__pick = ((value: Record<string, unknown>, key: string) => value?.[key] ?? null) as Fn;

/** Call an engine function by name with a JSON array of arguments; returns JSON. */
export function call(name: string, argsJson: string): string {
  const fn = api[name];
  if (typeof fn !== "function") throw new Error(`Unknown engine function: ${name}`);
  const args = JSON.parse(argsJson) as unknown[];
  const result = fn(...args);
  return result === undefined ? "null" : JSON.stringify(result);
}

/** Names Swift can call, sorted. */
export function functions(): string {
  return JSON.stringify(Object.keys(api).sort());
}

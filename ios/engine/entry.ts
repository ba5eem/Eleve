/**
 * The shared engine as one JavaScript file for the native iPhone app, which
 * runs it in JavaScriptCore. Swift calls `EleveEngine.call(name, argsJson)`
 * and gets JSON back, so data crosses the bridge as plain JSON both ways.
 *
 * Built by `npm run ios:engine` (scripts/build-ios-engine.mjs).
 */
import * as application from "../../src/lib/engine/application.ts";
import * as career from "../../src/lib/engine/career.ts";
import * as generator from "../../src/lib/engine/generate.ts";
import * as imports from "../../src/lib/engine/import.ts";
import * as job from "../../src/lib/engine/job.ts";
import * as libraryOps from "../../src/lib/engine/library-ops.ts";
import * as matching from "../../src/lib/engine/match.ts";
import * as migrate from "../../src/lib/engine/migrate.ts";
import * as score from "../../src/lib/engine/score.ts";
import * as snapshots from "../../src/lib/engine/snapshots.ts";
import * as samples from "../../src/lib/engine/samples.ts";
import * as exportText from "../../src/lib/export/text.ts";
import * as exportHtml from "../../src/lib/export/html.ts";
import * as letter from "./letter.ts";
import * as adapt from "../../src/app-state/adapt.ts";
import * as editor from "../../src/app-state/editor.ts";
import * as opportunity from "../../src/app-state/opportunity.ts";
import * as libraryScreen from "../../src/app-state/library.ts";
import * as documents from "../../src/app-state/documents.ts";
import * as docMenus from "../../src/ui/doc-menu.ts";
import * as review from "../../src/app-state/review.ts";
import * as doc from "../../src/ui/doc.ts";
import * as lineScan from "../../src/lib/engine/scan.ts";
import { analyzeText } from "../../src/lib/ats-text.ts";
import { setDeterministic } from "./determinism.ts";
import "./polyfills.ts";

type Fn = (...args: unknown[]) => unknown;
const api: Record<string, Fn> = {};
const modules = { application, career, generator, imports, job, libraryOps, matching, migrate, score, exportText, exportHtml, letter, adapt, editor, lineScan, opportunity, libraryScreen, documents, docMenus, review };
for (const [moduleName, mod] of Object.entries(modules)) {
  for (const [name, value] of Object.entries(mod)) {
    if (typeof value !== "function") continue;
    if (api[name] && api[name] !== value) throw new Error(`Engine function "${name}" is exported by two modules (${moduleName})`);
    api[name] = value as Fn;
  }
}

// The web editor's document model (src/ui/doc.ts), named doc… so its moves don't clash with the draft's.
for (const [name, value] of Object.entries(doc)) {
  if (typeof value === "function") api[`doc${name[0].toUpperCase()}${name.slice(1)}`] = value as Fn;
}
api.analyzeText = analyzeText as Fn;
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
/** Set one nested field without changing the rest: `__setIn(app, ["job", "title"], "Engineer")`. */
api.__setIn = ((value: unknown, path: (string | number)[], next: unknown): unknown => {
  if (!path.length) return next;
  const [head, ...rest] = path;
  const base = (value && typeof value === "object" ? value : {}) as Record<string | number, unknown>;
  const copy = Array.isArray(base) ? [...base] : { ...base };
  (copy as Record<string | number, unknown>)[head] = (api.__setIn as (v: unknown, p: (string | number)[], n: unknown) => unknown)(base[head], rest, next);
  return copy;
}) as Fn;

type App = application.Application;
type Lib = career.CareerLibrary;

/**
 * Add a snapshot of the library and applications to the stored list (the
 * snapshots file's text, which may be missing or damaged). Returns the new
 * list, or null when there is nothing worth keeping.
 */
api.__snapshot = ((stored: string | null, lib: Lib, apps: App[], reason: snapshots.SnapshotReason) => {
  if (!snapshots.hasContent(career.normalizeLibrary(lib)) && !apps.length) return null;
  let list: snapshots.Snapshot[] = [];
  try {
    list = snapshots.readSnapshots(stored ? JSON.parse(stored) : []);
  } catch {
    list = [];
  }
  return snapshots.addSnapshot(list, career.normalizeLibrary(lib), apps, reason);
}) as Fn;

/** Stored snapshots, newest first, damaged ones dropped. */
api.__snapshots = ((stored: string | null) => {
  try {
    return snapshots.readSnapshots(stored ? JSON.parse(stored) : []);
  } catch {
    return [];
  }
}) as Fn;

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

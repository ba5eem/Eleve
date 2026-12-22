// Shared set-up for the browser tests: a static server for ./out (or a
// deployed site with E2E_BASE=https://…), Chromium, and helpers for the app's
// screens and its IndexedDB records.
import { before, after } from "node:test";
import { createRequire } from "node:module";
import { spawn } from "node:child_process";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

// Chromium refuses 5060 and 5061 (SIP), so stay below them.
const PORT = 4300 + Math.floor(Math.random() * 700);
export const BASE = process.env.E2E_BASE?.replace(/\/$/, "") ?? `http://localhost:${PORT}`;
export const CAREER = "eleve:career:v2";
export const APPS = "eleve:applications:v2";

let server;
export let browser;

before(async () => {
  if (!process.env.E2E_BASE) {
    server = spawn(process.execPath, ["scripts/serve-out.mjs"], { env: { ...process.env, PORT: String(PORT) }, stdio: "pipe" });
    await new Promise((resolve) => server.stdout.once("data", resolve));
  }
  browser = await chromium.launch();
});

after(async () => {
  await browser?.close();
  server?.kill();
});

/** A page in a fresh context (or the one given) that records page errors in `page.errors`. */
export async function newPage({ width = 1280, height = 900, context } = {}) {
  const ctx = context ?? (await browser.newContext({ viewport: { width, height }, acceptDownloads: true }));
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => m.type() === "error" && !/Failed to load resource/.test(m.text()) && errors.push(m.text()));
  page.errors = errors;
  return page;
}

/** Open the app at a screen ("" for Opportunities, or "library", "settings"…) and wait for it to load. */
export async function openApp(page, screen = "") {
  await page.goto(`${BASE}/app/${screen ? `#${screen}` : ""}`);
  await page.locator("main[aria-busy=false]").waitFor();
}

/** The name under Your details in the Library, or "" when there is none. */
export async function nameShown(page) {
  const strong = page.locator(".lib-profile strong");
  return (await strong.count()) ? ((await strong.textContent()) ?? "") : "";
}

/** Fill in Your details in the Library (the screen must be open). */
export async function setDetails(page, values) {
  await page.getByRole("button", { name: /your details$/ }).click();
  const dialog = page.getByRole("dialog");
  for (const [label, value] of Object.entries(values)) await dialog.getByLabel(new RegExp(`^${label}`)).first().fill(value);
  await dialog.getByRole("button", { name: "Save" }).click();
  await dialog.waitFor({ state: "detached" });
}

/** Restore a backup file from the Library's Your data section (the screen must be open). */
export async function restoreBackup(page, backup) {
  await page.locator("input[type=file][accept*=json]").last().setInputFiles({ name: "backup.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(backup)) });
}

/** Every record in Elevé's IndexedDB store, as { key: value }. */
export function idbAll(page) {
  return page.evaluate(
    () =>
      new Promise((resolve, reject) => {
        const req = indexedDB.open("eleve", 1);
        req.onupgradeneeded = () => req.result.createObjectStore("kv");
        req.onerror = () => reject(req.error);
        req.onsuccess = () => {
          const db = req.result;
          const t = db.transaction("kv", "readonly");
          const s = t.objectStore("kv");
          const keys = s.getAllKeys();
          const values = s.getAll();
          t.oncomplete = () => {
            const out = {};
            keys.result.forEach((k, i) => (out[k] = values.result[i]));
            db.close();
            resolve(out);
          };
        };
      }),
  );
}

/** Write a raw record straight into IndexedDB, as another tab would, without telling anyone. */
export function idbPut(page, key, value) {
  return page.evaluate(
    ([key, value]) =>
      new Promise((resolve, reject) => {
        const req = indexedDB.open("eleve", 1);
        req.onupgradeneeded = () => req.result.createObjectStore("kv");
        req.onerror = () => reject(req.error);
        req.onsuccess = () => {
          const db = req.result;
          const t = db.transaction("kv", "readwrite");
          t.objectStore("kv").put(value, key);
          t.oncomplete = () => {
            db.close();
            resolve();
          };
        };
      }),
    [key, value],
  );
}

export const careerOf = async (page) => JSON.parse((await idbAll(page))[CAREER] ?? "null");
/** Long enough for a debounced save (300ms) to land. */
export const settle = (page) => page.waitForTimeout(400);

// Offline: the installed app works without a network after one visit.
// Run with `npm run e2e` after `npm run build` (which writes out/sw.js).
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const { version: pdfVersion } = require("pdfjs-dist/package.json");
const { version: fontVersion } = require("dejavu-fonts-ttf/package.json");

const PORT = 5300 + Math.floor(Math.random() * 500);
// E2E_BASE=https://… runs these against a deployed site instead of ./out.
const BASE = process.env.E2E_BASE?.replace(/\/$/, "") ?? `http://localhost:${PORT}`;
let server, browser;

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

test("the build's service worker lists every page and the PDF reader", () => {
  const sw = readFileSync("out/sw.js", "utf8");
  const list = JSON.parse(sw.match(/^const PRECACHE = (.*);$/m)[1]);
  for (const url of ["./", "app/", "app/library-format/", "library/", "packet/", "next/", "view/", "scan/", `pdf.worker.${pdfVersion}.min.mjs`, `fonts/${fontVersion}/dejavu-coverage.json`, "docx-reader.js", "manifest.webmanifest"]) assert.ok(list.includes(url), url);
  assert.ok(list.some((u) => u.startsWith("_next/static/")));
  assert.match(sw, /^const BUILD = "[0-9a-f]{12}";$/m);
});

test("after one visit to the home page, pages never visited open offline (ELV-09)", async () => {
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto(`${BASE}/`);
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller) await new Promise((r) => navigator.serviceWorker.addEventListener("controllerchange", r, { once: true }));
  });
  await context.setOffline(true);

  await page.goto(`${BASE}/app/#library`);
  await page.locator("main[aria-busy=false]").waitFor();
  await page.getByRole("button", { name: /your details$/ }).click();
  await page.getByRole("dialog").getByLabel("Name", { exact: true }).fill("Offline Ada");
  await page.getByRole("dialog").getByRole("button", { name: "Save" }).click();
  await page.locator(".lib-profile strong", { hasText: "Offline Ada" }).waitFor();
  await page.waitForTimeout(400);

  // An old address forwards to the app, offline too.
  await page.goto(`${BASE}/library/`);
  await page.waitForURL(/\/app\/#library$/);
  await page.locator(".lib-profile strong", { hasText: "Offline Ada" }).waitFor();
  await page.goto(`${BASE}/scan/`);
  await page.locator("input[type=file]").waitFor({ state: "attached" });
  await context.close();
});

test("an old build's cache is replaced by the new one, and only Elevé's caches are touched", async () => {
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto(`${BASE}/privacy/`);
  await page.evaluate(async () => {
    await (await caches.open("eleve-oldbuild")).put("/stale", new Response("old"));
    await (await caches.open("someone-else")).put("/x", new Response("x"));
  });
  await page.goto(`${BASE}/`);
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.waitForFunction(async () => !(await caches.keys()).includes("eleve-oldbuild"));
  const keys = await page.evaluate(() => caches.keys());
  assert.ok(keys.includes("someone-else"));
  assert.equal(keys.filter((k) => k.startsWith("eleve-")).length, 1);
  await context.close();
});

test("a tab still open on the last build can load that build's files after a deploy (#189)", async () => {
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto(`${BASE}/robots.txt`);
  await page.evaluate(async () => {
    const old = await caches.open("eleve-oldbuild");
    await old.put("/_next/static/chunks/old-export.js", new Response("export const build = 'old'", { headers: { "content-type": "text/javascript" } }));
    await old.put("/generate-worker.js", new Response("old worker"));
  });
  await page.goto(`${BASE}/`);
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller) await new Promise((r) => navigator.serviceWorker.addEventListener("controllerchange", r, { once: true }));
  });
  await page.waitForFunction(async () => !(await caches.keys()).includes("eleve-oldbuild"));
  assert.match(await page.evaluate(() => fetch("/_next/static/chunks/old-export.js").then((r) => r.text())), /old/);
  assert.notEqual(await page.evaluate(() => fetch("/generate-worker.js").then((r) => r.text())), "old worker", "files that keep their name never come from an older build");
  await context.close();
});

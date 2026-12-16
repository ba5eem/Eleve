// Browser storage safety: several tabs, unreadable or newer saved data, and
// erasing everything. Run with `npm run e2e` after `npm run build`.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { spawn } from "node:child_process";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const PORT = 4800 + Math.floor(Math.random() * 500);
// E2E_BASE=https://… runs these against a deployed site instead of ./out.
const BASE = process.env.E2E_BASE?.replace(/\/$/, "") ?? `http://localhost:${PORT}`;
const CAREER = "eleve:career:v2";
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

async function newContext() {
  return browser.newContext({ viewport: { width: 1280, height: 900 } });
}

async function openLibrary(context) {
  const page = await context.newPage();
  page.errors = [];
  page.on("pageerror", (e) => page.errors.push(String(e)));
  await page.goto(`${BASE}/library/`);
  await page.getByLabel("Full name").waitFor();
  return page;
}

/** Every record in Elevé's IndexedDB store, as { key: value }. */
function idbAll(page) {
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
function idbPut(page, key, value) {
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

const careerOf = async (page) => JSON.parse((await idbAll(page))[CAREER] ?? "null");
const settle = (page) => page.waitForTimeout(400);

test("edits in two tabs both survive (ELV-01)", async () => {
  const context = await newContext();
  const a = await openLibrary(context);
  const b = await openLibrary(context);
  await a.getByLabel("Full name").fill("Ada Lovelace");
  await settle(a);
  // Tab B was open the whole time; it picks up A's save before editing.
  await b.getByLabel("Full name").waitFor();
  assert.equal(await b.getByLabel("Full name").inputValue(), "Ada Lovelace", "the other tab reloads saved changes");
  await b.getByLabel("Email").fill("ada@example.com");
  await settle(b);
  await a.reload();
  await a.getByLabel("Full name").waitFor();
  assert.equal(await a.getByLabel("Full name").inputValue(), "Ada Lovelace");
  assert.equal(await a.getByLabel("Email").inputValue(), "ada@example.com");
  assert.deepEqual([...a.errors, ...b.errors], []);
  await context.close();
});

test("a tab that fell behind doesn't overwrite newer data; it asks to reload (ELV-01)", async () => {
  const context = await newContext();
  const page = await openLibrary(context);
  await page.getByLabel("Full name").fill("Mine");
  await settle(page);
  // Another tab saves a newer revision without this tab hearing about it.
  const saved = await careerOf(page);
  saved.state.library.profile.name = "From the other tab";
  saved.rev += 5;
  await idbPut(page, CAREER, JSON.stringify(saved));

  await page.getByLabel("Email").fill("late@example.com");
  await page.getByText(/changed in another tab/).waitFor();
  const after = await careerOf(page);
  assert.equal(after.state.library.profile.name, "From the other tab");
  assert.equal(after.state.library.profile.email, "");

  await page.getByRole("button", { name: "Reload" }).click();
  await page.getByLabel("Full name").waitFor();
  assert.equal(await page.getByLabel("Full name").inputValue(), "From the other tab");
  await context.close();
});

test("unreadable saved data is kept, never silently replaced (ELV-02)", async () => {
  const context = await newContext();
  const page = await context.newPage();
  await page.goto(`${BASE}/privacy/`);
  await page.evaluate((key) => localStorage.setItem(key, "{not json"), CAREER);
  await page.goto(`${BASE}/library/`);
  await page.getByText(/couldn't be read/).waitFor();
  assert.equal((await idbAll(page))[`${CAREER}:unreadable`], "{not json", "the bytes are kept");

  // Editing afterwards is allowed and the copy stays.
  await page.getByLabel("Full name").fill("Fresh start");
  await settle(page);
  await page.reload();
  await page.getByLabel("Full name").waitFor();
  assert.equal(await page.getByLabel("Full name").inputValue(), "Fresh start");
  assert.equal((await idbAll(page))[`${CAREER}:unreadable`], "{not json");
  await context.close();
});

test("data from a newer version is left alone and saving pauses (ELV-02)", async () => {
  const context = await newContext();
  const page = await context.newPage();
  await page.goto(`${BASE}/privacy/`);
  const newer = JSON.stringify({ state: { library: { profile: { name: "Future me" } }, futureField: 1 }, version: 4, rev: 7 });
  await idbPut(page, CAREER, newer);
  await page.goto(`${BASE}/library/`);
  await page.getByText(/newer version of Elevé/).waitFor();
  await page.getByLabel("Full name").fill("Overwrite attempt");
  await settle(page);
  assert.equal((await idbAll(page))[CAREER], newer);
  await context.close();
});

test("erase removes migrated version 1 data from every store, and stale tabs can't bring it back (ELV-03)", async () => {
  const context = await newContext();
  const page = await context.newPage();
  await page.goto(`${BASE}/privacy/`);
  await page.evaluate(() => {
    const now = Date.now();
    const resume = {
      id: "m1", label: "Master", createdAt: now, updatedAt: now,
      job: { title: "", company: "", url: "", posting: "", ignored: [] },
      basics: { name: "Zebulon Quixote", headline: "", email: "zq@example.com", phone: "", location: "", links: [], summary: "" },
      experience: [{ id: "e1", company: "Northwind", role: "Engineer", location: "", start: "2020", end: "Present", bullets: ["Built things"] }],
      skills: [], education: [], sections: [],
    };
    localStorage.setItem("eleve:v1", JSON.stringify({ state: { resumes: [resume] }, version: 1 }));
  });
  await page.goto(`${BASE}/library/`);
  await page.getByLabel("Full name").waitFor();
  assert.equal(await page.getByLabel("Full name").inputValue(), "Zebulon Quixote", "migrated");
  const stale = await openLibrary(context);

  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Erase everything…" }).click();
  await page.getByText("Everything was erased. You're starting fresh.").waitFor();

  // The other tab edits after the erase; it must not write the old name back.
  await stale.getByLabel("Phone").fill("555-0100");
  await settle(stale);
  await page.reload();
  await page.getByLabel("Full name").waitFor();
  assert.equal(await page.getByLabel("Full name").inputValue(), "");

  const everything = JSON.stringify({ idb: await idbAll(page), local: await page.evaluate(() => ({ ...localStorage })) });
  assert.doesNotMatch(everything, /Zebulon|zq@example/, "no copy of the old resume anywhere");
  await context.close();
});

test("a stale tab cannot write after an erase it never hears about (RE-01)", async () => {
  const context = await newContext();
  try {
    await context.addInitScript(() => Object.defineProperty(window, "BroadcastChannel", { value: undefined }));
    const a = await context.newPage();
    await a.goto(`${BASE}/privacy/`);
    await idbPut(a, CAREER, JSON.stringify({ state: { library: { profile: { name: "Old name" } }, migrated: true }, version: 2, rev: 1 }));
    await a.goto(`${BASE}/library/`);
    await a.getByLabel("Full name").waitFor();
    const b = await openLibrary(context);
    assert.equal(await b.getByLabel("Full name").inputValue(), "Old name");

    a.once("dialog", (dialog) => dialog.accept());
    await a.getByRole("button", { name: "Erase everything…" }).click();
    await a.getByText("Everything was erased. You're starting fresh.").waitFor();
    assert.equal((await careerOf(a)).rev, 1, "exercise the reused revision");
    await b.getByLabel("Email").fill("stale@example.invalid");
    await b.getByText(/changed in another tab/).waitFor();
    assert.equal((await careerOf(a)).state.library.profile.name, "");
    assert.doesNotMatch(JSON.stringify(await idbAll(a)), /Old name|stale@example/);
  } finally {
    await context.close();
  }
});

test("a stale tab cannot write a snapshot after an erase it never hears about (M1-02)", async () => {
  const context = await newContext();
  try {
    await context.addInitScript(() => Object.defineProperty(window, "BroadcastChannel", { value: undefined }));
    const a = await context.newPage();
    await a.goto(`${BASE}/privacy/`);
    await idbPut(a, CAREER, JSON.stringify({ state: { library: { profile: { name: "Erased person" }, skills: ["Go"] }, migrated: true }, version: 2, rev: 1 }));
    await a.goto(`${BASE}/library/`);
    await a.getByLabel("Full name").waitFor();
    const b = await openLibrary(context);
    assert.equal(await b.getByLabel("Full name").inputValue(), "Erased person");

    a.once("dialog", (d) => d.accept());
    await a.getByRole("button", { name: "Erase everything…" }).click();
    await a.getByText("Everything was erased. You're starting fresh.").waitFor();

    b.once("dialog", (d) => d.accept());
    const backup = JSON.stringify({ app: "eleve", version: 3, library: { version: 2, profile: { name: "" }, roles: [], skills: ["Rust"] }, applications: [] });
    await b.getByLabel("Backup file").setInputFiles({ name: "backup.json", mimeType: "application/json", buffer: Buffer.from(backup) });
    await settle(b);
    const all = await idbAll(a);
    assert.equal(all["eleve:snapshots:v1"], undefined, "no snapshot written by the stale tab");
    assert.doesNotMatch(JSON.stringify(all), /Erased person/);
  } finally {
    await context.close();
  }
});

test("erasing everything also forgets the posting being worked on (M3-03)", async () => {
  const context = await newContext();
  try {
    const page = await context.newPage();
    await page.goto(`${BASE}/app/`);
    await page.getByLabel("Job description").fill("Senior Platform Engineer at Zebracorp. Kubernetes, Go, Terraform.");
    await page.waitForFunction(() => (sessionStorage.getItem("eleve-session") ?? "").includes("Zebracorp"));
    await page.goto(`${BASE}/library/`);
    await page.getByLabel("Full name").waitFor();
    page.once("dialog", (d) => d.accept());
    await page.getByRole("button", { name: "Erase everything…" }).click();
    await page.getByText("Everything was erased. You're starting fresh.").waitFor();
    assert.doesNotMatch(await page.evaluate(() => sessionStorage.getItem("eleve-session") ?? ""), /Zebracorp/);
    await page.goto(`${BASE}/app/`);
    await page.getByLabel("Job description").waitFor();
    assert.equal(await page.getByLabel("Job description").inputValue(), "");
  } finally {
    await context.close();
  }
});

test("older pending writes survive the upgrade (RE-02)", async () => {
  const context = await newContext();
  try {
    const page = await context.newPage();
    await page.goto(`${BASE}/privacy/`);
    const record = (name) => JSON.stringify({ state: { library: { profile: { name } }, migrated: true }, version: 2 });
    await idbPut(page, CAREER, record("Committed name"));
    await page.evaluate(([key, value]) => localStorage.setItem(key, value), [`${CAREER}:pending`, record("Latest pending name")]);
    await page.goto(`${BASE}/library/`);
    await page.getByLabel("Full name").waitFor();
    assert.equal(await page.getByLabel("Full name").inputValue(), "Latest pending name");
    assert.equal((await careerOf(page)).state.library.profile.name, "Latest pending name");
    assert.equal(await page.evaluate((k) => localStorage.getItem(k), `${CAREER}:pending`), null);
  } finally {
    await context.close();
  }
});

test("a denied IndexedDB open does not prevent writes to available localStorage (RE-03)", async () => {
  const context = await newContext();
  try {
    await context.addInitScript(() => {
      if (!sessionStorage.getItem("allow-idb")) {
        IDBFactory.prototype.open = () => { throw new DOMException("Storage blocked by fixture", "SecurityError"); };
      }
    });
    const page = await openLibrary(context);
    await page.getByLabel("Full name").fill("Fallback edit");
    await page.waitForFunction((key) => JSON.parse(localStorage.getItem(key))?.state.library.profile.name === "Fallback edit", CAREER);
    await page.reload();
    await page.getByLabel("Full name").waitFor();
    assert.equal(await page.getByLabel("Full name").inputValue(), "Fallback edit");
    await page.evaluate(() => sessionStorage.setItem("allow-idb", "1"));
    await page.reload();
    await page.getByLabel("Full name").waitFor();
    assert.equal((await careerOf(page)).state.library.profile.name, "Fallback edit");
  } finally {
    await context.close();
  }
});

test("version 2 applications load with their new statuses, and restoring keeps a snapshot first (M1)", async () => {
  const context = await newContext();
  try {
    const page = await context.newPage();
    await page.goto(`${BASE}/privacy/`);
    const now = Date.now();
    const app = {
      id: "old-app", createdAt: now, updatedAt: now, status: "closed", statusLog: [{ status: "ready", at: now - 1000 }, { status: "closed", at: now }],
      step: "review", furthest: "review", job: { title: "Platform Engineer", company: "Northwind", url: "", posting: "x" },
      ignored: [], confirmed: {}, rejected: [], skipped: [], draft: null, section: "summary", reviewed: [], baseline: null, history: [], versions: [],
    };
    await idbPut(page, "eleve:applications:v2", JSON.stringify({ state: { apps: [app] }, version: 2, rev: 1 }));
    await idbPut(page, CAREER, JSON.stringify({ state: { library: { profile: { name: "Before restore" }, skills: ["Go"] }, migrated: true }, version: 2, rev: 1 }));
    await page.goto(`${BASE}/applications/`);
    await page.getByText("Platform Engineer").waitFor();
    assert.equal(await page.getByLabel(/^Status of Platform Engineer/).inputValue(), "rejected");

    await page.goto(`${BASE}/library/`);
    await page.getByLabel("Full name").waitFor();
    page.once("dialog", (d) => d.accept());
    const backup = JSON.stringify({ app: "eleve", version: 3, library: { version: 2, profile: { name: "" }, roles: [], skills: ["Rust"] }, applications: [] });
    await page.getByLabel("Backup file").setInputFiles({ name: "backup.json", mimeType: "application/json", buffer: Buffer.from(backup) });
    await page.getByText(/Restored your career library/).waitFor();
    const snapshots = JSON.parse((await idbAll(page))["eleve:snapshots:v1"] ?? "[]");
    assert.equal(snapshots.length, 1);
    assert.equal(snapshots[0].reason, "restore");
    assert.equal(snapshots[0].library.profile.name, "Before restore");
    assert.deepEqual(snapshots[0].library.skills, ["Go"]);
    assert.equal(snapshots[0].applications[0].status, "rejected");

    page.once("dialog", (d) => d.accept());
    await page.getByRole("button", { name: "Erase everything…" }).click();
    await page.getByText("Everything was erased. You're starting fresh.").waitFor();
    assert.equal((await idbAll(page))["eleve:snapshots:v1"], undefined, "erasing everything removes snapshots too");
  } finally {
    await context.close();
  }
});

test("a save still in flight when the page unloads is kept (M7)", async () => {
  const context = await newContext();
  try {
    const page = await openLibrary(context);
    for (let i = 1; i <= 6; i++) {
      // Two changes in a row, then leave at once: the second is queued behind the first's write.
      await page.getByLabel("Full name").evaluate((el, n) => {
        const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
        for (const v of [`First ${n}`, `Second ${n}`]) {
          set.call(el, v);
          el.dispatchEvent(new Event("input", { bubbles: true }));
        }
        location.reload();
      }, i).catch(() => {});
      await page.waitForLoadState("load");
      await page.getByLabel("Full name").waitFor();
      assert.equal(await page.getByLabel("Full name").inputValue(), `Second ${i}`, `round ${i}`);
    }
  } finally {
    await context.close();
  }
});

test("an unload-safe copy waiting on its own write never lands on another tab's save (M7-01)", async () => {
  const context = await newContext();
  try {
    const page = await context.newPage();
    await page.goto(`${BASE}/privacy/`);
    const record = (name) => ({ state: { library: { profile: { name } }, migrated: true }, version: 2 });
    // Another tab's save reached revision 2; this tab's copy was waiting on its own (lost) write to revision 2.
    await idbPut(page, CAREER, JSON.stringify({ ...record("Other tab"), rev: 2, writeId: "other-tab" }));
    await page.evaluate(([key, value]) => localStorage.setItem(key, value), [`${CAREER}:pending`, JSON.stringify({ base: 1, after: 2, afterWriteId: "this-tab", generation: null, value: JSON.stringify(record("Stale")) })]);
    await page.goto(`${BASE}/library/`);
    await page.getByLabel("Full name").waitFor();
    assert.equal(await page.getByLabel("Full name").inputValue(), "Other tab");

    // When revision 2 is the write it was waiting on, the copy is applied.
    await idbPut(page, CAREER, JSON.stringify({ ...record("First"), rev: 2, writeId: "this-tab" }));
    await page.evaluate(([key, value]) => localStorage.setItem(key, value), [`${CAREER}:pending`, JSON.stringify({ base: 1, after: 2, afterWriteId: "this-tab", generation: null, value: JSON.stringify(record("Second")) })]);
    await page.reload();
    await page.getByLabel("Full name").waitFor();
    assert.equal(await page.getByLabel("Full name").inputValue(), "Second");
  } finally {
    await context.close();
  }
});

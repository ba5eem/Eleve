// Browser storage safety: several tabs, unreadable or newer saved data, and
// erasing everything. Run with `npm run e2e` after `npm run build`.
import { test } from "node:test";
import assert from "node:assert/strict";
import { BASE, CAREER, browser, careerOf, idbAll, idbPut, nameShown, newPage, openApp, setDetails, settle } from "./harness.mjs";

const newContext = () => browser.newContext({ viewport: { width: 1280, height: 900 } });

async function openLibrary(context) {
  const page = await newPage({ context });
  await openApp(page, "library");
  await page.getByRole("heading", { name: "Your library" }).waitFor();
  return page;
}

/** A saved library record with just a name, as an older tab or version wrote it. */
const record = (name, extra = {}) => JSON.stringify({ state: { library: { profile: { name } }, migrated: true }, version: 3, ...extra });

async function eraseFromSettings(page) {
  await openApp(page, "settings");
  await page.getByRole("button", { name: "Erase everything" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Erase everything" }).click();
  await page.getByText("Everything on this device is erased.").waitFor();
}

test("edits in two tabs both survive (ELV-01)", async () => {
  const context = await newContext();
  const a = await openLibrary(context);
  const b = await openLibrary(context);
  await setDetails(a, { Name: "Ada Lovelace" });
  await settle(a);
  // Tab B was open the whole time; it picks up A's save before editing.
  await b.locator(".lib-profile strong", { hasText: "Ada Lovelace" }).waitFor();
  await setDetails(b, { Email: "ada@example.com" });
  await settle(b);
  await a.reload();
  await openApp(a, "library");
  assert.equal(await nameShown(a), "Ada Lovelace");
  await a.getByText("ada@example.com").waitFor();
  assert.deepEqual([...a.errors, ...b.errors], []);
  await context.close();
});

test("a tab that fell behind doesn't overwrite newer data; it asks to reload (ELV-01)", async () => {
  const context = await newContext();
  const page = await openLibrary(context);
  await setDetails(page, { Name: "Mine" });
  await settle(page);
  // Another tab saves a newer revision without this tab hearing about it.
  const saved = await careerOf(page);
  saved.state.library.profile.name = "From the other tab";
  saved.rev += 5;
  await idbPut(page, CAREER, JSON.stringify(saved));

  await setDetails(page, { Email: "late@example.com" });
  await page.getByText(/changed in another tab/).waitFor();
  const after = await careerOf(page);
  assert.equal(after.state.library.profile.name, "From the other tab");
  assert.equal(after.state.library.profile.email, "");

  await page.getByRole("button", { name: "Reload" }).click();
  await page.locator("main[aria-busy=false]").waitFor();
  assert.equal(await nameShown(page), "From the other tab");
  await context.close();
});

test("unreadable saved data is kept, never silently replaced (ELV-02)", async () => {
  const context = await newContext();
  const page = await newPage({ context });
  await page.goto(`${BASE}/privacy/`);
  await page.evaluate((key) => localStorage.setItem(key, "{not json"), CAREER);
  await openApp(page, "library");
  await page.getByText(/couldn't be read/).waitFor();
  assert.equal((await idbAll(page))[`${CAREER}:unreadable`], "{not json", "the bytes are kept");

  // Editing afterwards is allowed and the copy stays.
  await setDetails(page, { Name: "Fresh start" });
  await settle(page);
  await page.reload();
  await openApp(page, "library");
  assert.equal(await nameShown(page), "Fresh start");
  assert.equal((await idbAll(page))[`${CAREER}:unreadable`], "{not json");
  await context.close();
});

test("data from a newer version is left alone and saving pauses (ELV-02)", async () => {
  const context = await newContext();
  const page = await newPage({ context });
  await page.goto(`${BASE}/privacy/`);
  const newer = JSON.stringify({ state: { library: { profile: { name: "Future me" } }, futureField: 1 }, version: 4, rev: 7 });
  await idbPut(page, CAREER, newer);
  await openApp(page, "library");
  await page.getByText(/newer version of Elevé/).waitFor();
  await setDetails(page, { Name: "Overwrite attempt" });
  await settle(page);
  assert.equal((await idbAll(page))[CAREER], newer);
  await context.close();
});

test("erase removes migrated version 1 data from every store, and stale tabs can't bring it back (ELV-03)", async () => {
  const context = await newContext();
  const page = await newPage({ context });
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
  await openApp(page, "library");
  await page.locator(".lib-profile strong", { hasText: "Zebulon Quixote" }).waitFor();
  await settle(page);
  const stale = await openLibrary(context);

  await eraseFromSettings(page);
  // The other tab edits after the erase; it must not write the old name back.
  await setDetails(stale, { Phone: "555-0100" }).catch(() => {});
  await settle(stale);
  await page.reload();
  await openApp(page, "library");
  assert.equal(await nameShown(page), "");

  const everything = JSON.stringify({ idb: await idbAll(page), local: await page.evaluate(() => ({ ...localStorage })) });
  assert.doesNotMatch(everything, /Zebulon|zq@example/, "no copy of the old resume anywhere");
  await context.close();
});

test("a stale tab cannot write after an erase it never hears about (RE-01)", async () => {
  const context = await newContext();
  try {
    await context.addInitScript(() => Object.defineProperty(window, "BroadcastChannel", { value: undefined }));
    const a = await newPage({ context });
    await a.goto(`${BASE}/privacy/`);
    await idbPut(a, CAREER, record("Old name", { rev: 1 }));
    await openApp(a, "library");
    const b = await openLibrary(context);
    assert.equal(await nameShown(b), "Old name");

    await eraseFromSettings(a);
    await settle(a);
    await setDetails(b, { Email: "stale@example.invalid" });
    await b.getByText(/changed in another tab/).waitFor();
    assert.equal((await careerOf(a)).state.library.profile.name, "");
    assert.doesNotMatch(JSON.stringify(await idbAll(a)), /Old name|stale@example/);
  } finally {
    await context.close();
  }
});

test("older pending writes survive the upgrade (RE-02)", async () => {
  const context = await newContext();
  try {
    const page = await newPage({ context });
    await page.goto(`${BASE}/privacy/`);
    await idbPut(page, CAREER, record("Committed name"));
    await page.evaluate(([key, value]) => localStorage.setItem(key, value), [`${CAREER}:pending`, record("Latest pending name")]);
    await openApp(page, "library");
    assert.equal(await nameShown(page), "Latest pending name");
    await settle(page);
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
        IDBFactory.prototype.open = () => {
          throw new DOMException("Storage blocked by fixture", "SecurityError");
        };
      }
    });
    const page = await openLibrary(context);
    await setDetails(page, { Name: "Fallback edit" });
    await page.waitForFunction((key) => JSON.parse(localStorage.getItem(key))?.state.library.profile.name === "Fallback edit", CAREER);
    await page.reload();
    await openApp(page, "library");
    assert.equal(await nameShown(page), "Fallback edit");
    await page.evaluate(() => sessionStorage.setItem("allow-idb", "1"));
    await page.reload();
    await openApp(page, "library");
    await settle(page);
    assert.equal((await careerOf(page)).state.library.profile.name, "Fallback edit");
  } finally {
    await context.close();
  }
});

test("a save still in flight when the page unloads is kept (M7)", async () => {
  const context = await newContext();
  try {
    const page = await openLibrary(context);
    for (let i = 1; i <= 4; i++) {
      // Save, then leave at once, before the debounced write would normally run.
      await setDetails(page, { Name: `Name ${i}` });
      await page.evaluate(() => location.reload());
      await page.waitForLoadState("load");
      await openApp(page, "library");
      assert.equal(await nameShown(page), `Name ${i}`, `round ${i}`);
    }
  } finally {
    await context.close();
  }
});

test("an unload-safe copy waiting on its own write never lands on another tab's save (M7-01)", async () => {
  const context = await newContext();
  try {
    const page = await newPage({ context });
    await page.goto(`${BASE}/privacy/`);
    const rec = (name) => ({ state: { library: { profile: { name } }, migrated: true }, version: 3 });
    // Another tab's save reached revision 2; this tab's copy was waiting on its own (lost) write to revision 2.
    await idbPut(page, CAREER, JSON.stringify({ ...rec("Other tab"), rev: 2, writeId: "other-tab" }));
    await page.evaluate(([key, value]) => localStorage.setItem(key, value), [`${CAREER}:pending`, JSON.stringify({ base: 1, after: 2, afterWriteId: "this-tab", generation: null, value: JSON.stringify(rec("Stale")) })]);
    await openApp(page, "library");
    assert.equal(await nameShown(page), "Other tab");

    // When revision 2 is the write it was waiting on, the copy is applied.
    await idbPut(page, CAREER, JSON.stringify({ ...rec("First"), rev: 2, writeId: "this-tab" }));
    await page.evaluate(([key, value]) => localStorage.setItem(key, value), [`${CAREER}:pending`, JSON.stringify({ base: 1, after: 2, afterWriteId: "this-tab", generation: null, value: JSON.stringify(rec("Second")) })]);
    await page.reload();
    await openApp(page, "library");
    assert.equal(await nameShown(page), "Second");
  } finally {
    await context.close();
  }
});

/**
 * What the app promises when things go wrong or arrive from outside: private
 * data stays on the device, Erase everything means it, blocked storage and
 * unreadable files are handled, and everything can be reached by keyboard and
 * assistive technology. Issue numbers are in the test names.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { sampleLibrary, PLATFORM_POSTING, SAMPLE_POSTING } from "../../src/lib/engine/samples.ts";
import { makeBackup } from "../../src/lib/engine/backup.ts";
import { createApplication } from "../../src/lib/engine/application.ts";
import { APPS, BASE, browser, idbAll, idbPut, nameShown, newPage, openApp, restoreBackup, settle } from "./harness.mjs";

async function loadSample(page) {
  await openApp(page, "library");
  await restoreBackup(page, makeBackup(sampleLibrary(), []));
  await page.locator(".lib-profile strong", { hasText: "Alex Rivera" }).waitFor();
  await settle(page);
}
async function readPosting(page, posting) {
  await openApp(page);
  await page.getByLabel("Paste a job posting").fill(posting);
  await page.getByRole("button", { name: "Read posting" }).click();
  await page.getByRole("heading", { name: "Your resume is ready" }).waitFor();
  await settle(page);
}
async function askToErase(page) {
  await page.goto(`${BASE}/app/#settings`);
  await page.getByRole("button", { name: "Erase everything" }).click();
  await page.getByRole("dialog", { name: "Erase everything?" }).waitFor();
}
const confirmErase = (page) => page.getByRole("dialog").getByRole("button", { name: "Erase everything" }).click();
const controlled = (page) =>
  page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller) await new Promise((r) => navigator.serviceWorker.addEventListener("controllerchange", r, { once: true }));
  });
/** Every address and body in Cache Storage that holds `text`. */
const cachedWith = (page, text) =>
  page.evaluate(async (text) => {
    const found = [];
    for (const name of await caches.keys()) {
      const cache = await caches.open(name);
      for (const req of await cache.keys()) if (req.url.includes(text) || (name === "eleve-share" && (await (await cache.match(req)).text()).includes(text))) found.push(`${name} ${req.url}`);
    }
    return found;
  }, text);
const box = (page) => page.getByLabel("Paste a job posting");

test("a posting shared to the app stays on the device (#172)", async () => {
  const page = await newPage();
  await openApp(page);
  await controlled(page);
  const asked = [];
  page.context().on("request", (r) => asked.push(`${r.serviceWorker() ? "sw" : "page"} ${r.url()}`));
  const share = (method) =>
    page.evaluate(
      ([method, text]) => {
        const form = Object.assign(document.createElement("form"), { method, action: "/app/", enctype: "multipart/form-data" });
        for (const [name, value] of Object.entries({ title: "Platform Engineer", text, url: "https://jobs.example.com/9" })) form.append(Object.assign(document.createElement("input"), { type: "hidden", name, value }));
        document.body.append(form);
        form.submit();
      },
      [method, `CONFIDENTIAL ${PLATFORM_POSTING}`],
    );
  await share("POST");
  await page.waitForFunction(() => document.querySelector("#ev-paste")?.value.includes("CONFIDENTIAL"));
  assert.match(await page.locator(".paste__foot p").innerText(), /^Shared from another app/, "not described as Borderless's");
  assert.equal(new URL(page.url()).search, "");
  assert.deepEqual(asked.filter((u) => u.includes("CONFIDENTIAL")), []);
  assert.deepEqual(await cachedWith(page, "CONFIDENTIAL"), [], "read once, then gone");

  // The link that came with it is kept with the opportunity.
  await page.getByRole("button", { name: "Read posting" }).click();
  assert.equal(await page.getByRole("link", { name: "The original posting" }).getAttribute("href"), "https://jobs.example.com/9");

  // An app installed before the share target became a POST: the worker keeps the address from the host.
  asked.length = 0;
  await page.goto(`${BASE}/app/?title=Job&text=${encodeURIComponent("CONFIDENTIAL and short")}`);
  await page.waitForFunction(() => document.querySelector("#ev-paste")?.value.includes("CONFIDENTIAL"));
  assert.deepEqual(asked.filter((u) => u.startsWith("sw") && u.includes("CONFIDENTIAL")), []);
  assert.deepEqual(await cachedWith(page, "CONFIDENTIAL"), []);

  // A share nobody opened, and a page an earlier version cached under a posting's address, go with Erase everything.
  await page.evaluate(async () => {
    await (await caches.open("eleve-share")).put("/__shared", new Response(JSON.stringify({ text: "CONFIDENTIAL" })));
    const [build] = (await caches.keys()).filter((k) => k !== "eleve-share");
    await (await caches.open(build)).put("/app/?text=CONFIDENTIAL", new Response("x"));
  });
  await askToErase(page);
  await confirmErase(page);
  await page.getByText("Everything on this device is erased.").waitFor();
  assert.deepEqual(await cachedWith(page, "CONFIDENTIAL"), []);
  assert.deepEqual(page.errors, []);
});

test("a posting that arrives doesn't replace what's typed, and an unreadable file says so (#190)", async () => {
  const page = await newPage();
  await page.addInitScript(() => {
    const setConsumer = (fn) => (window.__open = (name, body) => fn({ files: [{ name, getFile: async () => new File([body], name) }] }));
    Object.defineProperty(window, "launchQueue", { value: { setConsumer } });
  });
  await openApp(page);
  await page.evaluate((t) => window.__open("job.txt", t), PLATFORM_POSTING);
  await page.getByText("Read from job.txt.").waitFor();
  await box(page).fill("My own notes about a job.");
  await page.evaluate((t) => window.__open("other.txt", t), SAMPLE_POSTING);
  await page.getByText("Another posting arrived. What you'd typed is still here.").waitFor();
  assert.equal(await box(page).inputValue(), "My own notes about a job.");
  await page.getByRole("button", { name: "Use the new one" }).click();
  assert.equal(await box(page).inputValue(), SAMPLE_POSTING.trim());
  await page.evaluate(() => window.__open("broken.pdf", "not a pdf"));
  await page.getByText("Elevé couldn't read broken.pdf. The file may be damaged").waitFor();
  assert.equal(await box(page).inputValue(), SAMPLE_POSTING.trim());
});

test("Erase everything takes old snapshots, a removed opportunity's Undo and the typed text with it (#175)", async () => {
  const page = await newPage();
  await loadSample(page);
  await readPosting(page, PLATFORM_POSTING);
  await idbPut(page, "eleve:snapshots:v1", JSON.stringify([{ library: { profile: { name: "Zebulon Quixote" } } }]));
  await page.locator("nav[aria-label=Sections]").getByRole("link", { name: "Opportunities" }).click();
  await box(page).fill("Half a posting");
  await page.getByRole("button", { name: /^Remove / }).click();
  await page.getByRole("button", { name: "Undo" }).waitFor();
  await page.getByRole("link", { name: "Settings" }).click();
  await page.getByRole("button", { name: "Erase everything" }).click();
  await confirmErase(page);
  await page.getByText("Everything on this device is erased.").waitFor();
  assert.ok(!("eleve:snapshots:v1" in (await idbAll(page))));
  await page.locator("nav[aria-label=Sections]").getByRole("link", { name: "Opportunities" }).click();
  assert.equal(await page.getByRole("button", { name: "Undo" }).count(), 0);
  assert.equal(await box(page).inputValue(), "");
});

test("snapshots from earlier versions are dropped on the next visit (#193)", async () => {
  const page = await newPage();
  await openApp(page);
  await idbPut(page, "eleve:snapshots:v1", "[]");
  await page.reload();
  await page.locator("main[aria-busy=false]").waitFor();
  assert.ok(!("eleve:snapshots:v1" in (await idbAll(page))));
});

test("an erase that fails says so, and trying again works (#176)", async () => {
  const page = await newPage();
  await loadSample(page);
  await page.evaluate(() => {
    const real = IDBDatabase.prototype.transaction;
    window.__disk = false;
    IDBDatabase.prototype.transaction = function (store, mode) {
      if (mode === "readwrite" && !window.__disk) throw new Error("disk");
      return real.apply(this, arguments);
    };
  });
  await askToErase(page);
  await confirmErase(page);
  await page.getByText("Some of your data couldn't be erased").waitFor();
  assert.equal(await page.getByText("Everything on this device is erased.").count(), 0);
  await page.evaluate(() => (window.__disk = true));
  await page.getByRole("button", { name: "Erase everything" }).click();
  await confirmErase(page);
  await page.getByText("Everything on this device is erased.").waitFor();
  assert.doesNotMatch(JSON.stringify(await idbAll(page)), /Alex Rivera/);
  await page.reload();
  await openApp(page, "library");
  assert.equal(await nameShown(page), "");
});

test("the app opens and works when the browser blocks localStorage (#177)", async () => {
  const page = await newPage();
  await page.addInitScript(() =>
    Object.defineProperty(window, "localStorage", {
      get() {
        throw new DOMException("denied", "SecurityError");
      },
    }),
  );
  await loadSample(page);
  await page.goto(`${BASE}/app/#theme`);
  await page.getByRole("radio", { name: /Glacier/ }).click();
  await page.goto(`${BASE}/app/#signin`);
  await page.getByLabel("Email").fill("a@example.org");
  await page.getByLabel("Passphrase", { exact: true }).fill("a long passphrase");
  await page.getByLabel("Passphrase again").fill("a long passphrase");
  await page.getByRole("button", { name: "Set up and sign in" }).click();
  await page.getByText("This browser isn't letting Elevé save the sign-in").waitFor();
  assert.deepEqual(page.errors, []);
});

test("another opportunity's resume and letter are never shown, late or failing (#174)", async () => {
  const page = await newPage();
  await page.addInitScript(() => {
    const post = Worker.prototype.postMessage;
    Worker.prototype.postMessage = function (m) {
      if (!window.__hold) return post.apply(this, arguments);
      window.__release = (error) => (error ? this.onmessage({ data: { id: m.id, error } }) : post.call(this, m));
    };
  });
  await loadSample(page);
  await readPosting(page, PLATFORM_POSTING);
  await readPosting(page, SAMPLE_POSTING);
  const steps = page.locator("nav[aria-label=Sections]");
  await steps.getByRole("link", { name: "Cover letter" }).click();
  await page.locator(".doc--letter [data-item]").first().waitFor();

  for (const error of ["", "broken"]) {
    await page.evaluate(() => ((window.__hold = true), (window.__release = null)));
    await steps.getByRole("link", { name: "Opportunities" }).click();
    await page.locator(".job", { hasText: error ? "Full-Stack" : "Platform Engineer" }).click();
    await page.waitForFunction(() => window.__release);
    assert.equal(await page.locator(".read__figure").count(), 0, "no coverage from the other one");
    await steps.getByRole("link", { name: "Cover letter" }).click();
    await page.locator("h1:visible", { hasText: "Cover letter" }).waitFor();
    assert.equal(await page.locator(".doc--letter").count(), 0);
    await page.evaluate((e) => ((window.__hold = false), window.__release(e)), error);
    if (error) await page.locator("p:visible", { hasText: "Elevé couldn't read this posting" }).waitFor();
    else {
      await page.locator(".doc--letter [data-item]").first().waitFor();
      assert.doesNotMatch(await page.locator(".doc--letter").innerText(), /Full-Stack/);
    }
  }
});

test("a click or a tap opens a line's options on a phone, and Tab stays in the sheet (#178, #180)", async () => {
  const context = await browser.newContext({ viewport: { width: 390, height: 800 }, hasTouch: true, isMobile: true });
  const page = await newPage({ context });
  await loadSample(page);
  await readPosting(page, PLATFORM_POSTING);
  await page.goto(`${BASE}/app/#resume`);
  const line = page.locator(".item--bullet").first();
  await line.waitFor();
  const sheet = page.getByRole("dialog", { name: "Line options" });
  await line.evaluate((el) => el.click());
  await sheet.waitFor();
  assert.equal(await page.evaluate(() => document.activeElement.textContent), "Edit");
  for (let i = 0; i < 5; i++) {
    await page.keyboard.press("Tab");
    assert.ok(await page.evaluate(() => !!document.activeElement.closest(".menu-sheet")));
  }
  await page.keyboard.press("Escape");
  await sheet.waitFor({ state: "detached" });
  await line.tap();
  await sheet.waitFor();
  assert.deepEqual(page.errors, []);
  await context.close();
});

test("a skill with a quotation mark or a backslash opens its options (#179)", async () => {
  const page = await newPage();
  await loadSample(page);
  await page.getByLabel("Add skills").fill('24" monitors, C:\\tools');
  await page.keyboard.press("Enter");
  for (const name of [/24" monitors/, /C:\\tools/]) {
    await page.getByRole("button", { name }).click();
    await page.getByRole("menu").getByRole("menuitem", { name: "Remove" }).waitFor();
    await page.keyboard.press("Escape");
  }
  assert.deepEqual(page.errors, []);
});

test("dialogs take focus, keep Tab inside and give focus back (#180)", async () => {
  const page = await newPage();
  await loadSample(page);
  const inside = () => page.evaluate(() => !!document.activeElement.closest("[role=dialog]"));
  const check = async (opener, name) => {
    await opener.focus();
    await page.keyboard.press("Enter");
    const dialog = page.getByRole("dialog", { name });
    await dialog.waitFor();
    assert.ok(await inside(), `${name}: focus moves in`);
    for (const key of ["Tab", "Shift+Tab"])
      for (let i = 0; i < 9; i++) {
        await page.keyboard.press(key);
        assert.ok(await inside(), `${name}: ${key} stays in`);
      }
    await page.keyboard.press("Escape");
    await dialog.waitFor({ state: "detached" });
    assert.ok(await opener.evaluate((el) => el === document.activeElement), `${name}: focus goes back`);
  };
  await check(page.getByRole("button", { name: "Edit your details" }), "Your details");
  await check(page.getByRole("button", { name: "Erase everything" }), "Erase everything?");
  await page.getByRole("button", { name: "Import" }).click();
  await page.getByRole("menuitem", { name: /JSON/ }).click();
  assert.ok(await inside());
  for (let i = 0; i < 6; i++) {
    await page.keyboard.press("Tab");
    assert.ok(await inside(), "Import: Tab stays in");
  }
});

test("a misread title, company or link can be corrected, and the letter follows (#181)", async () => {
  const page = await newPage();
  await loadSample(page);
  await readPosting(page, PLATFORM_POSTING);
  await page.getByRole("button", { name: "Edit the details" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Job title").fill("Staff Platform Engineer");
  await dialog.getByLabel(/^Company/).fill("Quillmark");
  await dialog.getByLabel(/^Link/).fill("javascript:alert(1)");
  await dialog.getByRole("button", { name: "Save" }).click();
  await dialog.getByRole("alert").waitFor();
  await dialog.getByLabel(/^Link/).fill("https://jobs.example.com/12");
  await dialog.getByRole("button", { name: "Save" }).click();
  await page.locator(".opp h1", { hasText: "Staff Platform Engineer" }).waitFor();
  assert.equal(await page.getByRole("link", { name: "The original posting" }).getAttribute("href"), "https://jobs.example.com/12");
  await page.goto(`${BASE}/app/#letter`);
  await page.locator(".doc__to", { hasText: "Quillmark" }).waitFor();
  assert.match(await page.locator(".doc--letter").innerText(), /Quillmark[\s\S]*Re: Staff Platform Engineer/);
  // The body is rewritten once the engine has picked again for the corrected details.
  await page.waitForFunction(() => !/Brightwave/.test(document.querySelector(".doc--letter")?.innerText ?? "Brightwave"));
  await settle(page);
  assert.equal(JSON.parse((await idbAll(page))[APPS]).state.apps[0].job.company, "Quillmark");
});

test("the summary can be removed and written again, a cleared line goes, and Enter waits for an input method (#196)", async () => {
  const page = await newPage();
  await loadSample(page);
  await readPosting(page, PLATFORM_POSTING);
  await page.goto(`${BASE}/app/#resume`);
  const summary = page.locator('[data-item="summary"]').first();
  await summary.click();
  await page.getByRole("menuitem", { name: "Remove" }).click();
  await page.getByText("Summary removed.").first().waitFor();
  await page.getByText("Nothing here, so it's left off your resume.").waitFor();
  await summary.click();
  await page.getByRole("menuitem", { name: "Edit" }).click();
  const edit = page.getByLabel("Edit this line");
  await edit.fill("I build payment systems");
  await edit.evaluate((el) => el.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true, isComposing: true })));
  assert.equal(await edit.count(), 1, "Enter picks the word, it doesn't save");
  await edit.press("Enter");
  await page.getByText("Summary edited.").first().waitFor();
  const lines = page.locator(".item--bullet");
  const before = await lines.count();
  await lines.first().click();
  await page.getByRole("menuitem", { name: "Edit" }).click();
  await edit.fill("");
  await page.getByRole("button", { name: "Save" }).click();
  await page.getByText("Line removed.").first().waitFor();
  assert.equal(await lines.count(), before - 1);
  await page.getByRole("button", { name: "Undo" }).click();
  assert.equal(await lines.count(), before);
  assert.deepEqual(page.errors, []);
});

test("undoing a restore takes the restored opportunities back too (#194)", async () => {
  const page = await newPage();
  await openApp(page, "library");
  await restoreBackup(page, makeBackup(sampleLibrary(), [createApplication(PLATFORM_POSTING, "from-backup")]));
  await page.locator(".lib-profile strong", { hasText: "Alex Rivera" }).waitFor();
  await page.getByRole("button", { name: "Undo" }).click();
  await page.getByText("Change undone.").waitFor();
  assert.equal(await nameShown(page), "");
  await settle(page);
  assert.deepEqual(JSON.parse((await idbAll(page))[APPS]).state.apps, []);
});

test("removing the sign-in and key asks first (#195)", async () => {
  const page = await newPage();
  await openApp(page, "signin");
  await page.getByLabel("Email").fill("a@example.org");
  await page.getByLabel("Passphrase", { exact: true }).fill("a long passphrase");
  await page.getByLabel("Passphrase again").fill("a long passphrase");
  await page.getByRole("button", { name: "Set up and sign in" }).click();
  await page.locator(".admin p", { hasText: "Signed in as" }).waitFor();
  await page.reload();
  const over = page.getByRole("button", { name: /Start over/ });
  await over.click();
  await page.getByRole("dialog").getByRole("button", { name: "Cancel" }).click();
  await over.click();
  await page.getByRole("dialog").getByRole("button", { name: "Remove them" }).click();
  await page.getByRole("button", { name: "Set up and sign in" }).waitFor();
});

test("the scanner gives no score to a file it couldn't read (#191)", async () => {
  const page = await newPage();
  await page.goto(`${BASE}/scan/`);
  const input = page.locator("input[type=file]");
  await input.setInputFiles({ name: "bad.pdf", mimeType: "application/pdf", buffer: Buffer.from("not a pdf") });
  await page.getByText("Elevé couldn't read bad.pdf. The file may be damaged").waitFor();
  await page.getByRole("heading", { name: "Your results appear here" }).waitFor();
  await input.setInputFiles({ name: "empty.txt", mimeType: "text/plain", buffer: Buffer.from("  ") });
  await page.getByText("There's no text in that file.").waitFor();
  await page.getByRole("heading", { name: "Your results appear here" }).waitFor();
});

test("the browser's bar follows the theme, and links to the site carry a preview (#199)", async () => {
  const page = await newPage();
  await openApp(page, "theme");
  const bar = () => page.locator('meta[name="theme-color"]').first().getAttribute("content");
  assert.equal(await bar(), "#0e1621");
  await page.getByRole("radio", { name: /Glacier/ }).click();
  const paper = await page.locator(".ev").first().evaluate((el) => getComputedStyle(el).getPropertyValue("--color-paper").trim());
  await page.waitForFunction((c) => document.querySelector('meta[name="theme-color"]').content === c, paper);
  assert.notEqual(paper, "#0e1621");

  const titles = new Set();
  for (const path of ["/", "/app/", "/scan/", "/privacy/"]) {
    await page.goto(BASE + path);
    titles.add(await page.title());
    assert.equal(await page.locator("link[rel=canonical]").getAttribute("href"), `https://eleve.cyclebyte.dev${path}`);
    assert.equal(await page.locator('meta[property="og:url"]').getAttribute("content"), `https://eleve.cyclebyte.dev${path}`);
    assert.equal(await page.locator('meta[property="og:title"]').getAttribute("content"), await page.title());
    assert.equal(await page.locator('meta[name="twitter:card"]').getAttribute("content"), "summary_large_image");
  }
  assert.equal(titles.size, 4, "every page has its own title");
  const image = new URL(await page.locator('meta[property="og:image"]').first().getAttribute("content"));
  assert.equal(image.origin, "https://eleve.cyclebyte.dev");
  assert.equal((await page.request.get(BASE + image.pathname)).status(), 200);
});

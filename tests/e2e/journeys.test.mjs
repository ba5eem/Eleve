/**
 * End-to-end journeys in a real browser (Chromium via Playwright) against the
 * static export in ./out. Run `npm run build` first, then `npm run e2e`.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { sampleLibrary, PLATFORM_POSTING } from "../../src/lib/engine/samples.ts";
import { makeBackup } from "../../src/lib/engine/backup.ts";
import { createRequire } from "node:module";
import { browser, BASE, APPS, CAREER, idbAll, idbPut, nameShown, newPage, openApp, restoreBackup, settle } from "./harness.mjs";

const RESUME_TEXT = `JORDAN LEE
Operations Analyst
jordan.lee@example.org | (555) 201-4433 | Denver, CO

PROFILE
Analyst with six years of experience turning messy data into clear reports for operations and finance teams.

WORK EXPERIENCE
Operations Analyst | Summit Freight
Jan 2021 - Present
• Built weekly Power BI dashboards used by 40 managers to track on-time delivery
• Reduced month-end reporting time from 3 days to 4 hours by automating Excel workflows
Data Coordinator, Riverbend Health    06/2018 – 12/2020
• Cleaned and merged patient scheduling data across 5 clinics
• Trained 12 staff on new reporting tools

EDUCATION
B.A. Economics, University of Colorado, 2018

SKILLS
Data Analysis, Excel, Power BI, SQL, Tableau`;

/** Fill the library with the fictional sample profile by restoring a backup of it. */
async function loadSample(page) {
  await openApp(page, "library");
  await restoreBackup(page, makeBackup(sampleLibrary(), []));
  await page.locator(".lib-profile strong", { hasText: "Alex Rivera" }).waitFor();
  await settle(page);
}

/** Paste a posting on Opportunities and read it; ends on the opportunity, once the resume is ready. */
async function readPosting(page, posting) {
  await openApp(page);
  await page.getByLabel("Paste a job posting").fill(posting);
  await page.getByRole("button", { name: "Read posting" }).click();
  await page.getByRole("heading", { name: "Your resume is ready" }).waitFor();
  await settle(page);
}

const { compressToEncodedURIComponent } = createRequire(import.meta.url)("lz-string");

const sideways = (page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

test("landing page: the app's picture on sample data, header links that land, and a phone layout that fits", async () => {
  const page = await newPage({ width: 1440 });
  await page.goto(`${BASE}/`);
  await page.getByRole("heading", { level: 1, name: /Paste a job/ }).waitFor();
  const picture = await page.getByRole("figure", { name: /Platform Engineer posting/ }).textContent();
  assert.match(picture, /Alex Rivera/);
  assert.match(picture, /4 of 7 asks backed by your library/);
  for (const id of ["how", "private", "hire-me"]) {
    assert.equal(await page.locator(`header a[href="/#${id}"]`).count(), 1, `header links to #${id}`);
    assert.equal(await page.locator(`#${id}`).count(), 1, `#${id} exists`);
  }
  await page.locator("header").getByRole("link", { name: "Open the app" }).click();
  await page.waitForURL(/\/app\/$/);
  await page.getByRole("heading", { name: "Opportunities" }).waitFor();
  // On a phone the picture stacks and nothing scrolls sideways.
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto(`${BASE}/`);
  await page.getByRole("heading", { level: 1, name: /Paste a job/ }).waitFor();
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0);
  assert.deepEqual(page.errors, []);
});

test("a new visitor starts empty and is sent to the library before a posting can become a resume", async () => {
  const page = await newPage();
  await openApp(page);
  await page.getByRole("heading", { name: "Opportunities" }).waitFor();
  await page.getByLabel("Paste a job posting").fill(PLATFORM_POSTING);
  await page.getByRole("button", { name: "Read posting" }).click();
  await page.getByRole("heading", { name: "Your library is empty" }).waitFor();
  await page.getByRole("button", { name: "Add your experience" }).click();
  await page.waitForURL(/#library$/);
  await page.getByRole("heading", { name: "Your library" }).waitFor();
  assert.equal(await nameShown(page), "");
  assert.deepEqual(page.errors, []);
});

test("a resume imported from a file fills the library", async () => {
  const page = await newPage();
  await openApp(page, "library");
  await page.getByRole("button", { name: "Import" }).click();
  await page.getByRole("menuitem", { name: "A resume or cover letter (PDF or Word)" }).click();
  await page.getByRole("dialog").locator("input[type=file]").setInputFiles({ name: "resume.txt", mimeType: "text/plain", buffer: Buffer.from(RESUME_TEXT) });
  await page.getByRole("dialog").locator(".counts").waitFor();
  await page.getByRole("dialog").getByRole("button", { name: "Import", exact: true }).click();
  await page.getByText("Built weekly Power BI dashboards used by 40 managers to track on-time delivery").waitFor();
  // Read from a file, so it waits for its owner's check before it's used (#159).
  assert.equal(await page.locator(".lib-line .tag--good").count(), 0);
  await page.getByRole("radio", { name: /Needs review/ }).click();
  await page.getByRole("button", { name: "Mark all ready" }).click();
  await page.getByText(/items marked ready/).waitFor();
  await page.getByRole("radio", { name: /^All/ }).click();
  assert.equal(await page.locator(".lib-line .tag--warn", { hasText: "Needs review" }).count(), 0);
  assert.deepEqual(page.errors, []);
});

test("a posting becomes a resume and a letter from the library, scanned and downloaded, and the scanner reads the file", async () => {
  const page = await newPage();
  await loadSample(page);
  await readPosting(page, PLATFORM_POSTING);
  await page.getByRole("heading", { level: 1, name: /Platform Engineer/ }).waitFor();
  assert.match(await page.locator(".read__figure").textContent(), /\d+ of \d+ asks backed by your library/);

  await page.getByRole("button", { name: "View your resume" }).click();
  await page.waitForURL(/#resume$/);
  const resume = page.locator("[aria-label=Resume]").first();
  await resume.getByText("Alex Rivera").first().waitFor();
  await resume.getByText(/Northwind Analytics/).first().waitFor();
  await page.getByRole("button", { name: "Run ATS scan" }).first().click();
  await page.locator("[aria-label='ATS scan result']").first().waitFor();
  assert.equal(await page.getByText("You've made changes since this scan").count(), 0, "a fresh scan isn't stale");

  const [pdf] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download PDF" }).first().click()]);
  assert.match(pdf.suggestedFilename(), /\.pdf$/);

  await page.locator("nav[aria-label=Sections]").getByRole("link", { name: "Cover letter" }).click();
  await page.waitForURL(/#letter$/);
  await page.locator("[aria-label='Cover letter']").first().getByText(/Brightwave/).first().waitFor();

  // Saved under Opportunities.
  await page.locator("nav[aria-label=Sections]").getByRole("link", { name: "Opportunities" }).click();
  await page.getByRole("heading", { name: "Saved" }).waitFor();
  await page.locator(".job", { hasText: "Platform Engineer" }).waitFor();

  // The downloaded PDF reads in the free scanner.
  await page.goto(`${BASE}/scan/`);
  await page.locator("input[type=file]").setInputFiles({ name: pdf.suggestedFilename(), mimeType: "application/pdf", buffer: readFileSync(await pdf.path()) });
  await page.getByText(/^[1-9]\d* words ·/).waitFor();
  assert.equal(await page.getByText(/couldn't be read|far more text/i).count(), 0);
  assert.deepEqual(page.errors, []);
});

test("Open in Elevé from Borderless: the posting in the hash opens as an opportunity and leaves the address bar", async () => {
  const page = await newPage();
  await loadSample(page);
  const hash = new URLSearchParams({ title: "Platform Engineer", company: "Brightwave", url: "https://jobs.example.com/7", jd: PLATFORM_POSTING }).toString();
  await page.goto(`${BASE}/app/?title=Platform%20Engineer#${hash}`);
  await page.getByRole("heading", { name: "Your resume is ready" }).waitFor();
  await page.getByRole("link", { name: "The original posting" }).waitFor();
  assert.equal(new URL(page.url()).hash, "#opportunity");
  assert.equal(new URL(page.url()).search, "");
  assert.deepEqual(page.errors, []);
});

test("a title and link without the posting, or a share from another app, fill the paste box", async () => {
  const page = await newPage();
  await page.goto(`${BASE}/app/#title=Platform%20Engineer&company=Brightwave&url=${encodeURIComponent("https://jobs.example.com/7")}`);
  await page.waitForFunction(() => document.querySelector("#ev-paste")?.value.includes("https://jobs.example.com/7"));
  assert.match(await page.getByLabel("Paste a job posting").inputValue(), /^Platform Engineer\nBrightwave\n/);

  await page.goto(`${BASE}/app/?title=Data%20Engineer&text=${encodeURIComponent("We need SQL and Python")}&url=${encodeURIComponent("https://jobs.example.com/9")}`);
  await page.waitForFunction(() => document.querySelector("#ev-paste")?.value.includes("SQL and Python"));
  assert.match(await page.getByLabel("Paste a job posting").inputValue(), /Data Engineer[\s\S]*https:\/\/jobs\.example\.com\/9/);
  assert.equal(new URL(page.url()).search, "", "the query leaves the address bar");
  assert.deepEqual(page.errors, []);
});

test("old addresses land in the app: /next/, the old screens, and links to an application", async () => {
  const page = await newPage();
  await loadSample(page);
  await readPosting(page, PLATFORM_POSTING);
  const id = await page.evaluate(() => localStorage.getItem("eleve:next:open"));
  assert.ok(id);
  for (const [from, to] of [
    ["/next/#library", /\/app\/#library$/],
    ["/library/", /\/app\/#library$/],
    ["/applications/", /\/app\/$/],
    ["/next/library-format/", /\/app\/library-format\/$/],
  ]) {
    await page.goto(`${BASE}${from}`);
    await page.waitForURL(to);
  }
  await page.evaluate(() => localStorage.removeItem("eleve:next:open"));
  for (const old of ["packet", "edit"]) {
    await page.goto(`${BASE}/${old}/?id=${encodeURIComponent(id)}`);
    await page.waitForURL(/\/app\/#opportunity$/);
    await page.getByRole("heading", { level: 1, name: /Platform Engineer/ }).waitFor();
  }
  assert.deepEqual(page.errors, []);
});

test("data from /next/ and from the earlier interface both open in the app, and the /next/ copies are removed", async () => {
  const page = await newPage();
  await page.goto(`${BASE}/privacy/`);
  const lib = (name, company, line) => {
    const l = sampleLibrary();
    return { ...l, profile: { ...l.profile, name }, roles: [{ ...l.roles[0], id: `r-${company}`, company, achievements: [{ ...l.roles[0].achievements[0], id: `a-${company}`, text: line }] }], projects: [], skills: [] };
  };
  await idbPut(page, CAREER, JSON.stringify({ state: { library: lib("Earlier Me", "Northwind", "Built the billing service in Node.js"), migrated: true }, version: 3, rev: 1 }));
  await idbPut(page, "eleve:next:career", JSON.stringify({ state: { library: lib("Next Me", "Bluefin", "Cut build times by half with Docker caching"), migrated: true }, version: 3, rev: 4 }));
  await openApp(page, "library");
  await page.getByText("Built the billing service in Node.js").waitFor();
  await page.getByText("Cut build times by half with Docker caching").waitFor();
  assert.equal(await nameShown(page), "Earlier Me", "what's here is never overwritten");
  await settle(page);
  const all = await idbAll(page);
  assert.equal(all["eleve:next:career"], undefined);
  assert.match(all[CAREER], /Cut build times by half/);
  await page.reload();
  await openApp(page, "library");
  await page.getByText("Cut build times by half with Docker caching").waitFor();
  assert.deepEqual(page.errors, []);
});

test("data from the first version of Elevé migrates, and its old links open the application", async () => {
  const page = await newPage();
  await page.goto(`${BASE}/privacy/`);
  await page.evaluate(() => {
    const now = Date.now();
    const base = {
      createdAt: now, updatedAt: now,
      basics: { name: "Sam Example", headline: "Engineer", email: "sam@example.com", phone: "", location: "Remote", links: [], summary: "Engineer who likes tidy systems." },
      experience: [{ id: "e1", company: "Northwind", role: "Engineer", location: "", start: "2020", end: "Present", bullets: ["Built the billing service in Node.js", "Cut build times by 50% with Docker caching"] }],
      skills: [{ id: "s1", name: "", items: ["Node.js", "Docker"] }], education: [], sections: [],
    };
    const resumes = [
      { ...base, id: "master1", label: "Master", job: { title: "", company: "", url: "", posting: "", ignored: [] } },
      { ...base, id: "tailored1", label: "Platform – Brightwave", job: { title: "Platform Engineer", company: "Brightwave", url: "", posting: "Requirements\n- Docker\n- Kubernetes", ignored: [] } },
    ];
    localStorage.setItem("eleve:v1", JSON.stringify({ state: { resumes, seeded: true }, version: 1 }));
  });
  await openApp(page, "library");
  await page.locator(".lib-profile strong", { hasText: "Sam Example" }).waitFor();
  await page.getByText("Built the billing service in Node.js").waitFor();
  await settle(page);
  await page.goto(`${BASE}/edit/?id=tailored1`);
  await page.waitForURL(/\/app\/#opportunity$/);
  await page.getByRole("heading", { level: 1, name: /Platform Engineer/ }).waitFor();
  assert.deepEqual(page.errors, []);
});

test("Erase everything in Settings empties the library and opportunities, and leaves nothing behind", async () => {
  const page = await newPage();
  await loadSample(page);
  await readPosting(page, PLATFORM_POSTING);
  await page.evaluate(() => localStorage.setItem("eleve:v1", JSON.stringify({ state: { resumes: [{ id: "x", basics: { name: "Zebulon Quixote" } }] }, version: 1 })));
  await page.getByRole("link", { name: "Settings" }).click();
  await page.getByRole("heading", { name: "Settings" }).waitFor();
  await page.getByRole("button", { name: "Erase everything" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Erase everything" }).click();
  await page.getByText("Everything on this device is erased.").waitFor();
  await settle(page);
  await openApp(page, "library");
  await page.reload();
  await page.locator("main[aria-busy=false]").waitFor();
  assert.equal(await nameShown(page), "");
  await openApp(page);
  assert.equal(await page.getByRole("heading", { name: "Saved" }).count(), 0);
  const everything = JSON.stringify({ idb: await idbAll(page), local: await page.evaluate(() => ({ ...localStorage })) });
  assert.doesNotMatch(everything, /Alex Rivera|Brightwave|Zebulon/, "no copy anywhere");
  assert.deepEqual(page.errors, []);
});

test("a shared resume link shows the resume and adds it to the library", async () => {
  // As share links were made (src/lib/share.ts): the resume, compressed, after the #.
  const r = {
    label: "Shared", job: { title: "", company: "", url: "", posting: "", ignored: [] },
    basics: { name: "Casey Shared", headline: "", email: "", phone: "", location: "", links: [], summary: "" },
    experience: [{ id: "e1", company: "Harborline", role: "Engineer", location: "", start: "2021", end: "Present", bullets: ["Shipped the payments API"] }],
    skills: [], education: [], sections: [],
  };
  const page = await newPage();
  await page.goto(`${BASE}/view/#r=${compressToEncodedURIComponent(JSON.stringify(r))}`);
  await page.getByText("Shipped the payments API").first().waitFor();
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Add to my library" }).click();
  await page.waitForURL(/\/app\/#library$/);
  await page.getByText("Shipped the payments API").waitFor();
  assert.deepEqual(page.errors, []);
});

test("the earlier interface's applications open as opportunities", async () => {
  const page = await newPage();
  await page.goto(`${BASE}/privacy/`);
  const now = Date.now();
  const app = {
    id: "old-app", createdAt: now, updatedAt: now, status: "closed", statusLog: [{ status: "ready", at: now - 1000 }, { status: "closed", at: now }],
    step: "review", furthest: "review", job: { title: "Platform Engineer", company: "Northwind", url: "", posting: PLATFORM_POSTING },
    ignored: [], confirmed: {}, rejected: [], skipped: [], draft: null, section: "summary", reviewed: [], baseline: null, history: [], versions: [],
  };
  await idbPut(page, APPS, JSON.stringify({ state: { apps: [app] }, version: 2, rev: 1 }));
  await openApp(page);
  await page.locator(".job", { hasText: "Platform Engineer" }).waitFor();
  assert.deepEqual(page.errors, []);
});

for (const width of [375, 320])
  test(`phone layout at ${width}px: no sideways scrolling on the app's screens or the site`, async () => {
    const page = await newPage({ width, height: 800 });
    await loadSample(page);
    await readPosting(page, PLATFORM_POSTING);
    for (const screen of ["", "opportunity", "resume", "letter", "library", "settings", "theme"]) {
      await openApp(page, screen);
      const over = await sideways(page);
      assert.ok(over <= 1, `#${screen || "jobs"} scrolls sideways by ${over}px`);
    }
    for (const path of ["/", "/scan/", "/privacy/"]) {
      await page.goto(`${BASE}${path}`);
      const over = await sideways(page);
      assert.ok(over <= 1, `${path} scrolls sideways by ${over}px`);
    }
    assert.deepEqual(page.errors, []);
  });

test("the scanner shows the latest file even if an earlier one finishes later (ELV-13)", async () => {
  const page = await newPage();
  await page.goto(`${BASE}/scan/`);
  const input = page.locator("input[type=file]");
  // An oversized file is refused before any slow work; a second file chosen
  // right after must be the one that shows.
  await input.setInputFiles({ name: "first.txt", mimeType: "text/plain", buffer: Buffer.from("x ".repeat(150_000)) });
  await input.setInputFiles({ name: "second.txt", mimeType: "text/plain", buffer: Buffer.from(RESUME_TEXT) });
  await page.getByText("second.txt").waitFor();
  await page.waitForTimeout(300);
  assert.equal(await page.getByText(/far more text than a resume/).count(), 0);
});

test("a cover letter PDF fills the library's paragraphs, held for review", async () => {
  const maker = await (await browser.newContext()).newPage();
  const paras = [
    "I'm applying for the Backend Engineer role at Acme. I have built payment systems in Node.js for eight years, and most of that time went into making them reliable for the people who use them.",
    "At Northwind I led the move to PostgreSQL, which cut report times from hours to seconds. My team still uses the runbooks I wrote for it, and new engineers start there.",
    "I'd welcome a conversation about how I can help Acme. Thank you for reading this.",
  ];
  await maker.setContent(`<body style="font:12pt serif"><p>Alex Rivera<br>alex@example.com</p><p>Dear Acme hiring team,</p>${paras.map((p) => `<p>${p}</p>`).join("")}<p>Sincerely,<br>Alex Rivera</p>`);
  const pdf = await maker.pdf({ format: "Letter", margin: { left: "1in", right: "1in", top: "1in" } });
  await maker.close();

  const page = await newPage();
  await openApp(page, "library");
  await page.getByRole("button", { name: "Import" }).click();
  await page.getByRole("menuitem", { name: "A resume or cover letter (PDF or Word)" }).click();
  await page.getByRole("dialog").locator("input[type=file]").setInputFiles({ name: "letter.pdf", mimeType: "application/pdf", buffer: pdf });
  await page.getByText("a cover letter, read on this device").waitFor();
  await page.getByRole("dialog").getByRole("button", { name: "Import", exact: true }).click();
  await page.getByText("Library imported.").waitFor();
  for (const p of paras) await page.getByText(p.replace("Acme", "{company}"), { exact: true }).waitFor();
  assert.equal(await page.locator(".lib-line .tag--warn", { hasText: "Needs review" }).count(), 3);
  assert.deepEqual(page.errors, []);
});

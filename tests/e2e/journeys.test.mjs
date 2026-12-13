/**
 * End-to-end journeys in a real browser (Chromium via Playwright) against the
 * static export in ./out. Run `npm run build` first, then `npm run e2e`.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { sampleLibrary } from "../../src/lib/engine/samples.ts";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const PORT = 4300 + Math.floor(Math.random() * 500);
// E2E_BASE=https://… runs these against a deployed site instead of ./out.
const BASE = process.env.E2E_BASE?.replace(/\/$/, "") ?? `http://localhost:${PORT}`;
let server, browser;

const PLATFORM = `Platform Engineer at Brightwave

Brightwave is hiring a Platform Engineer to help our product teams ship faster.

What you'll do
- Own our deployment pipelines and automate releases across 40 services
- Improve observability and on-call health

What we're looking for
- 4+ years in DevOps, SRE or infrastructure roles
- Hands-on experience with Kubernetes and Terraform
- Experience automating deployments
- Strong Linux and Bash scripting skills

Nice to have
- Experience with Prometheus and Grafana

Benefits
- Learning budget`;

const NURSE = `Registered Nurse – Intensive Care Unit
Riverside General Hospital

Responsibilities
- Provide direct patient care in a 24-bed ICU
- Administer medications and monitor patient vital signs

Requirements
- Active RN license in the state
- BLS and ACLS certification
- 2+ years of ICU nursing experience
- Excellent communication skills`;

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

async function newPage({ width = 1280, height = 900 } = {}) {
  const context = await browser.newContext({ viewport: { width, height }, acceptDownloads: true });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  page.errors = errors;
  return page;
}

/** Score shown in the alignment meter (sidebar on desktop). */
async function alignment(page) {
  const text = await page.locator("aside").getByText(/^\d+$/).first().textContent();
  return Number(text);
}

/** Fill the library with the fictional sample profile by restoring a backup of it. */
async function loadSample(page) {
  await page.goto(`${BASE}/library/`);
  page.once("dialog", (d) => d.accept());
  const backup = JSON.stringify({ app: "eleve", version: 2, library: sampleLibrary(), applications: [] });
  await page.getByLabel("Backup file").setInputFiles({ name: "backup.json", mimeType: "application/json", buffer: Buffer.from(backup) });
  await page.getByText(/Restored your career library/).waitFor();
  await page.goto(`${BASE}/app/`);
  await page.getByText(/Your career library: 3 roles/).waitFor();
}

async function startApplication(page, posting) {
  await page.goto(`${BASE}/app/`);
  await page.getByLabel("Job description").fill(posting);
  await page.getByRole("button", { name: /^(Find my matches|Read this job) →$/ }).click();
  await page.waitForURL(/\/apply\/\?id=/);
  await page.getByRole("heading", { name: "The opportunity" }).waitFor();
}

async function toMatches(page) {
  await page.getByRole("button", { name: "Looks right: show my matches →" }).click();
  await page.getByRole("heading", { name: "Your matches" }).waitFor();
}

async function toStory(page) {
  await page.getByRole("button", { name: /Continue: build your story/ }).click();
  await page.getByRole("heading", { name: "Build your story" }).waitFor();
}

async function toResume(page) {
  await page.getByRole("button", { name: "Build my resume →" }).click();
  await page.getByRole("heading", { name: "Refine your resume" }).waitFor();
}

async function toReview(page) {
  const review = page.getByRole("button", { name: "Review my resume →" });
  for (let i = 0; i < 8 && !(await review.isVisible()); i++) {
    await page.getByRole("button", { name: /^Continue: / }).click();
    await page.waitForTimeout(150);
  }
  await review.click();
  await page.getByRole("heading", { name: "Review and export" }).waitFor();
}

async function addExample(page, text) {
  const write = page.getByRole("button", { name: "+ Write a new example" });
  if (await write.count()) await write.click();
  await page.getByLabel("Your example").fill(text);
  const different = page.getByRole("button", { name: "Mine is different" });
  if (await different.count()) await different.click();
  await page.getByRole("button", { name: "Add this example" }).click();
}

test("first-time user with no career information can enter experience mid-flow", async () => {
  const page = await newPage();
  await startApplication(page, PLATFORM);
  await toMatches(page);
  await page.getByRole("heading", { name: "First, a little about you" }).waitFor();
  await page.getByRole("button", { name: "Add a role by hand" }).click();
  await page.getByLabel("Job title").fill("Systems Administrator");
  await page.getByLabel("Company").fill("Harbor Logistics");
  await page.getByLabel("Start", { exact: true }).fill("Feb 2019");
  await page.getByLabel("End", { exact: true }).fill("Present");
  await page.getByLabel(/One achievement per line/).fill("Automated server patching with Bash scripts across 120 Linux hosts\nCut deployment time by 70% by automating deployments with Jenkins");
  await page.getByRole("button", { name: "Add role" }).click();
  await page.getByText(/We found \d+ matching skill/).waitFor();
  assert.ok(await page.getByText("✓ Bash").isVisible());
  assert.deepEqual(page.errors, []);
});

test("first-time user imports an existing resume", async () => {
  const page = await newPage();
  await page.goto(`${BASE}/app/`);
  await page.getByRole("button", { name: "Import my resume" }).click();
  await page.getByRole("tab", { name: "Paste text" }).click();
  await page.getByLabel("Resume text").fill(RESUME_TEXT);
  await page.getByRole("button", { name: "Read my resume" }).click();
  await page.getByText("Here's what we found.").waitFor();
  await page.getByRole("button", { name: "Add to my career library" }).click();
  await page.getByText(/Your career library: 2 roles, 4 achievements/).waitFor();
  await page.goto(`${BASE}/library/`);
  assert.equal(await page.getByLabel("Full name").inputValue(), "Jordan Lee");
  assert.ok(await page.getByText("Operations Analyst, Summit Freight").isVisible());
});

test("returning user: detailed posting is analyzed and matched against the library", async () => {
  const page = await newPage();
  await loadSample(page);
  await startApplication(page, PLATFORM);
  assert.equal(await page.getByLabel("Job title").inputValue(), "Platform Engineer");
  assert.equal(await page.getByLabel("Company").inputValue(), "Brightwave");
  assert.ok(await page.getByText(/^Kubernetes/).first().isVisible());
  assert.ok(await page.getByText("4+ years").isVisible());
  await toMatches(page);
  await page.getByText(/We found \d+ matching skills? and \d+ experiences?/).waitFor();
  assert.ok(await page.getByText("Docker → Kubernetes").isVisible(), "transferable skill is explained");
  for (let b = page.getByRole("button", { name: /See the evidence/ }); await b.count(); ) await b.first().click();
  assert.ok(await page.getByText(/Mentions CI\/CD/).first().isVisible(), "evidence says why it matched");
  assert.ok((await alignment(page)) > 0);
});

test("role with very few matches stays honest and never blocks the user", async () => {
  const page = await newPage();
  await loadSample(page);
  await startApplication(page, NURSE);
  assert.equal(await page.getByLabel("Company").inputValue(), "Riverside General Hospital");
  await toMatches(page);
  await page.getByText(/quite different from what's in your library/).waitFor();
  await toStory(page);
  await page.getByRole("button", { name: /Skip for now/ }).click();
  await toResume(page);
  await toReview(page);
  assert.ok(await page.getByRole("button", { name: "Download PDF" }).isEnabled(), "export is available at any score");
});

test("discovering a new achievement raises alignment, explains why, and saves it to the library", async () => {
  const page = await newPage();
  await loadSample(page);
  await startApplication(page, PLATFORM);
  await toMatches(page);
  await toStory(page);
  const before = await alignment(page);
  await page.getByText(/Kubernetes or Terraform/).first().waitFor();
  await addExample(page, "Moved 12 services onto Kubernetes using Terraform modules, cutting provisioning time by 60%.");
  await page.waitForFunction((b) => Number(document.querySelector("aside .text-4xl")?.textContent) > b, before);
  await page.getByText(/Now supports “Hands-on experience with Kubernetes and Terraform”/).waitFor();
  await page.goto(`${BASE}/library/`);
  await page.locator("textarea").filter({ hasText: "Moved 12 services onto Kubernetes" }).waitFor();
});

test("reusing achievements from a previous application, without re-entering anything", async () => {
  const page = await newPage();
  await loadSample(page);
  await startApplication(page, PLATFORM);
  await toMatches(page);
  await toStory(page);
  await addExample(page, "Moved 12 services onto Kubernetes using Terraform modules, cutting provisioning time by 60%.");
  // A second, different job that also wants Kubernetes.
  await startApplication(page, `Site Reliability Engineer\nAcme Cloud\n\nRequirements\n- Experience running Kubernetes in production\n- Terraform for infrastructure`);
  await toMatches(page);
  const card = page.locator("li.card", { hasText: "Experience running Kubernetes in production" });
  const more = card.getByRole("button", { name: /Show \d+ more|See the evidence/ });
  if (await more.count()) await more.click();
  await card.getByText(/Moved 12 services onto Kubernetes/).waitFor();
  assert.ok(await card.getByText("Mentions Kubernetes").isVisible());
});

test("leaving midway and resuming later, then revisiting an earlier step keeps edits", async () => {
  const page = await newPage();
  await loadSample(page);
  await startApplication(page, PLATFORM);
  await toMatches(page);
  await toStory(page);
  await toResume(page);
  const summary = page.getByLabel("Professional summary");
  await summary.fill("Engineer who automates the boring parts. Custom summary for this job.");
  await page.reload();
  await page.goto(`${BASE}/app/`);
  await page.getByText("Pick up where you left off").waitFor();
  await page.getByRole("link", { name: /Platform Engineer.*Brightwave.*Continue/ }).click();
  await page.getByRole("heading", { name: "Refine your resume" }).waitFor();
  assert.equal(await page.getByLabel("Professional summary").inputValue(), "Engineer who automates the boring parts. Custom summary for this job.");
  // Go back to the story step via the stepper and add an example.
  await page.getByRole("button", { name: /Story/ }).first().click();
  await page.getByRole("heading", { name: "Build your story" }).waitFor();
  await addExample(page, "Ran the on-call rotation and added Grafana dashboards with Prometheus alerts for 30 services.");
  await page.getByRole("navigation", { name: "Application steps" }).getByRole("button", { name: /Refine/ }).click();
  await page.getByRole("heading", { name: "Refine your resume" }).waitFor();
  assert.equal(await page.getByLabel("Professional summary").inputValue(), "Engineer who automates the boring parts. Custom summary for this job.", "earlier edits survive");
  await page.getByRole("button", { name: "2. Experience" }).click();
  assert.ok(await page.locator("textarea").filter({ hasText: "Grafana dashboards with Prometheus alerts" }).count(), "new example is in the draft");
});

test("completing and exporting a resume saves a version and marks it ready", async () => {
  const page = await newPage();
  await loadSample(page);
  await startApplication(page, PLATFORM);
  await toMatches(page);
  await toStory(page);
  await toResume(page);
  await toReview(page);
  const [pdf] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download PDF" }).click()]);
  assert.match(pdf.suggestedFilename(), /\.pdf$/);
  const head = readFileSync(await pdf.path()).subarray(0, 5).toString();
  assert.equal(head, "%PDF-");
  const [docx] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Word (.docx)" }).click()]);
  assert.match(docx.suggestedFilename(), /\.docx$/);
  await page.getByText("Saved versions").waitFor();
  assert.equal(await page.getByLabel("Application status").inputValue(), "ready");
  await page.goto(`${BASE}/applications/`);
  await page.getByText(/2 saved versions/).waitFor();
  // Read both exported formats through the scanner, including the worker path.
  for (const [download, mimeType] of [
    [pdf, "application/pdf"],
    [docx, "application/vnd.openxmlformats-officedocument.wordprocessingml.document"],
  ]) {
    await page.goto(`${BASE}/scan/`);
    await page.locator("input[type=file]").setInputFiles({
      name: download.suggestedFilename(), mimeType, buffer: readFileSync(await download.path()),
    });
    await page.getByText(/Click to choose a different file/).waitFor();
    await page.getByText(/^[1-9]\d* words ·/).waitFor();
    assert.equal(await page.getByText(/couldn't be read|far more text/i).count(), 0);
  }
  assert.deepEqual(page.errors, []);
});

test("a new visitor starts empty, and Start fresh erases everything after asking", async () => {
  const page = await newPage();
  await page.goto(`${BASE}/app/`);
  await page.getByRole("heading", { name: "Tell Elevé about your experience" }).waitFor();
  assert.equal(await page.getByText(/sample/i).count(), 0, "no sample data or sample buttons");

  await loadSample(page);
  await startApplication(page, PLATFORM);
  await page.goto(`${BASE}/library/`);

  // Saying no keeps everything.
  page.once("dialog", (d) => d.dismiss());
  await page.getByRole("button", { name: "Erase everything…" }).click();
  assert.ok(await page.getByText(/3 roles/).isVisible());

  let message = "";
  page.once("dialog", (d) => {
    message = d.message();
    d.accept();
  });
  await page.getByRole("button", { name: "Erase everything…" }).click();
  await page.getByText("Everything was erased. You're starting fresh.").waitFor();
  assert.match(message, /career library and 1 application/);
  assert.match(message, /can't be undone/);
  assert.equal(await page.getByLabel("Full name").inputValue(), "");

  await page.reload();
  assert.equal(await page.getByLabel("Full name").inputValue(), "", "stays erased after a reload");
  await page.goto(`${BASE}/applications/`);
  await page.getByText(/No applications yet/i).waitFor();
  assert.deepEqual(page.errors, []);
});

test("data from the first version of Elevé migrates and old links still work", async () => {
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
    localStorage.setItem("eleve:library:v1", JSON.stringify({ state: { snippets: [{ id: "x", kind: "bullet", text: "Mentored two interns", context: "Northwind – Engineer", tags: [], createdAt: now, updatedAt: now, usedCount: 0 }] }, version: 1 }));
  });
  await page.goto(`${BASE}/app/`);
  await page.getByText(/We moved your saved resumes into your new career library and 1 tailored version/).waitFor();
  assert.ok(await page.getByText(/Your career library: 1 role, 3 achievements/).isVisible());
  await page.goto(`${BASE}/edit/?id=tailored1`);
  await page.waitForURL(/\/apply\/\?id=tailored1/);
  await page.getByRole("heading", { name: "Review and export" }).waitFor();
});

test("phone layout: no horizontal scrolling or clipped content on the main screens", async () => {
  const page = await newPage({ width: 375, height: 812 });
  const check = async (label) => {
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    assert.ok(overflow <= 1, `${label} overflows by ${overflow}px`);
    // A parent with overflow-hidden can hide the scrollbar while still cutting
    // text off at the edge, so also look for in-flow elements past the screen.
    const clipped = await page.evaluate(() => {
      const w = document.documentElement.clientWidth;
      return [...document.querySelectorAll("body *")]
        .filter((e) => {
          const s = getComputedStyle(e);
          if (s.position === "absolute" || s.position === "fixed" || e.closest(".overflow-x-auto")) return false;
          const r = e.getBoundingClientRect();
          return r.width > 0 && r.right > w + 1;
        })
        .map((e) => `${e.tagName} "${(e.textContent || "").trim().slice(0, 30)}"`)
        .slice(0, 3);
    });
    assert.deepEqual(clipped, [], `${label} has content past the right edge`);
  };
  for (const path of ["/", "/scan/", "/privacy/"]) {
    await page.goto(`${BASE}${path}`);
    await check(path);
  }
  await loadSample(page);
  await startApplication(page, PLATFORM);
  await check("job");
  await toMatches(page);
  await check("matches");
  await toStory(page);
  await check("story");
  await toResume(page);
  await check("resume");
  await toReview(page);
  await check("review");
  await page.goto(`${BASE}/library/`);
  await check("library");
});

test("accessibility basics: every control has a name on every step", async () => {
  const page = await newPage();
  await loadSample(page);
  await startApplication(page, PLATFORM);
  const audit = async (label) => {
    const problems = await page.evaluate(() => {
      const out = [];
      for (const el of document.querySelectorAll("button, a[href], input:not([type=hidden]), textarea, select")) {
        if (el.closest("[aria-hidden=true]") || el.offsetParent === null) continue;
        const name = el.getAttribute("aria-label") || el.textContent?.trim() || el.getAttribute("title") || (el.id && document.querySelector(`label[for="${el.id}"]`)?.textContent) || el.closest("label")?.textContent?.trim() || el.getAttribute("placeholder");
        if (!name) out.push(el.outerHTML.slice(0, 80));
      }
      const h1 = document.querySelectorAll("h1").length;
      if (h1 !== 1) out.push(`expected exactly one h1, found ${h1}`);
      return out;
    });
    assert.deepEqual(problems, [], label);
  };
  await audit("job");
  await toMatches(page);
  await audit("matches");
  await toStory(page);
  await audit("story");
  await toResume(page);
  await audit("resume");
  await toReview(page);
  await audit("review");
});

test("review points to the biggest remaining gains, and contact details say they stay on the device", async () => {
  const page = await newPage();
  await loadSample(page);
  await startApplication(page, PLATFORM);
  await toMatches(page);
  await toStory(page);
  await toResume(page);
  await toReview(page);
  const panel = page.locator("section", { has: page.getByRole("heading", { name: "Where your score could still grow" }) });
  await panel.waitFor();
  assert.ok((await panel.locator("li").count()) >= 1);
  const action = panel.getByRole("button", { name: /Add an example|Edit experience/ }).first();
  const label = await action.innerText();
  await action.click();
  await page.getByRole("heading", { name: label.includes("example") ? "Build your story" : "Refine your resume" }).waitFor();

  await page.goto(`${BASE}/library/`);
  await page.getByText("Stored only in this browser.").waitFor();
  assert.ok(await page.getByText(/never sent to us/).isVisible());
});

test("dialogs keep keyboard focus inside and give it back when closed (ELV-10)", async () => {
  const page = await newPage();
  await page.goto(`${BASE}/library/`);
  const trigger = page.getByRole("button", { name: "Import a resume" });
  await trigger.click();
  const dialog = page.getByRole("dialog", { name: "Import your resume" });
  await dialog.waitFor();
  const insideDialog = () => page.evaluate(() => !!document.activeElement?.closest("[role=dialog]"));
  for (let i = 0; i < 12; i++) {
    await page.keyboard.press("Tab");
    assert.ok(await insideDialog(), `Tab ${i + 1} stayed in the dialog`);
  }
  for (let i = 0; i < 12; i++) {
    await page.keyboard.press("Shift+Tab");
    assert.ok(await insideDialog(), `Shift+Tab ${i + 1} stayed in the dialog`);
  }
  assert.ok(await page.evaluate(() => !!document.querySelector("header")?.closest("[inert]")), "the page behind is inert");

  await page.keyboard.press("Escape");
  await dialog.waitFor({ state: "detached" });
  assert.ok(await trigger.evaluate((el) => el === document.activeElement), "focus returns to the button that opened it");
  assert.equal(await page.evaluate(() => document.querySelectorAll("[inert]").length), 0, "nothing stays inert");

  await trigger.click();
  await dialog.getByRole("button", { name: "Close" }).click();
  await dialog.waitFor({ state: "detached" });
  assert.ok(await trigger.evaluate((el) => el === document.activeElement), "closing with the button also returns focus");
  assert.deepEqual(page.errors, []);
});

test("files too big to be a resume are refused with a reason, and the next file still reads (ELV-13)", async () => {
  const page = await newPage();
  await page.goto(`${BASE}/app/`);
  await page.getByRole("button", { name: "Import my resume" }).click();
  const input = page.getByLabel("Resume file");
  await input.setInputFiles({ name: "huge.txt", mimeType: "text/plain", buffer: Buffer.from("word ".repeat(60_000)) });
  await page.getByText(/far more text than a resume/).waitFor();
  await input.setInputFiles({ name: "resume.txt", mimeType: "text/plain", buffer: Buffer.from(RESUME_TEXT) });
  await page.getByText("Here's what we found.").waitFor();
  assert.equal(await page.getByText(/far more text than a resume/).count(), 0, "the old error is gone");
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


test("CJK print without a saved file leaves the application in draft (RE-06)", async () => {
  const page = await newPage();
  await page.addInitScript(() => {
    const append = Node.prototype.appendChild;
    Node.prototype.appendChild = function (node) {
      if (node instanceof HTMLIFrameElement && node.srcdoc) {
        node.addEventListener("load", () => {
          node.contentWindow.print = () => { window.printedResume = node.contentDocument.body.innerText; };
        }, { once: true });
      }
      return append.call(this, node);
    };
  });
  await loadSample(page);
  await page.goto(`${BASE}/library/`);
  await page.getByLabel("Full name").fill("李小龍");
  await startApplication(page, PLATFORM);
  await toMatches(page);
  await toStory(page);
  await toResume(page);
  await toReview(page);
  await page.getByRole("button", { name: "Download PDF" }).click();
  await page.getByText(/In the print dialog/).waitFor();
  assert.match(await page.evaluate(() => window.printedResume), /李小龍/);
  assert.equal(await page.getByLabel("Application status").inputValue(), "draft");
  assert.equal(await page.getByText("Saved versions").count(), 0);
});

test("home: explains short postings, keeps unsent text, catches duplicates and deletes drafts (UX-04, UX-05, UX-06, UX-12)", async () => {
  const page = await newPage();
  await page.goto(`${BASE}/app/`);
  const field = page.getByLabel("Job description");
  await field.fill("Senior engineer wanted");
  await page.getByRole("button", { name: "Read this job →" }).click();
  await page.getByText("That's 3 words. Paste the whole description, at least 15 words").waitFor();
  assert.match(page.url(), /\/app\/$/, "too little text doesn't start an application");

  // Unsent text survives a reload.
  await field.fill(PLATFORM);
  await page.reload();
  assert.equal(await field.inputValue(), PLATFORM);

  // Cmd/Ctrl+Enter submits.
  await field.press("Control+Enter");
  await page.waitForURL(/\/apply\/\?id=/);
  await page.goto(`${BASE}/app/`);
  assert.equal(await field.inputValue(), "", "the sent posting is cleared");

  // Pasting the same posting again offers the existing application.
  await field.fill(PLATFORM);
  await page.getByRole("button", { name: "Read this job →" }).click();
  await page.getByText("You already started an application for this posting").waitFor();
  await page.getByRole("button", { name: "Start a new copy" }).click();
  await page.waitForURL(/\/apply\/\?id=/);

  // The newest is the one to continue; the other is listed once and can be deleted.
  await page.goto(`${BASE}/app/`);
  await page.getByText("Other applications").waitFor();
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Delete Platform Engineer" }).click();
  await page.getByText("Other applications").waitFor({ state: "detached" });
  await page.getByText("Pick up where you left off").waitFor();
  assert.deepEqual(page.errors, []);
});

test("the app header fits a 320px screen (UX-09)", async () => {
  const page = await newPage({ width: 320, height: 640 });
  for (const path of ["/app/", "/applications/", "/library/"]) {
    await page.goto(`${BASE}${path}`);
    await page.getByRole("navigation").first().waitFor();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    assert.ok(overflow <= 1, `${path} overflows by ${overflow}px`);
  }
});

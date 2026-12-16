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

/** The fit number in the packet's side column. */
async function fit(page) {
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
  await page.getByText(/3 roles ·/).waitFor();
}

/** Paste a posting on the home screen and generate its packet. */
async function generate(page, posting) {
  await page.goto(`${BASE}/app/`);
  await page.getByLabel("Job description").fill(posting);
  await page.getByRole("button", { name: "Generate" }).click();
  await page.waitForURL(/\/packet\//);
  await page.getByRole("tab", { name: /Resume/ }).waitFor();
}

async function stage(page, name) {
  await page.getByRole("tab", { name: new RegExp(name) }).click();
  await page.getByRole("tabpanel").waitFor();
}

/** Download both PDFs from the side column; returns [resume, letter]. */
async function downloadPdfs(page) {
  const downloads = [];
  const both = new Promise((resolve) => {
    page.on("download", function on(d) {
      downloads.push(d);
      if (downloads.length === 2) {
        page.off("download", on);
        resolve();
      }
    });
  });
  await page.locator("aside").getByRole("button", { name: "Download PDFs" }).click();
  await both;
  return downloads;
}

test("landing page: the posting-to-resume picture draws its lines, and every header link lands", async () => {
  const page = await newPage();
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`${BASE}/`);
  await page.getByRole("heading", { level: 1, name: /Paste a job/ }).waitFor();
  // One line per requirement: four reach the resume, the missing one stops short.
  await page.locator("svg.demo-links path").nth(4).waitFor({ state: "attached" });
  assert.equal(await page.locator("svg.demo-links circle").count(), 4);
  await page.getByText("not added").waitFor();
  assert.match(await page.getByRole("figure", { name: /tailored resume/ }).textContent(), /Alex Rivera/);
  for (const id of ["how", "private", "hire-me"]) {
    assert.equal(await page.locator(`header a[href="/#${id}"]`).count(), 1, `header links to #${id}`);
    assert.equal(await page.locator(`#${id}`).count(), 1, `#${id} exists`);
  }
  await page.getByRole("link", { name: /Start an application/ }).first().click();
  await page.waitForURL(/\/app\/$/);
  // On a phone the picture stacks and draws no lines.
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto(`${BASE}/`);
  await page.getByText("5 shown · 4 partly · 1 missing").waitFor();
  assert.equal(await page.locator("svg.demo-links").count(), 0);
  assert.deepEqual(page.errors, []);
});

test("first-time user with an empty library is asked for experience first, then gets a packet from it", async () => {
  const page = await newPage();
  await page.goto(`${BASE}/app/`);
  await page.getByRole("heading", { name: "Your library is empty" }).waitFor();
  assert.equal(await page.getByText(/sample/i).count(), 0, "no sample data or sample buttons");
  await page.getByLabel("Job description").fill(PLATFORM);
  await page.getByRole("button", { name: "Generate" }).click();
  await page.getByRole("dialog", { name: "Import your resume" }).waitFor();
  await page.keyboard.press("Escape");
  await page.getByText(/Add your experience first/).waitFor();
  assert.match(page.url(), /\/app\/$/, "no packet without a library");
  assert.equal(await page.getByLabel("Job description").inputValue(), PLATFORM, "the posting stays");

  await page.getByRole("button", { name: "Add a role by hand" }).click();
  await page.getByLabel("Job title").fill("Systems Administrator");
  await page.getByLabel("Company").fill("Harbor Logistics");
  await page.getByLabel("Start", { exact: true }).fill("Feb 2019");
  await page.getByLabel("End", { exact: true }).fill("Present");
  await page.getByLabel(/One achievement per line/).fill("Automated server patching with Bash scripts across 120 Linux hosts\nCut deployment time by 70% by automating deployments with Jenkins");
  await page.getByRole("button", { name: "Add role" }).click();
  await page.getByText(/1 role ·/).waitFor();
  await page.getByRole("button", { name: "Generate" }).click();
  await page.waitForURL(/\/packet\//);
  await page.getByText("Automated server patching with Bash scripts across 120 Linux hosts").waitFor();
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
  await page.getByText(/2 roles ·/).waitFor();
  assert.ok(await page.getByText("4 lines").isVisible());
  await page.goto(`${BASE}/library/`);
  assert.equal(await page.getByLabel("Full name").inputValue(), "Jordan Lee");
  assert.ok(await page.getByText("Operations Analyst, Summit Freight").isVisible());
});

test("returning user: one paste gives a tailored packet that reads the posting and explains the fit", async () => {
  const page = await newPage();
  await loadSample(page);
  await generate(page, PLATFORM);
  await page.getByRole("heading", { level: 1, name: /Platform Engineer at Brightwave/ }).waitFor();
  // Resume stage first: the library's own lines, relevant ones included.
  await page.getByText("Introduced Docker-based CI pipelines, reducing release time from 2 days to 30 minutes.").waitFor();
  assert.ok((await fit(page)) > 0);

  await stage(page, "Posting");
  assert.ok(await page.getByText("Hands-on experience with Kubernetes and Terraform").first().isVisible());
  assert.ok(await page.getByText("4+", { exact: true }).isVisible(), "years asked");

  await stage(page, "Match");
  await page.getByText(/coverage \d+ \+ 0\.35 × keywords \d+/).first().waitFor();
  assert.ok(await page.getByText("Kubernetes (via Docker)").isVisible(), "related skills say what bridges them");
  assert.ok(await page.getByText(/^Shown · [1-9]/).first().isVisible());
  assert.ok(await page.getByText(/Never invented/).isVisible());

  await stage(page, "Letter");
  const letter = await page.getByRole("tabpanel").innerText();
  assert.match(letter, /Platform Engineer/);
  assert.match(letter, /Alex Rivera/);
  assert.deepEqual(page.errors, []);
});

test("role with very few matches stays honest and never blocks the user", async () => {
  const page = await newPage();
  await loadSample(page);
  await generate(page, NURSE);
  await stage(page, "Match");
  assert.ok(await page.getByText(/^Missing · [1-9]/).first().isVisible(), "gaps are listed, not papered over");
  assert.ok(await page.locator("aside").getByRole("button", { name: "Download PDFs" }).isEnabled(), "sending is available at any score");
  await stage(page, "Resume");
  assert.equal(await page.getByText(/ICU|intensive care/i).count(), 0, "nothing is invented to fit");
});

test("sending offers to save; saving freezes exactly what was sent", async () => {
  const page = await newPage();
  await loadSample(page);
  await generate(page, PLATFORM);
  const [resumePdf, letterPdf] = await downloadPdfs(page);
  assert.match(resumePdf.suggestedFilename(), /\.pdf$/);
  assert.match(letterPdf.suggestedFilename(), /cover-letter\.pdf$/);
  for (const d of [resumePdf, letterPdf]) assert.equal(readFileSync(await d.path()).subarray(0, 5).toString(), "%PDF-");

  const offer = page.getByRole("region", { name: "Save this application" });
  await offer.waitFor();
  await offer.getByRole("button", { name: "Save as applied" }).click();
  await page.waitForURL(/\/packet\/\?id=/);
  await page.getByText(/Sent just now · frozen as it left/).waitFor();
  assert.equal(await page.getByLabel("Application status").inputValue(), "applied");
  const sentFit = await fit(page);

  // Changing the library later doesn't change what was sent.
  await page.goto(`${BASE}/library/`);
  const lines = page.getByLabel("Achievement", { exact: true });
  await lines.first().waitFor();
  const i = (await lines.evaluateAll((els) => els.map((e) => e.value))).findIndex((v) => v.startsWith("Introduced Docker-based CI pipelines"));
  assert.ok(i >= 0, "the sent line is in the library");
  const line = lines.nth(i);
  await line.fill("Rewrote the deploy scripts.");
  await line.blur();
  await page.goto(`${BASE}/applications/`);
  await page.getByRole("link", { name: /Platform Engineer/ }).first().click();
  await page.waitForURL(/\/packet\/\?id=/);
  await page.getByText("Introduced Docker-based CI pipelines, reducing release time from 2 days to 30 minutes.").waitFor();
  assert.equal(await fit(page), sentFit);
  assert.equal(await page.getByRole("region", { name: "Save this application" }).count(), 0);

  // Word too, and the scanner reads both formats.
  const [docx] = await Promise.all([page.waitForEvent("download"), page.locator("aside").getByRole("button", { name: "Word", exact: true }).click()]);
  assert.match(docx.suggestedFilename(), /\.docx$/);
  for (const [download, mimeType] of [
    [resumePdf, "application/pdf"],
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

test("Not now saves nothing; Save, not sent yet keeps it as saved", async () => {
  const page = await newPage();
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await loadSample(page);
  await generate(page, PLATFORM);
  await page.locator("aside").getByRole("button", { name: "Copy letter" }).click();
  const offer = page.getByRole("region", { name: "Save this application" });
  await offer.waitFor();
  assert.match(await page.evaluate(() => navigator.clipboard.readText()), /Platform Engineer/);
  await offer.getByRole("button", { name: "Not now" }).click();
  await offer.waitFor({ state: "detached" });
  await page.goto(`${BASE}/applications/`);
  await page.getByText(/No applications yet/i).waitFor();

  await page.goBack();
  await page.getByRole("tab", { name: /Resume/ }).waitFor();
  await page.locator("aside").getByRole("button", { name: "Copy resume" }).click();
  await offer.getByRole("button", { name: "Save, not sent yet" }).click();
  await page.waitForURL(/\?id=/);
  assert.equal(await page.getByLabel("Application status").inputValue(), "saved");
  await page.getByText(/Saved just now · frozen/).waitFor();
});

test("the resume is the editor: tap a line to remove, add back, reword, hide a role, undo, and the score follows (M4)", async () => {
  const page = await newPage();
  await loadSample(page);
  await generate(page, PLATFORM);
  const panel = page.getByRole("group", { name: "Options for this line" });
  const doc = page.getByRole("tabpanel");
  const MENTOR = "Mentored 4 junior engineers through code reviews and pairing sessions.";
  const SCHEMA = "Designed a PostgreSQL reporting schema that replaced nightly CSV exports for 300+ customers.";

  // Remove a line, then add it back from the same role's unused lines.
  await doc.getByRole("button", { name: MENTOR }).click();
  await panel.waitFor();
  await panel.getByRole("button", { name: "Remove" }).click();
  await page.getByText(/^Removed “Mentored 4 junior/).waitFor();
  assert.equal(await doc.getByRole("button", { name: MENTOR }).count(), 0);
  await doc.getByRole("button", { name: /^\+ Add a line \(1 more/ }).click();
  await page.getByRole("group", { name: "Add a line" }).getByRole("button", { name: new RegExp(MENTOR.slice(0, 30)) }).click();
  await doc.getByRole("button", { name: MENTOR }).waitFor();

  // Reword a line for this job only.
  await doc.getByRole("button", { name: SCHEMA }).click();
  await panel.getByRole("button", { name: "Edit wording" }).click();
  await page.getByLabel("Your wording").fill("Designed a PostgreSQL schema that 300+ customers report from.");
  await page.getByRole("button", { name: "Save wording" }).click();
  await doc.getByRole("button", { name: "Designed a PostgreSQL schema that 300+ customers report from." }).waitFor();

  // Undo, with the button and with the keyboard.
  await page.getByRole("button", { name: "Undo: Reworded a line" }).click();
  await doc.getByRole("button", { name: SCHEMA }).waitFor();
  await page.keyboard.press("Control+z");
  await page.getByText(/^Undid: Added/).waitFor();
  assert.equal(await doc.getByRole("button", { name: MENTOR }).count(), 0);

  // Hiding the most relevant role lowers the fit; showing it again restores it.
  const before = await fit(page);
  await doc.getByRole("button", { name: "Hide Senior Software Engineer at Northwind Analytics" }).click();
  await page.getByText("Not on this resume:").waitFor();
  const hidden = await fit(page);
  assert.ok(hidden < before, `fit drops when the role is hidden (${before} → ${hidden})`);
  assert.ok(await page.locator("aside").getByText(new RegExp(`^${hidden - before}$`)).isVisible(), "the change is shown next to the fit");
  await doc.getByRole("button", { name: "Show Senior Software Engineer, Northwind Analytics" }).click();
  assert.equal(await fit(page), before);

  // Edits survive a reload of the tab.
  await doc.getByRole("button", { name: SCHEMA }).click();
  await panel.getByRole("button", { name: "Move up" }).click();
  await page.reload();
  await page.getByRole("tab", { name: /Resume/ }).waitFor();
  const lines = await doc.locator("li > button").allInnerTexts();
  assert.equal(lines[0], SCHEMA, "the moved line is first after a reload");
  assert.ok(!lines.includes(MENTOR), "the removed line stays removed");

  // The letter edits the same way.
  await stage(page, "Letter");
  await doc.getByRole("button", { name: /^I'm applying for the Platform Engineer/ }).click();
  await page.getByRole("group", { name: "Options for this paragraph" }).getByRole("button", { name: "Edit wording" }).click();
  await page.getByLabel("Your wording").fill("I'd like to join Brightwave as its Platform Engineer.");
  await page.getByRole("button", { name: "Save wording" }).click();

  // What's sent is the edited packet.
  await downloadPdfs(page);
  await page.getByRole("button", { name: "Save as applied" }).click();
  await page.waitForURL(/\?id=/);
  await stage(page, "Resume");
  assert.equal(await doc.getByText(MENTOR).count(), 0);
  await stage(page, "Letter");
  await doc.getByText("I'd like to join Brightwave as its Platform Engineer.").waitFor();
  assert.deepEqual(page.errors, []);
});

test("an unsent saved application keeps its letter edits after a reload (M4-01)", async () => {
  const page = await newPage();
  const now = Date.now();
  const unsent = {
    id: "unsent-1", createdAt: now, updatedAt: now, status: "saved", statusLog: [{ status: "saved", at: now }],
    step: "review", furthest: "review", job: { title: "", company: "", url: "", posting: PLATFORM },
    ignored: [], confirmed: {}, rejected: [], skipped: [], draft: null, section: "summary", reviewed: [], baseline: null, history: [], versions: [],
  };
  await page.goto(`${BASE}/library/`);
  page.once("dialog", (d) => d.accept());
  const backup = JSON.stringify({ app: "eleve", version: 3, library: sampleLibrary(), applications: [unsent] });
  await page.getByLabel("Backup file").setInputFiles({ name: "backup.json", mimeType: "application/json", buffer: Buffer.from(backup) });
  await page.getByText(/Restored your career library/).waitFor();
  await page.goto(`${BASE}/packet/?id=unsent-1`);
  await page.getByRole("tab", { name: /Resume/ }).waitFor();
  await stage(page, "Letter");
  const doc = page.getByRole("tabpanel");
  await doc.getByRole("button", { name: /^I'm applying for the Platform Engineer/ }).click();
  await page.getByRole("group", { name: "Options for this paragraph" }).getByRole("button", { name: "Edit wording" }).click();
  await page.getByLabel("Your wording").fill("I'd like to join Brightwave as its Platform Engineer.");
  await page.getByRole("button", { name: "Save wording" }).click();
  await doc.getByText("I'd like to join Brightwave as its Platform Engineer.").waitFor();
  await page.waitForTimeout(400);
  await page.reload();
  await page.getByRole("tab", { name: /Resume/ }).waitFor();
  await stage(page, "Letter");
  await page.getByRole("tabpanel").getByText("I'd like to join Brightwave as its Platform Engineer.").waitFor();
  assert.deepEqual(page.errors, []);
});

test("setup checklist, letter paragraphs and other wordings flow from the library into packets (M5)", async () => {
  const page = await newPage();
  await page.goto(`${BASE}/app/`);
  await page.getByRole("button", { name: "Import my resume" }).click();
  await page.getByRole("tab", { name: "Paste text" }).click();
  await page.getByLabel("Resume text").fill(RESUME_TEXT);
  await page.getByRole("button", { name: "Read my resume" }).click();
  await page.getByRole("button", { name: "Add to my career library" }).click();

  // The checklist reads the library: experience and contact are done, the rest are suggestions.
  const setup = page.getByRole("region", { name: "Set up your library" });
  await setup.waitFor();
  await setup.getByText("2 of 5 done").waitFor();
  assert.ok(await setup.getByText("Done: Add your experience").count());
  assert.ok(await setup.getByText(/Optional: Write a letter opening and closing/).count());

  // Write the letter paragraphs in the library.
  await page.goto(`${BASE}/library/#letter`);
  await page.getByLabel("New opening paragraph").fill("I'd like to bring my reporting work to {company} as its {role}.");
  await page.getByRole("button", { name: "Add opening" }).click();
  await page.getByLabel("New closing paragraph").fill("Thanks for reading. I'd be glad to talk.");
  await page.getByRole("button", { name: "Add closing" }).click();
  await page.getByLabel("Opening paragraph", { exact: true }).waitFor();

  // Another wording of a line, kept with the line.
  await page.getByRole("button", { name: "+ Another wording" }).first().click();
  await page.getByLabel("New wording of this line").fill("Gave 40 managers a weekly Power BI view of on-time delivery");
  await page.getByRole("button", { name: "Add wording" }).click();
  await page.getByLabel("Other wording", { exact: true }).waitFor();

  // In-app navigation, as a person would: the library's last write has time to land.
  await page.locator("header").getByRole("link", { name: "New", exact: true }).click();
  await setup.getByText("3 of 5 done").waitFor();
  await setup.getByRole("button", { name: "Hide this list" }).click();
  await setup.waitFor({ state: "detached" });
  await page.reload();
  await page.getByLabel("Job description").waitFor();
  assert.equal(await setup.count(), 0, "a hidden checklist stays hidden");

  const posting = `Reporting Analyst\nNorthwind Logistics\n\nRequirements\n- Build dashboards in Power BI for operations managers\n- Automate recurring Excel reporting\n- Strong SQL skills\n- Clear communication with stakeholders`;
  await generate(page, posting);
  await stage(page, "Letter");
  const doc = page.getByRole("tabpanel");
  await doc.getByRole("button", { name: "I'd like to bring my reporting work to Northwind Logistics as its Reporting Analyst." }).waitFor();
  await doc.getByRole("button", { name: "Thanks for reading. I'd be glad to talk." }).waitFor();

  // The other wording is offered for its line, and swapping keeps one wording of the fact on the resume.
  await stage(page, "Resume");
  const DASH = "Built weekly Power BI dashboards used by 40 managers to track on-time delivery";
  await doc.getByRole("button", { name: DASH }).click();
  const panel = page.getByRole("group", { name: "Options for this line" });
  await panel.getByRole("button", { name: /Gave 40 managers a weekly Power BI view/ }).click();
  await doc.getByRole("button", { name: "Gave 40 managers a weekly Power BI view of on-time delivery" }).waitFor();
  assert.equal(await doc.getByRole("button", { name: DASH }).count(), 0);

  // A new wording written in the packet can be kept in the library.
  const REPORT = "Reduced month-end reporting time from 3 days to 4 hours by automating Excel workflows";
  await doc.getByRole("button", { name: REPORT }).click();
  await panel.getByRole("button", { name: "Edit wording" }).click();
  await page.getByLabel("Your wording").fill("Automated month-end Excel reporting, from 3 days to 4 hours");
  await page.getByLabel("Also keep this wording in my library").check();
  await page.getByRole("button", { name: "Save wording" }).click();
  await page.getByText("Kept in your library as another wording of that line.").waitFor();
  await page.locator("header").getByRole("link", { name: "Library", exact: true }).click();
  await page.getByLabel("Other wording", { exact: true }).first().waitFor();
  const wordings = await page.getByLabel("Other wording", { exact: true }).evaluateAll((els) => els.map((e) => e.value));
  assert.ok(wordings.includes("Automated month-end Excel reporting, from 3 days to 4 hours"));
  assert.deepEqual(page.errors, []);
});

test("history: notes, a status board, search, a timeline and delete (M6)", async () => {
  const page = await newPage();
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await loadSample(page);
  await generate(page, PLATFORM);
  await page.locator("aside").getByRole("button", { name: "Copy letter" }).click();
  await page.getByRole("region", { name: "Save this application" }).getByRole("button", { name: "Save as applied" }).click();
  await page.waitForURL(/\/packet\/\?id=/);

  const history = page.getByRole("region", { name: "Notes and history" });
  await history.getByLabel("Notes").fill("Recruiter is Dana. Call back Tuesday.");
  assert.ok(await history.getByText("Packet copied").isVisible());
  assert.ok(await history.getByText("Marked Applied").isVisible());

  await page.locator("header").getByRole("link", { name: "Applications", exact: true }).click();
  await page.waitForURL(/\/applications\/$/);
  const applied = page.getByRole("region", { name: /^Applied/ });
  await applied.getByRole("link", { name: /Platform Engineer/ }).waitFor();
  assert.ok(await applied.getByText("Recruiter is Dana. Call back Tuesday.").isVisible(), "notes show on the card");
  assert.ok(await page.getByText("1 active").isVisible());

  await page.getByLabel("Status of Platform Engineer at Brightwave").selectOption("interviewing");
  await page.getByRole("region", { name: /^Interviewing/ }).getByRole("link", { name: /Platform Engineer/ }).waitFor();
  assert.equal(await applied.getByRole("link").count(), 0);

  const search = page.getByLabel("Search applications");
  await search.fill("nothing like this");
  await page.getByText(/Nothing matches/).waitFor();
  await search.fill("dana");
  await page.getByRole("link", { name: /Platform Engineer/ }).waitFor();
  await page.getByRole("group", { name: "Filter by status" }).getByRole("button", { name: /^Offer/ }).click();
  await page.getByText(/Nothing with this status matches your search/).waitFor();
  await page.getByRole("group", { name: "Filter by status" }).getByRole("button", { name: /^Interviewing/ }).click();
  await page.getByRole("link", { name: /Platform Engineer/ }).click();

  await page.waitForURL(/\/packet\/\?id=/);
  await history.getByText("Marked Interviewing").waitFor();
  assert.equal(await history.getByLabel("Notes").inputValue(), "Recruiter is Dana. Call back Tuesday.");
  const labels = await history.locator("ol li").allInnerTexts();
  assert.deepEqual(labels.map((l) => l.split(" · ")[0]), ["Started", "Packet copied", "Marked Applied", "Marked Interviewing"]);

  page.once("dialog", (d) => d.accept());
  await history.getByRole("button", { name: "Delete this application" }).click();
  await page.waitForURL(/\/applications\/$/);
  await page.getByText(/No applications yet/i).waitFor();
  assert.deepEqual(page.errors, []);
});

test("device: a shared posting fills the home screen, and the manifest offers sharing and files (M7)", async () => {
  const page = await newPage();
  await loadSample(page);
  const q = new URLSearchParams({ title: "Platform Engineer at Brightwave", text: `${PLATFORM}\nhttps://jobs.example.com/brightwave/42`, url: "" });
  await page.goto(`${BASE}/app/?${q}`);
  await page.getByRole("status").getByText(/Shared from another app/).waitFor();
  const posting = await page.getByLabel("Job description").inputValue();
  assert.match(posting, /Platform Engineer/);
  assert.ok(!posting.includes("https://"), "the link isn't part of the posting");
  assert.equal(await page.getByLabel("Link, for reference").inputValue(), "https://jobs.example.com/brightwave/42");
  assert.equal(new URL(page.url()).search, "", "the shared text is taken out of the address");

  await page.goto(`${BASE}/app/?url=${encodeURIComponent("https://jobs.example.com/7")}`);
  await page.getByText(/Only a link came through/).waitFor();
  assert.equal(await page.getByLabel("Job description").inputValue(), "", "the previous posting isn't paired with the new link (M7-02)");
  assert.equal(await page.getByLabel("Link, for reference").inputValue(), "https://jobs.example.com/7");

  const manifest = await (await page.request.get(`${BASE}/manifest.webmanifest`)).json();
  assert.equal(manifest.share_target.action, "./app/");
  assert.deepEqual(Object.keys(manifest.file_handlers[0].accept).sort(), ["application/pdf", "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "text/plain"]);
  assert.deepEqual(page.errors, []);
});

test("data: storage protection is explained, and a copy taken before a restore can be put back (M7)", async () => {
  const page = await newPage();
  await loadSample(page);
  await page.locator("header").getByRole("link", { name: "Library", exact: true }).click();
  await page.getByText(/^(Protected|Not protected yet|Protection unknown)\.$/).waitFor();
  await page.getByText("No copies yet.").waitFor();

  page.once("dialog", (d) => d.accept());
  const backup = JSON.stringify({ app: "eleve", version: 3, library: { version: 2, profile: { name: "" }, roles: [], skills: ["Zig"] }, applications: [] });
  await page.getByLabel("Backup file").setInputFiles({ name: "backup.json", mimeType: "application/json", buffer: Buffer.from(backup) });
  await page.getByText(/Restored your career library/).waitFor();
  await page.getByRole("button", { name: "Remove Zig" }).waitFor();
  await page.getByText("Before restoring a backup").waitFor();

  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: /^Restore the copy from/ }).click();
  await page.getByText(/Restored\. Your previous data is kept as a copy/).waitFor();
  await page.getByRole("button", { name: "Remove Zig" }).waitFor({ state: "detached" });
  await page.getByText("Before restoring a backup").nth(1).waitFor(); // what was there before the undo is kept too
  assert.equal(await page.getByLabel("Full name").inputValue(), "Alex Rivera");
  assert.deepEqual(page.errors, []);
});

test("a new visitor starts empty, and Start fresh erases everything after asking", async () => {
  const page = await newPage();
  await loadSample(page);
  await generate(page, PLATFORM);
  await downloadPdfs(page);
  await page.getByRole("button", { name: "Save as applied" }).click();
  await page.waitForURL(/\?id=/);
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
  assert.ok(await page.getByText(/1 role ·/).isVisible());
  assert.ok(await page.getByText("3 lines").isVisible());
  for (const old of ["edit", "apply"]) {
    await page.goto(`${BASE}/${old}/?id=tailored1`);
    await page.waitForURL(/\/packet\/\?id=tailored1/);
    await page.getByRole("heading", { level: 1, name: /Platform Engineer at Brightwave/ }).waitFor();
  }
  await page.getByText("Built the billing service in Node.js").waitFor();
});

for (const width of [375, 320])
test(`phone layout at ${width}px: no horizontal scrolling or clipped content on the main screens`, async () => {
  const page = await newPage({ width, height: 812 });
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
  await check("home");
  await generate(page, PLATFORM);
  for (const s of ["Posting", "Match", "Resume", "Letter", "Send"]) {
    await stage(page, s);
    await check(s);
  }
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.locator("aside").getByRole("button", { name: "Copy letter" }).click();
  await page.getByRole("region", { name: "Save this application" }).getByRole("button", { name: "Save as applied" }).click();
  await page.waitForURL(/\?id=/);
  await check("saved packet");
  await page.goto(`${BASE}/applications/`);
  await page.getByRole("link", { name: /Platform Engineer/ }).first().waitFor();
  await check("applications");
  await page.goto(`${BASE}/library/`);
  await check("library");
});

test("packet stages work from the keyboard: arrows, Home and End (M8)", async () => {
  const page = await newPage();
  await loadSample(page);
  await generate(page, PLATFORM);
  const tab = (name) => page.getByRole("tab", { name: new RegExp(name) });
  await tab("Resume").focus();
  await page.keyboard.press("ArrowDown");
  assert.equal(await tab("Letter").getAttribute("aria-selected"), "true");
  assert.equal(await page.evaluate(() => document.activeElement?.id), "tab-letter");
  await page.keyboard.press("End");
  assert.equal(await tab("Send").getAttribute("aria-selected"), "true");
  await page.keyboard.press("ArrowRight");
  assert.equal(await tab("Posting").getAttribute("aria-selected"), "true", "wraps around");
  await page.keyboard.press("Tab");
  assert.notEqual(await page.evaluate(() => document.activeElement?.getAttribute("role")), "tab", "Tab leaves the tab list");
});

const AXE = readFileSync(require.resolve("axe-core/axe.min.js"), "utf8");

/** Serious or critical problems axe finds on the page as it is now. */
async function axeProblems(page, label) {
  await page.waitForTimeout(400); // let entrance animations settle so colors are final
  await page.addScriptTag({ content: AXE });
  const found = await page.evaluate(async () =>
    (await window.axe.run(document, { resultTypes: ["violations"] })).violations
      .filter((v) => v.impact === "serious" || v.impact === "critical" || v.id === "heading-order")
      .map((v) => `${v.id}: ${v.nodes.slice(0, 2).map((n) => n.target.join(" ")).join(", ")}`),
  );
  return found.map((f) => `${label} · ${f}`);
}

for (const colorScheme of ["light", "dark"])
test(`axe finds no serious problems on the app's screens, ${colorScheme} theme (M8)`, async () => {
  const page = await newPage({ width: 1280, height: 900 });
  await page.emulateMedia({ colorScheme });
  const problems = [];
  await loadSample(page);
  problems.push(...(await axeProblems(page, "home")));
  await generate(page, PLATFORM);
  for (const s of ["Posting", "Match", "Resume", "Letter", "Send"]) {
    await stage(page, s);
    problems.push(...(await axeProblems(page, s)));
  }
  await stage(page, "Resume");
  await page.locator("[id^=trigger-b-]").first().click();
  await page.getByRole("group", { name: "Options for this line" }).waitFor();
  problems.push(...(await axeProblems(page, "line panel")));
  // An edit shows the score change; copying offers to save; saving shows notes and history (M8-01).
  await page.getByRole("group", { name: "Options for this line" }).getByRole("button", { name: "Remove" }).click();
  await page.getByText(/^Removed /).waitFor();
  problems.push(...(await axeProblems(page, "score change")));
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.locator("aside").getByRole("button", { name: "Copy letter" }).click();
  const offer = page.getByRole("region", { name: "Save this application" });
  await offer.waitFor();
  problems.push(...(await axeProblems(page, "save offer")));
  await offer.getByRole("button", { name: "Save as applied" }).click();
  await page.waitForURL(/\/packet\/\?id=/);
  await page.getByRole("region", { name: "Notes and history" }).waitFor();
  problems.push(...(await axeProblems(page, "saved packet")));
  await page.goto(`${BASE}/applications/`);
  await page.getByText("Platform Engineer").first().waitFor();
  problems.push(...(await axeProblems(page, "applications board")));
  await page.goto(`${BASE}/library/`);
  await page.getByLabel("Full name").waitFor();
  problems.push(...(await axeProblems(page, "library")));
  await page.getByRole("button", { name: "Import a resume" }).click();
  await page.getByRole("dialog").waitFor();
  problems.push(...(await axeProblems(page, "import dialog")));
  for (const path of ["/applications/", "/", "/scan/", "/privacy/"]) {
    await page.goto(`${BASE}${path}`);
    problems.push(...(await axeProblems(page, path)));
  }
  assert.deepEqual(problems, []);
});

test("accessibility basics: every control has a name on every stage", async () => {
  const page = await newPage();
  await loadSample(page);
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
  await audit("home");
  await generate(page, PLATFORM);
  for (const s of ["Posting", "Match", "Resume", "Letter", "Send"]) {
    await stage(page, s);
    await audit(s);
  }
  await stage(page, "Resume");
  await page.getByRole("tabpanel").locator("li > button").first().click();
  await page.getByRole("group", { name: "Options for this line" }).waitFor();
  await audit("line options");
  // The stage tabs are a real tablist.
  assert.equal(await page.getByRole("tab", { selected: true }).count(), 1);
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


test("CJK print without a saved file offers no save (RE-06)", async () => {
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
  await page.getByLabel("Full name").blur();
  await generate(page, PLATFORM);
  const download = page.waitForEvent("download");
  await page.locator("aside").getByRole("button", { name: "Download PDFs" }).click();
  await page.getByText(/In the print dialog/).waitFor();
  // The letter isn't sent as a garbled PDF; it comes as a Word file that keeps the name (M3-01).
  assert.match((await download).suggestedFilename(), /cover-letter\.docx$/);
  assert.match(await page.evaluate(() => window.printedResume), /李小龍/);
  await page.waitForTimeout(300);
  assert.equal(await page.getByRole("region", { name: "Save this application" }).count(), 0);
});

test("home: explains short postings, keeps unsent text, catches duplicates (UX-04, UX-05, UX-06)", async () => {
  const page = await newPage();
  await loadSample(page);
  const field = page.getByLabel("Job description");
  await field.fill("Senior engineer wanted");
  await page.getByRole("button", { name: "Generate" }).click();
  await page.getByText("That's 3 words. Paste the whole description, at least 15 words").waitFor();
  assert.match(page.url(), /\/app\/$/, "too little text doesn't start a packet");

  // Unsent text survives a reload.
  await field.fill(PLATFORM);
  await page.reload();
  assert.equal(await field.inputValue(), PLATFORM);

  // Cmd/Ctrl+Enter submits; the link is kept for reference.
  await page.getByLabel(/Link, for reference/).fill("example.com/jobs/42");
  await field.press("Control+Enter");
  await page.waitForURL(/\/packet\//);
  await stage(page, "Posting");
  assert.ok(await page.getByRole("link", { name: "example.com/jobs/42" }).isVisible());
  await downloadPdfs(page);
  await page.getByRole("button", { name: "Save as applied" }).click();
  await page.waitForURL(/\?id=/);
  const id = new URL(page.url()).searchParams.get("id");

  await page.goto(`${BASE}/app/`);
  assert.equal(await field.inputValue(), "", "a saved packet's posting is cleared");

  // Pasting the same posting again offers the existing application.
  await field.fill(PLATFORM);
  await page.getByRole("button", { name: "Generate" }).click();
  await page.getByText(/You already have this posting/).waitFor();
  await page.getByRole("link", { name: "Open it" }).click();
  await page.waitForURL(new RegExp(`/packet/\\?id=${id}`));
  assert.deepEqual(page.errors, []);
});

test("the app header fits a 320px screen (UX-09)", async () => {
  const page = await newPage({ width: 320, height: 640 });
  for (const path of ["/app/", "/applications/", "/library/", "/apply/?id=missing"]) {
    await page.goto(`${BASE}${path}`);
    await page.getByRole("navigation").first().waitFor();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    assert.ok(overflow <= 1, `${path} overflows by ${overflow}px`);
  }
});

import { test } from "node:test";
import assert from "node:assert/strict";
import { degreeLevel, guessCompany, parseJob, yearsIn, type JobProfile, type Requirement } from "../src/lib/engine/job.ts";
import { matchCareer, matchRequirement } from "../src/lib/engine/match.ts";
import { scoreResume } from "../src/lib/engine/score.ts";
import { emptyLibrary, mergeLibraries, newCredential, newProject, newRole, sameRole, type CareerLibrary } from "../src/lib/engine/career.ts";
import { createApplication, draftToResume } from "../src/lib/engine/application.ts";
import { rejectEvidence, startResume, syncDraft } from "../src/lib/engine/flow.ts";
import { backupProblem, readBackup, restoreMessage } from "../src/lib/engine/backup.ts";
import { sampleLibrary } from "../src/lib/engine/samples.ts";
import { normalizeResume } from "../src/lib/resume.ts";

const NOW = new Date(Date.UTC(2026, 11, 1));
const roundTrip = <T>(v: T): unknown => JSON.parse(JSON.stringify(v));

// --- ELV-14: job parser ------------------------------------------------------

test("a plain requirement line inside a section is a requirement, not a heading", () => {
  const job = parseJob("Data Engineer\n\nRequirements\nAWS experience required\nBachelor's degree required\nPython\n\nNice to have\nExperience with Airflow\n");
  const texts = job.requirements.map((r) => r.text);
  assert.ok(texts.includes("AWS experience required"), texts.join(" | "));
  assert.ok(texts.includes("Bachelor's degree required"), texts.join(" | "));
  assert.equal(job.requirements.find((r) => r.text === "Experience with Airflow")?.kind, "preferred", "the next heading still switches section");
});

test("benefits under a heading the parser knows stay out of the requirements", () => {
  const job = parseJob("Engineer\n\nRequirements\n- 3+ years of Go\n\nWhat we offer\n- Free lunch and a gym membership\n\nPERKS AND MORE\n- Unlimited holidays for everyone\n");
  assert.deepEqual(job.requirements.map((r) => r.text), ["3+ years of Go"]);
});

test("years are read as a bounded number, including fractions and ranges", () => {
  assert.equal(yearsIn("2.5 years of Kubernetes experience"), 2.5);
  assert.equal(yearsIn("1½ years in support"), 1.5);
  assert.equal(yearsIn("3-5 years of Python"), 3);
  assert.equal(yearsIn("3 to 5 yrs"), 3);
  assert.equal(yearsIn("5+ years"), 5);
  assert.equal(yearsIn("version 2.5 of the API"), undefined);
  assert.equal(yearsIn("over 100 years of history"), undefined);
  assert.equal(parseJob("Role\n\nRequirements\n- 2.5 years of Kubernetes experience\n").requirements[0].years, 2.5);
});

test("long paragraphs inside a section are split into sentences", () => {
  const para =
    "You will design and run our data platform on AWS with Terraform and Kubernetes, working closely with analysts. You have shipped production Python services and are comfortable owning them on call. You care about testing and documentation and enjoy mentoring others on the team.";
  const job = parseJob(`Role\n\nRequirements\n${para}\n`);
  assert.ok(job.requirements.length >= 2, String(job.requirements.length));
});

// --- ELV-05: requirement satisfaction ----------------------------------------

function oneRoleLibrary(): CareerLibrary {
  const lib = emptyLibrary();
  lib.roles.push(newRole({ company: "Acme", title: "Platform Engineer", start: "Jan 2025", end: "Jan 2026" }, ["Ran Kubernetes clusters for one year"]));
  lib.roles.push(newRole({ company: "Shop", title: "Cashier", start: "2015", end: "2024" }, ["Handled the till and opening up"]));
  lib.credentials.push(newCredential("education", "Bachelor of Economics", "State University", "2014"));
  return lib;
}

const req = (text: string): Requirement => parseJob(`Role\n\nRequirements\n- ${text}\n`).requirements[0];

test("unrelated years don't satisfy years of a specific skill", () => {
  const m = matchRequirement(req("5 years of experience with Kubernetes"), oneRoleLibrary(), { now: NOW });
  assert.equal(m.coverage, "partial");
  assert.match(m.summary, /about 1 years?|1 years/);
});

test("enough years with the skill is strong", () => {
  const lib = oneRoleLibrary();
  lib.roles[0].start = "2019";
  const m = matchRequirement(req("5 years of experience with Kubernetes"), lib, { now: NOW });
  assert.equal(m.coverage, "strong");
});

test("a stated duration in an example counts for that skill", () => {
  const lib = oneRoleLibrary();
  lib.roles[0].achievements[0].text = "Ran Kubernetes in production for 6 years across two companies";
  assert.equal(matchRequirement(req("5 years of experience with Kubernetes"), lib, { now: NOW }).coverage, "strong");
});

test("the right subject at a lower degree level is partial, not strong", () => {
  const m = matchRequirement(req("PhD in Economics"), oneRoleLibrary(), { now: NOW });
  assert.equal(m.coverage, "partial");
  assert.ok(!m.evidence.some((e) => e.kind === "credential" && e.strength === "exact"));
  assert.match(m.evidence.find((e) => e.kind === "credential")!.reason, /doctorate/);
});

test("the lowest level a posting names is the bar", () => {
  assert.equal(degreeLevel("Bachelor's or Master's in CS", "lowest"), 2);
  assert.equal(degreeLevel("BSc, MSc"), 3);
  assert.equal(matchRequirement(req("Bachelor's or Master's degree in Economics"), oneRoleLibrary(), { now: NOW }).coverage, "strong");
});

function resumeWith(years: [string, string], bullet: string, degree = "Bachelor of Economics") {
  return normalizeResume({
    basics: { name: "A", email: "a@example.com", summary: "" },
    experience: [{ id: "e1", company: "Acme", role: "Platform Engineer", start: years[0], end: years[1], bullets: [bullet] }],
    education: [{ id: "ed", school: "State", degree, year: "2014" }],
  } as never);
}
const jobOf = (text: string): JobProfile => parseJob(`Role\n\nRequirements\n- ${text}\n`);

test("review scoring doesn't give full credit for a skill held too briefly", () => {
  const s = scoreResume(resumeWith(["Jan 2025", "Jan 2026"], "Ran Kubernetes clusters for one year"), jobOf("5 years of experience with Kubernetes"));
  assert.equal(s.requirements[0].status, "related");
  assert.ok(s.requirements[0].credit <= 0.5);
  const ok = scoreResume(resumeWith(["2018", "Jan 2026"], "Ran Kubernetes clusters"), jobOf("5 years of experience with Kubernetes"));
  assert.equal(ok.requirements[0].status, "shown");
});

test("review scoring caps a degree below the level asked for", () => {
  const s = scoreResume(resumeWith(["2018", "2026"], "Built models"), jobOf("PhD in Economics"));
  assert.ok(s.requirements[0].credit <= 0.5, JSON.stringify(s.requirements[0]));
});

// --- ELV-06: separate stints -------------------------------------------------

test("a rehire years later stays a separate role", () => {
  const a = emptyLibrary();
  a.roles.push(newRole({ company: "Acme", title: "Engineer", start: "2011", end: "2012" }, ["Built the first billing system"]));
  const b = emptyLibrary();
  b.roles.push(newRole({ company: "Acme", title: "Engineer", start: "2021", end: "2023" }, ["Led the payments rewrite"]));
  const { library } = mergeLibraries(a, b);
  assert.equal(library.roles.length, 2);
  const later = library.roles.find((r) => r.start === "2021")!;
  assert.deepEqual(later.achievements.map((x) => x.text), ["Led the payments rewrite"]);
});

test("re-importing the same role merges it, and promotions over different years don't", () => {
  assert.ok(sameRole({ company: "Acme", title: "Engineer", start: "2021", end: "2023" }, { company: "acme", title: "Engineer", start: "Mar 2021", end: "2023" }));
  assert.ok(sameRole({ company: "Acme", title: "Engineer" }, { company: "Acme", title: "Engineer", start: "2021", end: "" }), "missing dates: same title is enough");
  assert.ok(!sameRole({ company: "Acme", title: "Engineer", start: "2018", end: "2020" }, { company: "Acme", title: "Senior Engineer", start: "2020", end: "2023" }));
  assert.ok(sameRole({ company: "Acme", title: "Software Engineer", start: "2018", end: "2022" }, { company: "Acme", title: "Senior Software Engineer", start: "2019", end: "2021" }), "overlapping dates");
  assert.ok(!sameRole({ company: "Acme", title: "Engineer" }, { company: "Acme", title: "Senior Engineer" }), "similar title without dates is too uncertain");
});

// --- ELV-08: project evidence ------------------------------------------------

function projectApp() {
  const lib = emptyLibrary();
  lib.roles.push(newRole({ company: "Acme", title: "Engineer", start: "2020", end: "present" }, ["Wrote services in Go"]));
  lib.projects.push(newProject({ name: "Homelab", description: "A self-hosted platform" }, ["Deployed Kubernetes to three clusters"]));
  const app = createApplication("Platform Engineer\n\nRequirements\n- Kubernetes in production\n- Go services\n", "p1");
  return { lib, app: startResume(app, lib) };
}

test("a project's examples reach the exported resume alongside its description", () => {
  const { lib, app } = projectApp();
  const project = app.draft!.projects[0];
  assert.ok(project.include, "the project is relevant");
  assert.ok(project.bullets.some((b) => /three clusters/.test(b.text)));
  const resume = draftToResume(app.draft!, lib, app);
  const items = resume.sections.find((s) => s.id === "projects")!.items.join("\n");
  assert.match(items, /self-hosted platform/);
  assert.match(items, /three clusters/);
});

test("rejecting a project example removes it from the draft", () => {
  const { lib, app } = projectApp();
  const id = app.draft!.projects[0].bullets[0].sourceId!;
  const synced = syncDraft(rejectEvidence(app, id), lib);
  assert.ok(!synced.draft!.projects[0].bullets.some((b) => b.sourceId === id));
  const resume = draftToResume(synced.draft!, lib, synced);
  assert.doesNotMatch(resume.sections.find((s) => s.id === "projects")?.items.join("\n") ?? "", /three clusters/);
});

// --- ELV-07: backup detection ------------------------------------------------

test("unrelated JSON and future versions are refused with a reason", () => {
  assert.equal(readBackup({ app: "other", version: 99, library: {} }), null);
  assert.match(backupProblem({ app: "other", version: 99, library: {} })!, /isn't an Elevé backup/);
  assert.equal(readBackup({ app: "eleve", version: 3, library: {} }), null);
  assert.match(backupProblem({ app: "eleve", version: 3, library: {} })!, /newer version/);
  assert.equal(readBackup({ app: "eleve", version: "2", library: {} }), null);
  assert.equal(readBackup({ app: "eleve", version: 2, library: [] }), null);
  assert.equal(readBackup({ library: {} }), null, "an object with a library key is not enough");
  assert.equal(readBackup({ settings: { theme: "dark" } }), null);
  assert.equal(readBackup([{ name: "not a resume" }]), null);
  assert.equal(readBackup({ app: "eleve", resumes: [{ nope: true }] }), null);
});

test("damaged nested records are dropped and reported, the rest restored", () => {
  const lib = roundTrip(sampleLibrary()) as Record<string, unknown> & { roles: Record<string, unknown>[]; credentials: unknown[] };
  const roles = lib.roles.length;
  (lib.roles[0].achievements as unknown[]).push({ text: 42 }, "junk");
  lib.roles.push(7 as never);
  lib.credentials.push({ kind: "diploma-mill", title: "Fake" });
  const b = readBackup({ app: "eleve", version: 2, library: lib, applications: [{ id: "a1" }, { nope: 1 }] })!;
  assert.ok(b);
  assert.equal(b.library.roles.length, roles);
  assert.equal(b.applications.length, 1);
  assert.equal(b.skipped, 5);
  assert.match(restoreMessage(b, 1, 0), /5 damaged records couldn't be read/);
});

test("each existing backup shape is still accepted", () => {
  const lib = sampleLibrary();
  assert.equal(readBackup(roundTrip({ app: "eleve", version: 2, library: lib, applications: [] }))?.format, "v2");
  assert.equal(readBackup(roundTrip({ library: lib, applications: [] }))?.format, "v2", "unmarked, but a version 2 library");
  const resume = { basics: { name: "Sam" }, experience: [], skills: [], education: [], sections: [] };
  assert.equal(readBackup(roundTrip({ app: "eleve", resumes: [resume] }))?.format, "v1");
  assert.equal(readBackup(roundTrip([resume]))?.format, "v1");
  assert.equal(readBackup(roundTrip(resume))?.format, "v1");
  assert.equal(readBackup(roundTrip({ app: "eleve", version: 1, resumes: [resume] }))?.format, "v1");
});

test("the match report still connects projects", () => {
  const { lib, app } = projectApp();
  const report = matchCareer(parseJob(app.job.posting), lib, { now: NOW });
  assert.ok(report.projects.length > 0);
});

// --- ELV-12: export snapshot -------------------------------------------------

test("the saved version is the resume that was exported, even if the draft changed meanwhile", async () => {
  const { saveVersion } = await import("../src/lib/engine/application.ts");
  const { finishExport } = await import("../src/lib/engine/flow.ts");
  const { lib, app } = projectApp();
  const exportedDraft = structuredClone(app.draft!);
  const exported = draftToResume(exportedDraft, lib, app);
  // The user edits the summary while the file is being generated.
  const edited = { ...app, draft: { ...app.draft!, summary: "Changed while exporting" } };
  const saved = finishExport({ app: saveVersion(edited, lib, "PDF export", exported), lib }, exportedDraft);
  assert.deepEqual(saved.app.versions[0].resume, exported);
  assert.notEqual(saved.app.versions[0].resume.basics.summary, "Changed while exporting");
  assert.ok(!saved.lib.summaries.some((s) => s.text === "Changed while exporting"), "only what was exported is remembered");
});

test("explicit skill tenure wins over the longer role span (RE-04)", () => {
  const lib = oneRoleLibrary();
  lib.roles[0].start = "2015";
  lib.roles[0].achievements[0].text = "Used Kubernetes for 1 year";
  const job = jobOf("5 years of experience with Kubernetes");
  assert.equal(matchRequirement(job.requirements[0], lib, { now: NOW }).coverage, "partial");
  const resume = resumeWith(["2015", "2025"], "Used Kubernetes for 1 year");
  assert.equal(scoreResume(resume, job).requirements[0].status, "related");
});

test("a credential must satisfy the subject and level together (RE-04)", () => {
  const lib = oneRoleLibrary();
  lib.credentials.push(newCredential("education", "PhD in History"));
  const resume = resumeWith(["2015", "2025"], "Built models", "Bachelor of Computer Science");
  resume.education.push({ id: "phd", degree: "PhD in History", school: "Example", year: "2015" });
  const job = jobOf("PhD in Computer Science");
  assert.equal(scoreResume(resume, job).requirements[0].status, "related");
  resume.education[1].degree = "PhD in Computer Science";
  assert.equal(scoreResume(resume, job).requirements[0].status, "shown");
  assert.equal(matchRequirement(req("PhD in Economics"), lib, { now: NOW }).coverage, "partial");
});

test("a malformed saved version is skipped while the rest of the backup is restored (RE-05)", () => {
  const library = oneRoleLibrary();
  const resume = resumeWith(["2015", "2025"], "Built models");
  const restored = readBackup({
    app: "eleve", version: 2, library,
    applications: [{ id: "a", versions: [{ resume: { experience: {} } }, { id: "valid", resume }] }],
  });
  assert.ok(restored);
  assert.equal(restored.library.roles.length, library.roles.length);
  assert.deepEqual(restored.applications[0].versions.map(v => v.id), ["valid"]);
  assert.equal(restored.skipped, 1);
  assert.equal(readBackup({ version: 2, library: {} }), null);
});

test("pay and job-detail lines are never requirements (QA-02)", () => {
  const job = parseJob(`Staff Accountant
Northwind Logistics

Requirements
- BS in Accounting or Finance
- 1.5+ years of general ledger accounting experience
Salary: $65,000 - $75,000 per year
- Pay range: $28–$34 an hour
Location: Denver, CO (hybrid)
Job type: Full-time
- Excel experience required`);
  const texts = job.requirements.map((r) => r.text);
  assert.deepEqual(texts, [
    "BS in Accounting or Finance",
    "1.5+ years of general ledger accounting experience",
    "Excel experience required",
  ]);
  // A money figure that is part of the work stays.
  const budget = parseJob("Marketing Manager\n\nResponsibilities\n- Own the quarterly plan and a $1.2M budget");
  assert.equal(budget.requirements[0]?.text, "Own the quarterly plan and a $1.2M budget");
});

test("duties headings start a responsibilities section (QA-03)", () => {
  for (const heading of ["Key duties", "Duties:", "Main duties", "Essential Duties and Responsibilities", "Key accountabilities", "What you'll be doing"]) {
    const job = parseJob(`Staff Accountant
Northwind Logistics

${heading}
- Prepare monthly journal entries and account reconciliations
- Support the year-end audit

Requirements
- BS in Accounting or Finance`);
    assert.deepEqual(
      job.requirements.map((r) => r.kind),
      ["responsibility", "responsibility", "required"],
      heading,
    );
  }
});

test("the company is found when its line also gives the location (QA-05)", () => {
  for (const line of ["Acme Outdoor Co. — Portland, OR (Hybrid)", "Acme Outdoor Co. - Remote", "Acme Outdoor Co. | London (Hybrid)", "Acme Outdoor Co. (Remote)"]) {
    assert.equal(guessCompany(`Senior Marketing Manager\n${line}\n\nRequirements\n- Strong writing skills`), "Acme Outdoor Co.", line);
  }
});

test("short lines that name a degree, certification or skill are kept (QA-06)", () => {
  const job = parseJob(`Senior Marketing Manager
Acme

Requirements
- 5+ years of B2C marketing experience
- SQL

Preferred
- MBA
- CPA
- N/A`);
  assert.deepEqual(job.requirements.map((r) => [r.text, r.kind]), [
    ["5+ years of B2C marketing experience", "required"],
    ["SQL", "required"],
    ["MBA", "preferred"],
    ["CPA", "preferred"],
  ]);
  assert.deepEqual(job.education, ["MBA"]);
});

test("credentials and clearances count as certifications (QA-07)", () => {
  const job = parseJob(`High School Math Teacher
Lincoln Unified School District

Minimum qualifications
- Valid state teaching credential in Mathematics
- TB clearance and fingerprinting
- Active security clearance
- Bachelor's degree
- Store user credentials securely`);
  assert.deepEqual(job.certifications, ["Valid state teaching credential in Mathematics", "TB clearance and fingerprinting", "Active security clearance"]);
});

test("common accounting and marketing tools are skills (QA-08)", () => {
  const accounting = parseJob(`Staff Accountant
Northwind Logistics

Requirements
- Prepare monthly journal entries and account reconciliations
- General ledger experience under US GAAP
- Advanced Excel (pivot tables, VLOOKUP); NetSuite or QuickBooks a plus`);
  for (const s of ["Journal Entries", "Account Reconciliation", "General Ledger", "GAAP", "Excel", "NetSuite", "QuickBooks"]) {
    assert.ok([...accounting.requiredSkills, ...accounting.preferredSkills].includes(s), s);
  }
  const marketing = parseJob(`Marketing Manager
Acme

Requirements
- Run email marketing and paid social campaigns
- Experience with HubSpot or Marketo`);
  for (const s of ["Email Marketing", "Paid Social", "HubSpot", "Marketo"]) assert.ok(marketing.requiredSkills.includes(s), s);
});

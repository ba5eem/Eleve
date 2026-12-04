import { test } from "node:test";
import assert from "node:assert/strict";
import {
  analyze,
  buildDraft,
  baselineDraft,
  createApplication,
  draftToResume,
  goTo,
  match,
  saveVersion,
  setStatus,
  statusSince,
  followUpHint,
  scoreDraft,
  storyQuestions,
  suggestImprovement,
  type Application,
} from "../src/lib/engine/application.ts";
import { scoreResume, explainChange, biggestGains } from "../src/lib/engine/score.ts";
import { addAchievement, addWording } from "../src/lib/engine/library-ops.ts";
import { allAchievements, mergeLibraries, emptyLibrary } from "../src/lib/engine/career.ts";
import { parseResumeText, libraryFromResume } from "../src/lib/engine/import.ts";
import { migrateLegacy, readPersisted } from "../src/lib/engine/migrate.ts";
import { sampleLibrary, PLATFORM_POSTING, LOW_MATCH_POSTING, SAMPLE_POSTING } from "../src/lib/engine/samples.ts";
import { sampleResume } from "../src/lib/sample.ts";
import { toPlainText } from "../src/lib/export/text.ts";
import { parseJob } from "../src/lib/engine/job.ts";

function start(posting: string, lib = sampleLibrary()) {
  const app = createApplication(posting);
  const job = analyze(app);
  const report = match(app, lib, job);
  return { app, job, report, lib };
}

test("a new application reads the title and company from the posting", () => {
  const app = createApplication(PLATFORM_POSTING);
  assert.equal(app.job.title, "Platform Engineer");
  assert.equal(app.job.company, "Brightwave");
  assert.equal(app.step, "job");
  assert.equal(app.job.posting, PLATFORM_POSTING, "the original description is saved");
});

test("moving between steps remembers the furthest step", () => {
  let app = createApplication(PLATFORM_POSTING);
  app = goTo(app, "story");
  app = goTo(app, "matches");
  assert.equal(app.step, "matches");
  assert.equal(app.furthest, "story");
});

test("the draft never adds skills the user hasn't got", () => {
  const { app, job, report, lib } = start(PLATFORM_POSTING);
  const draft = buildDraft(app, lib, job, report);
  for (const s of draft.skills) {
    const inLibrary = lib.skills.some((x) => x.toLowerCase() === s.toLowerCase());
    const evidenced = report.requirements.some((m) => m.evidence.some((e) => e.skill === s && e.strength === "exact"));
    assert.ok(inLibrary || evidenced, `${s} must come from the library`);
  }
  assert.ok(!draft.skills.includes("Kubernetes"), "a missing skill stays missing");
  assert.ok(!draft.skills.includes("Terraform"));
});

test("relevant achievements are ordered first within each role", () => {
  const { app, job, report, lib } = start(PLATFORM_POSTING);
  const draft = buildDraft(app, lib, job, report);
  assert.match(draft.roles[0].bullets[0].text, /CI pipelines/);
  assert.ok(draft.roles.every((r) => r.bullets.every((b) => b.sourceId)), "every bullet traces back to the library");
});

test("adding a truthful new achievement raises alignment and the change is explained", () => {
  const { app, job, report, lib } = start(PLATFORM_POSTING);
  const before = scoreDraft(buildDraft(app, lib, job, report), lib, app, job);
  const role = lib.roles[0];
  const { library, achievement } = addAchievement(lib, { kind: "role", id: role.id }, "Migrated 12 services to Kubernetes with Terraform modules, cutting provisioning time by 60%.", "application");
  const req = job.requirements.find((r) => /Kubernetes and Terraform/.test(r.text))!;
  const app2: Application = { ...app, confirmed: { [req.id]: [achievement.id] } };
  const report2 = match(app2, library, job);
  assert.equal(report2.requirements.find((m) => m.requirement.id === req.id)!.coverage, "strong");
  const after = scoreDraft(buildDraft(app2, library, job, report2), library, app2, job);
  assert.ok(after.alignment > before.alignment, `${after.alignment} > ${before.alignment}`);
  const change = explainChange(before, after);
  assert.ok(change.alignment > 0);
  assert.ok(change.reasons.some((r) => r.direction === "up" && /Kubernetes/.test(r.text)));
});

test("keyword stuffing does not raise the score and is flagged", () => {
  const { app, job, report, lib } = start(PLATFORM_POSTING);
  const draft = buildDraft(app, lib, job, report);
  const base = scoreDraft(draft, lib, app, job);
  const stuffed = structuredClone(draft);
  stuffed.summary += " Bash Bash Bash Bash Bash Bash Bash Bash Bash Bash.";
  const s = scoreDraft(stuffed, lib, app, job);
  assert.ok(s.alignment <= base.alignment + 1);
  assert.ok(s.warnings.some((w) => /Bash/.test(w) && /stuffing/.test(w)));
});

test("a skill in the skills list counts half as much as one shown in experience", () => {
  const job = parseJob("Requirements:\n- Kubernetes");
  const r = draftToResume(baselineDraft(sampleLibrary()), sampleLibrary(), createApplication("x"));
  const listed = scoreResume({ ...r, skills: [{ id: "s", name: "", items: ["Kubernetes"] }] }, job);
  const shown = scoreResume({ ...r, experience: [{ ...r.experience[0], bullets: ["Ran Kubernetes clusters for 30 services"] }] }, job);
  assert.ok(shown.keywords > listed.keywords);
  assert.ok(shown.coverage > listed.coverage);
});

test("scores are deterministic and in range", () => {
  const { app, job, report, lib } = start(SAMPLE_POSTING);
  const d = buildDraft(app, lib, job, report);
  const a = scoreDraft(d, lib, app, job);
  const b = scoreDraft(d, lib, app, job);
  assert.deepEqual(a, b);
  for (const k of ["alignment", "readiness", "coverage", "keywords", "format", "quality"] as const) assert.ok(a[k] >= 0 && a[k] <= 100, k);
});

test("improve suggestions never lower a score", () => {
  for (const posting of [SAMPLE_POSTING, PLATFORM_POSTING]) {
    const { app, job, report, lib } = start(posting);
    const d = buildDraft(app, lib, job, report);
    for (const s of ["summary", "experience", "skills", "projects", "education"] as const) {
      const imp = suggestImprovement(s, d, lib, app, job, report);
      if (imp) assert.ok(imp.after.alignment >= imp.before.alignment && imp.after.readiness >= imp.before.readiness, s);
    }
  }
});

test("story questions cover gaps, required first, and respect skip and confirm", () => {
  const { app, lib, report } = start(PLATFORM_POSTING);
  const qs = storyQuestions(app, lib, report);
  assert.ok(qs.length > 0);
  assert.ok(qs.every((q) => q.prompt.endsWith("?")));
  const firstPreferred = qs.findIndex((q) => q.kind === "preferred");
  if (firstPreferred >= 0) assert.ok(qs.slice(firstPreferred).every((q) => q.kind === "preferred"));
  const skipped = storyQuestions({ ...app, skipped: [qs[0].requirementId] }, lib, report);
  assert.ok(!skipped.some((q) => q.requirementId === qs[0].requirementId));
});

test("a role with very few matches still gets a usable flow", () => {
  const { app, job, report, lib } = start(LOW_MATCH_POSTING);
  const qs = storyQuestions(app, lib, report);
  assert.ok(qs.length >= 3);
  const d = buildDraft(app, lib, job, report);
  assert.ok(d.roles.length > 0, "the user's history is still there");
  const s = scoreDraft(d, lib, app, job);
  assert.ok(s.alignment < 20 && s.readiness > 60, "low fit, but the resume itself is in good shape");
});

test("editing the tailored draft never changes the library; saving wording keeps the original", () => {
  const { app, job, report, lib } = start(PLATFORM_POSTING);
  const snapshot = JSON.stringify(lib);
  const draft = buildDraft(app, lib, job, report);
  draft.roles[0].bullets[0].text = "Rewritten for this job";
  assert.equal(JSON.stringify(lib), snapshot);
  const id = draft.roles[0].bullets[0].sourceId!;
  const lib2 = addWording(lib, id, "Rewritten for this job", app.id);
  const a = allAchievements(lib2).find((x) => x.achievement.id === id)!.achievement;
  assert.notEqual(a.text, "Rewritten for this job");
  assert.equal(a.variants[0].text, "Rewritten for this job");
});

test("saved versions are frozen copies", () => {
  const { app, job, report, lib } = start(PLATFORM_POSTING);
  let a: Application = { ...app, draft: buildDraft(app, lib, job, report) };
  a = saveVersion(a, lib, "Exported PDF");
  const frozen = JSON.stringify(a.versions[0].resume);
  a.draft!.summary = "changed";
  assert.equal(JSON.stringify(a.versions[0].resume), frozen);
  assert.ok(a.versions[0].alignment > 0);
});

test("a resume exported as text imports back into the same structure", () => {
  const { library, unplaced } = parseResumeText(toPlainText(sampleResume()));
  assert.equal(unplaced.length, 0);
  assert.equal(library.profile.name, "Alex Rivera");
  assert.equal(library.profile.email, "alex.rivera@example.com");
  assert.deepEqual(library.roles.map((r) => [r.title, r.company, r.start, r.end]), [
    ["Senior Software Engineer", "Northwind Analytics", "Mar 2022", "Present"],
    ["Software Engineer", "Bluefin Labs", "Jun 2019", "Feb 2022"],
    ["Junior Web Developer", "Cobalt Studio", "Jan 2017", "May 2019"],
  ]);
  assert.equal(library.roles[0].achievements.length, 4);
  assert.ok(library.skills.includes("PostgreSQL"));
  assert.equal(library.credentials.find((c) => c.kind === "certification")?.title, "AWS Certified Cloud Practitioner");
});

test("messy PDF-style text: wrapped bullets, inline dates, all-caps name", () => {
  const text = `JORDAN LEE\nOperations Analyst\njordan.lee@example.org | (555) 201-4433 | Denver, CO\n\nWORK EXPERIENCE\nOperations Analyst | Summit Freight\nJan 2021 - Present\n• Built weekly Power BI dashboards used by 40 managers to track\non-time delivery\nData Coordinator, Riverbend Health    06/2018 – 12/2020\n• Trained 12 staff on new reporting tools\n\nEDUCATION\nB.A. Economics, University of Colorado, 2018\n\nSKILLS\nExcel, Power BI; SQL`;
  const { library } = parseResumeText(text);
  assert.equal(library.profile.name, "Jordan Lee");
  assert.equal(library.profile.location, "Denver, CO");
  assert.equal(library.roles.length, 2);
  assert.match(library.roles[0].achievements[0].text, /track on-time delivery$/);
  assert.equal(library.roles[1].start, "06/2018");
  assert.deepEqual(library.skills, ["Excel", "Power BI", "SQL"]);
  assert.equal(library.credentials[0].org, "University of Colorado");
});

test("importing the same resume twice creates no duplicates", () => {
  const one = libraryFromResume(sampleResume());
  const { library, report } = mergeLibraries(one, libraryFromResume(sampleResume()));
  assert.equal(library.roles.length, 3);
  assert.equal(report.achievementsAdded, 0);
  assert.ok(report.duplicatesSkipped >= 10);
  assert.equal(allAchievements(library).length, allAchievements(one).length);
});

test("legacy data migrates: library from resumes, applications from tailored versions, sample skipped", () => {
  const master = { ...sampleResume(), label: "My resume", basics: { ...sampleResume().basics, name: "Sam Example", email: "sam@example.com" } };
  const tailored = { ...structuredClone(master), id: "tailored1", label: "Platform – Brightwave", job: { title: "Platform Engineer", company: "Brightwave", url: "", posting: PLATFORM_POSTING, ignored: [] } };
  tailored.experience[0].bullets.push("Ran weekly incident reviews and cut repeat outages by 30%.");
  const untouched = sampleResume();
  const result = migrateLegacy({
    resumes: [master, tailored, untouched],
    snippets: [
      { kind: "summary", text: "Engineer who likes tidy systems.", context: "", tags: [] },
      { kind: "skill", text: "k8s", context: "", tags: [] },
    ],
  });
  assert.equal(result.summary.resumes, 2, "the untouched sample is skipped");
  assert.equal(result.library.profile.name, "Sam Example");
  assert.equal(result.library.roles.length, 3, "roles merge across versions");
  assert.ok(allAchievements(result.library).some((a) => /incident reviews/.test(a.achievement.text)), "bullets only in a tailored copy are kept");
  assert.ok(result.library.skills.includes("Kubernetes"));
  assert.ok(result.library.summaries.some((s) => /tidy systems/.test(s.text)));
  assert.equal(result.applications.length, 1);
  const app = result.applications[0];
  assert.equal(app.id, "tailored1", "ids are kept so old links still resolve");
  assert.equal(app.step, "review");
  assert.equal(app.versions[0].resume.label, "Platform – Brightwave");
  assert.equal(app.draft!.roles[0].bullets.length, 5);
});

test("reading persisted legacy state tolerates bad input", () => {
  assert.deepEqual(readPersisted(null, "resumes"), []);
  assert.deepEqual(readPersisted("not json", "resumes"), []);
  assert.equal(readPersisted(JSON.stringify({ state: { resumes: [{ id: "a" }] }, version: 1 }), "resumes").length, 1);
});

test("an empty library still produces a working application", () => {
  const { app, job, report, lib } = start(PLATFORM_POSTING, emptyLibrary());
  assert.equal(report.matchingSkills.length, 0);
  const d = buildDraft(app, lib, job, report);
  assert.equal(d.roles.length, 0);
  assert.ok(storyQuestions(app, lib, report).length > 0);
});

test("biggest gains point at the weightiest unsupported requirements and never overstate", () => {
  const { app, job, report, lib } = start(SAMPLE_POSTING);
  const d = buildDraft(app, lib, job, report);
  const s = scoreDraft(d, lib, app, job);
  const gains = biggestGains(s, 3);
  assert.ok(gains.length > 0 && gains.length <= 3);
  for (let i = 1; i < gains.length; i++) assert.ok(gains[i - 1].points >= gains[i].points);
  for (const g of gains) {
    const r = s.requirements.find((x) => x.id === g.requirementId)!;
    assert.ok(r.credit < 0.8);
    assert.equal(g.action, r.status === "missing" ? "add-example" : r.status === "listed" ? "show-in-experience" : "name-it");
  }
  // The sum of all possible gains can't exceed the coverage share of the score still on the table.
  const all = biggestGains(s, 100).reduce((t, g) => t + g.points, 0);
  assert.ok(all <= Math.ceil(0.65 * (100 - s.coverage)) + s.requirements.length);
});

test("status changes are dated and follow-up hints appear only after a wait", () => {
  const day = 86_400_000;
  const t0 = Date.UTC(2026, 0, 1);
  let a = createApplication("x");
  assert.equal(statusSince(a), null);
  assert.equal(followUpHint(a, t0), null);
  a = setStatus(a, "applied", t0);
  assert.equal(statusSince(a), t0);
  assert.equal(setStatus(a, "applied", t0 + day), a, "same status is a no-op");
  assert.equal(followUpHint(a, t0 + 3 * day), null);
  assert.match(followUpHint(a, t0 + 9 * day) ?? "", /Applied 9 days ago/);
  a = setStatus(a, "offer", t0 + 10 * day);
  assert.equal(followUpHint(a, t0 + 40 * day), null);
  assert.equal(a.statusLog?.length, 2);
});

test("bracketed date ranges on a role line import cleanly", () => {
  const { library } = parseResumeText("Experience\nProduct Designer — Lumen Pay (2022 – Present)\n- Redesigned onboarding, raising activation 18%");
  const r = library.roles[0];
  assert.equal(r.title, "Product Designer");
  assert.equal(r.company, "Lumen Pay");
  assert.equal(r.start, "2022");
  assert.equal(r.end, "Present");
});

test("story questions are never repeated word for word", () => {
  const { app, lib, report } = start(PLATFORM_POSTING);
  const prompts = storyQuestions(app, lib, report).map((q) => q.prompt);
  assert.equal(new Set(prompts).size, prompts.length);
});

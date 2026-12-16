import { test } from "node:test";
import assert from "node:assert/strict";
import { fillPlaceholders, fuzzyEqual, generate, letterText, pickMMR, seniorityOf } from "../src/lib/engine/generate.ts";
import { emptyLibrary, newRole, newProject, newVariant, allAchievements, type CareerLibrary } from "../src/lib/engine/career.ts";
import { addLetterParagraph } from "../src/lib/engine/library-ops.ts";
import { sampleLibrary, PLATFORM_POSTING, SAMPLE_POSTING, LOW_MATCH_POSTING } from "../src/lib/engine/samples.ts";

const NOW = Date.UTC(2026, 11, 1);

/** A fictional library with more lines per role than fit, near-duplicates, and letter paragraphs. */
function richLibrary(): CareerLibrary {
  let lib = emptyLibrary();
  lib.profile = { name: "Jordan Example", email: "jordan@example.com", phone: "", location: "Remote", links: [] };
  lib.headlines = [newVariant("Frontend Engineer"), newVariant("Platform Engineer"), newVariant("Engineering Manager")];
  lib.summaries = [
    newVariant("Frontend engineer focused on React, accessibility and design systems."),
    newVariant("Platform engineer who automates deployments with Kubernetes and Terraform and keeps on-call calm."),
  ];
  lib.roles = [
    newRole({ id: "r1", title: "Senior Engineer", company: "Acme", start: "2021", end: "Present" }, [
      "Automated deployments for 40 services with Terraform and GitHub Actions, cutting release time from 2 hours to 10 minutes.",
      "Automated deployments for 40 services using Terraform and GitHub Actions, cutting release time to 10 minutes.",
      "Ran Kubernetes clusters on AWS serving 5M requests a day.",
      "Built the observability stack with Prometheus and Grafana, halving time to detect incidents.",
      "Redesigned the marketing site in React with a new design system.",
      "Mentored 3 engineers and led the on-call rotation.",
      "Wrote internal documentation.",
    ], "manual"),
    newRole({ id: "r2", title: "Engineer", company: "Bluebird", start: "2017", end: "2021" }, [
      "Wrote Bash and Python tooling for Linux servers used by 200 developers.",
      "Built React components for the checkout flow.",
      "Moved CI from Jenkins to GitLab CI, cutting build times by 40%.",
      "Improved accessibility to WCAG 2.1 AA across the app.",
    ], "manual"),
    newRole({ id: "r3", title: "Support Technician", company: "Old Co", start: "2009", end: "2012" }, [
      "Answered support tickets.",
      "Set up office networks.",
      "Kept Linux servers patched.",
    ], "manual"),
  ];
  lib.projects = [newProject({ id: "p1", name: "Shipyard", description: "Open-source deploy tool" }, ["Built a CLI that deploys to Kubernetes with one command."], "manual")];
  lib.skills = ["Kubernetes", "Terraform", "AWS", "React", "Bash", "Python", "Linux", "Prometheus", "Grafana", "GitHub Actions"];
  lib = addLetterParagraph(lib, "I'm writing about the {role} opening at {company}. Reliable delivery is the work I enjoy most.", "opening");
  lib = addLetterParagraph(lib, "At Acme I took deployments from a two-hour manual process to ten automated minutes with Terraform, and I'd bring the same care to {company}.", "body");
  lib = addLetterParagraph(lib, "I care about accessible interfaces and built a design system used by four product teams.", "body");
  lib = addLetterParagraph(lib, "Thanks for reading. I'd be glad to talk.", "closing");
  return lib;
}

const libraryTexts = (lib: CareerLibrary) => new Set(allAchievements(lib).map((x) => x.achievement.text));

test("seniority comes from the title, else from the years asked for", () => {
  assert.equal(seniorityOf({ title: "Senior Platform Engineer" }).level, "senior");
  assert.equal(seniorityOf({ title: "Staff Engineer" }).level, "staff");
  assert.equal(seniorityOf({ title: "Head of Engineering" }).level, "director");
  assert.equal(seniorityOf({ title: "Junior Developer" }).level, "junior");
  assert.equal(seniorityOf({ title: "Software Engineering Intern" }).level, "intern");
  assert.deepEqual(seniorityOf({ title: "Platform Engineer", yearsRequired: 6 }), { level: "senior", rank: 3, source: "years" });
  assert.equal(seniorityOf({ title: "Platform Engineer" }).source, "default");
});

test("fuzzy matching allows one typo on long words only", () => {
  assert.ok(fuzzyEqual("kubernetes", "kuberentes"), "swap");
  assert.ok(fuzzyEqual("terraform", "terrafrom"));
  assert.ok(fuzzyEqual("observability", "observabilty"), "deletion");
  assert.ok(!fuzzyEqual("deploy", "destroy"));
  assert.ok(!fuzzyEqual("react", "redux"), "short words must match exactly");
  assert.ok(!fuzzyEqual("java", "javascript"));
});

test("MMR never takes two lines proving the same thing", () => {
  const items = [
    { text: "Automated deployments with Terraform, cutting release time to 10 minutes", rel: 1, reqs: new Set(["deploy"]) },
    { text: "Automated deployments using Terraform, cutting release time to ten minutes", rel: 0.98, reqs: new Set(["deploy"]) },
    { text: "Ran Kubernetes clusters on AWS", rel: 0.7, reqs: new Set(["k8s"]) },
  ];
  const picked = pickMMR(items, 2);
  assert.deepEqual(picked.map((p) => p.rel), [1, 0.7]);
});

test("the resume only uses lines, skills and facts from the library", () => {
  for (const lib of [richLibrary(), sampleLibrary()]) {
    const texts = libraryTexts(lib);
    for (const posting of [PLATFORM_POSTING, SAMPLE_POSTING, LOW_MATCH_POSTING]) {
      const g = generate(posting, lib, { now: NOW });
      for (const r of [...g.draft.roles, ...g.draft.projects]) for (const b of r.bullets) assert.ok(texts.has(b.text), `invented line: ${b.text}`);
      const have = new Set(lib.skills.map((s) => s.toLowerCase()));
      for (const s of g.draft.skills) assert.ok(have.has(s.toLowerCase()) || g.matched.skills.includes(s), `invented skill: ${s}`);
      assert.ok([...lib.headlines.map((h) => h.text), ...lib.roles.map((r) => r.title)].includes(g.draft.headline));
      assert.ok(lib.summaries.some((s) => s.text === g.draft.summary) || !lib.summaries.length);
      assert.equal(g.draft.roles.length, lib.roles.length, "no role is hidden");
    }
  }
});

test("a platform posting puts deployment and Kubernetes lines first and keeps near-copies out", () => {
  const g = generate(PLATFORM_POSTING, richLibrary(), { now: NOW });
  const acme = g.draft.roles.find((r) => r.roleId === "r1")!;
  assert.equal(acme.bullets.length, 5);
  assert.match(acme.bullets[0].text, /Automated deployments|Kubernetes/);
  assert.equal(acme.bullets.filter((b) => /^Automated deployments/.test(b.text)).length, 1, "the reworded copy stays out");
  assert.ok(!acme.bullets.some((b) => b.text === "Wrote internal documentation."), "the weakest line is left for alternatives");
  assert.equal(g.draft.headline, "Platform Engineer");
  assert.match(g.draft.summary, /^Platform engineer/);
  const old = g.draft.roles.find((r) => r.roleId === "r3")!;
  assert.equal(old.bullets.length, 2, "roles over ten years old get two lines");
  assert.ok(g.matched.skills.includes("Kubernetes"));
  assert.ok(g.score.alignment > 40);
});

test("alternatives are the unused lines from the same role, best first, with reasons", () => {
  const lib = richLibrary();
  const g = generate(PLATFORM_POSTING, lib, { now: NOW });
  const alts = g.alternatives.bullets.r1;
  const used = new Set(g.draft.roles[0].bullets.map((b) => b.sourceId));
  const ids = new Set(lib.roles[0].achievements.map((a) => a.id));
  assert.equal(alts.length, lib.roles[0].achievements.length - used.size);
  for (const a of alts) {
    assert.ok(ids.has(a.id), "same role only");
    assert.ok(!used.has(a.id));
  }
  for (let i = 1; i < alts.length; i++) assert.ok(alts[i - 1].relevance >= alts[i].relevance);
  const top = g.alternatives.bullets.r1.find((a) => /Kubernetes|Terraform/.test(a.text));
  if (top) assert.ok(top.reasons.length > 0);
  assert.equal(g.alternatives.headlines[0].text, "Platform Engineer");
  assert.equal(g.alternatives.summaries.length, 2);
});

test("a frontend posting changes the picks", () => {
  const posting = `Senior Frontend Engineer at Lumen

Requirements
- 5+ years building web apps with React
- Experience with design systems and accessibility (a11y, WCAG)
- Comfortable mentoring other engineers`;
  const g = generate(posting, richLibrary(), { now: NOW });
  assert.equal(g.seniority.level, "senior");
  assert.equal(g.draft.headline, "Frontend Engineer");
  const all = g.draft.roles.flatMap((r) => r.bullets.map((b) => b.text)).join("\n");
  assert.match(all, /design system/);
  assert.match(all, /WCAG/);
  assert.match(all, /Mentored/);
});

test("the letter uses the user's paragraphs, fills placeholders and never claims more", () => {
  const lib = richLibrary();
  const g = generate(PLATFORM_POSTING, lib, { now: NOW });
  const text = letterText(g.letter);
  assert.match(text, /^Dear Brightwave hiring team,/);
  assert.match(text, /the Platform Engineer opening at Brightwave/);
  assert.match(text, /bring the same care to Brightwave/);
  assert.doesNotMatch(text, /\{(company|role)\}/);
  assert.equal(g.letter.blocks[0].part, "opening");
  assert.equal(g.letter.blocks.at(-1)!.part, "closing");
  assert.equal(g.letter.blocks.filter((b) => b.part === "body").length, 2);
  assert.match(text, /Jordan Example$/);
  // The Terraform paragraph fits a platform job better than the accessibility one.
  assert.match(g.letter.blocks[1].text, /Terraform/);
});

test("without letter paragraphs, the letter is built from templates and the user's own lines", () => {
  const lib = sampleLibrary();
  const texts = [...libraryTexts(lib)].map((t) => t.replace(/\.$/, ""));
  const g = generate(PLATFORM_POSTING, lib, { now: NOW });
  const bodies = g.letter.blocks.filter((b) => b.part === "body");
  assert.equal(bodies.length, 2);
  for (const b of bodies) {
    assert.equal(b.source, "resume");
    assert.ok(texts.some((t) => b.text.toLowerCase().includes(t.toLowerCase().slice(1))), `body must quote a library line: ${b.text}`);
  }
  assert.match(g.letter.blocks[0].text, /^I'm applying for the Platform Engineer position at Brightwave\. I bring \d+ years of experience, most recently as Senior Software Engineer at Northwind Analytics\.$/);
  assert.equal(g.letter.blocks.filter((b) => /^As Senior Software Engineer at Northwind/.test(b.text)).length <= 1, true, "the lead-in isn't repeated");
});

test("placeholders fall back to neutral words", () => {
  assert.equal(fillPlaceholders("Join {company} as {role}.", { title: "", company: "" }), "Join your team as this role.");
});

test("an empty library still gives a usable result", () => {
  const g = generate(PLATFORM_POSTING, emptyLibrary(), { now: NOW });
  assert.equal(g.draft.roles.length, 0);
  assert.ok(g.letter.blocks.length >= 2);
  assert.ok(g.matched.missing.length > 0);
  assert.equal(g.score.alignment, 0);
});

test("results are deterministic apart from generated ids, and fast", () => {
  const lib = richLibrary();
  const strip = (g: ReturnType<typeof generate>) => JSON.stringify(g, (k, v) => (k === "id" && typeof v === "string" && !/^r\d|^p\d/.test(v) ? "" : v));
  assert.equal(strip(generate(PLATFORM_POSTING, lib, { now: NOW, id: "x" })), strip(generate(PLATFORM_POSTING, lib, { now: NOW, id: "x" })));
  const runs = 10;
  const t = performance.now();
  for (let i = 0; i < runs; i++) generate(SAMPLE_POSTING, lib, { now: NOW });
  const ms = (performance.now() - t) / runs;
  // Target is under 50 ms on a laptop; allow headroom for slow CI machines.
  assert.ok(ms < 150, `generate took ${ms.toFixed(1)} ms`);
});

test("the landing page's picture matches what the engine gives for the sample profile", () => {
  // src/components/site/PacketDemo.tsx shows these numbers and lines. If this
  // fails, update the landing page to what the engine now produces.
  const g = generate(PLATFORM_POSTING, sampleLibrary());
  const count = (test: (s: string) => boolean) => g.score.requirements.filter((r) => test(r.status)).length;
  assert.equal(g.score.alignment, 60);
  assert.equal(count((s) => s === "shown"), 5);
  assert.equal(count((s) => s === "listed" || s === "related"), 4);
  assert.equal(count((s) => s === "missing"), 1);
  const status = (start: string) => g.score.requirements.find((r) => r.text.startsWith(start))?.status;
  assert.equal(status("Hands-on experience with Kubernetes"), "related");
  assert.equal(status("Experience automating deployments"), "shown");
  assert.equal(status("Strong Linux and Bash"), "shown");
  assert.equal(status("AWS Certified"), "shown");
  assert.equal(status("Partner with product engineers"), "missing");
  const bullets = g.resume.experience.flatMap((e) => e.bullets);
  assert.ok(bullets.includes("Introduced Docker-based CI pipelines, reducing release time from 2 days to 30 minutes."));
  assert.ok(bullets.includes("Automated infrastructure provisioning with Bash and Ansible scripts."));
});

test("one-typo words in a posting still match lines whose words stem differently (#99)", () => {
  let lib = emptyLibrary();
  lib.roles = [newRole({ id: "r", title: "Engineer", company: "Acme", start: "2020", end: "Present" }, ["Answered tickets."], "manual")];
  lib = addLetterParagraph(lib, "I care about deployment automation and observability above all else.", "body");
  lib = addLetterParagraph(lib, "I enjoy gardening, cooking and long weekend walks with friends.", "body");
  const posting = "Platform Engineer at Example\n\nRequirements:\n- Experience with deploymnet automatoin\n- Strong observabilty practice";
  const gen = generate(posting, lib, { now: NOW });
  const body = gen.alternatives.letter.body;
  const fit = body.find((b) => b.text.startsWith("I care about"))!;
  assert.ok(fit.relevance > 0, `typo words still count (${fit.relevance})`);
  assert.equal(body[0].id, fit.id);
});

test("a low-match posting still gets body paragraphs in its letter (#100)", () => {
  let lib = emptyLibrary();
  lib.roles = [newRole({ id: "r", title: "Engineer", company: "Acme", start: "2020", end: "Present" }, ["Maintained internal tools."], "manual")];
  lib = addLetterParagraph(lib, "I value clear writing, calm collaboration, and leaving every codebase easier to read than I found it.", "body");
  const gen = generate(PLATFORM_POSTING, lib, { now: NOW });
  const parts = gen.letter.blocks.map((b) => b.part);
  assert.ok(parts.filter((p) => p === "body").length >= 1, `has a body: ${parts.join(", ")}`);
  assert.equal(parts[0], "opening");
  assert.equal(parts.at(-1), "closing");
  const empty = generate(PLATFORM_POSTING, emptyLibrary(), { now: NOW });
  assert.ok(empty.letter.blocks.length >= 2);
});

test("the summary and the letter agree on years of experience for a fixed now (#101)", () => {
  const lib = emptyLibrary();
  lib.roles = [newRole({ id: "r", title: "Platform Engineer", company: "Acme", start: "2020", end: "Present" }, ["Ran Kubernetes clusters on AWS."], "manual")];
  for (const year of [2023, 2030]) {
    const gen = generate(PLATFORM_POSTING, lib, { now: Date.UTC(year, 5, 1) });
    const fromLetter = gen.letter.blocks[0].text.match(/(\d+) years? of experience/)?.[1];
    const fromSummary = gen.draft.summary.match(/(\d+) years? of experience/)?.[1];
    assert.ok(fromLetter && fromSummary, `${gen.draft.summary} / ${gen.letter.blocks[0].text}`);
    assert.equal(fromSummary, fromLetter, String(year));
  }
});

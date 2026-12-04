import { test } from "node:test";
import assert from "node:assert/strict";
import { canonicalSkill, skillsIn, sharedFamily } from "../src/lib/engine/skills.ts";
import { parseJob } from "../src/lib/engine/job.ts";
import { matchCareer } from "../src/lib/engine/match.ts";
import { emptyLibrary, newCredential, newRole, yearsOfExperience } from "../src/lib/engine/career.ts";
import { sampleLibrary, PLATFORM_POSTING, LOW_MATCH_POSTING, SAMPLE_POSTING } from "../src/lib/engine/samples.ts";
import { stem, similarity } from "../src/lib/engine/text.ts";

const NOW = new Date(2026, 11, 1);

test("skill aliases and acronyms normalize to one canonical skill", () => {
  assert.equal(canonicalSkill("js"), "JavaScript");
  assert.equal(canonicalSkill("K8s"), "Kubernetes");
  assert.equal(canonicalSkill("postgres"), "PostgreSQL");
  assert.equal(canonicalSkill("Some Niche Tool"), "Some Niche Tool");
});

test("skill detection prefers the longest alias and respects symbols", () => {
  const found = skillsIn("Set up GitHub Actions and wrote C++ and C# services on Node.js");
  assert.ok(found.includes("GitHub Actions"));
  assert.ok(!found.includes("Git"), "GitHub Actions must not also count as Git");
  assert.ok(found.includes("C++") && found.includes("C#") && found.includes("Node.js"));
  assert.deepEqual(skillsIn("Automating deployments for 40 services"), ["CI/CD"]);
});

test("skill families link related tools, not unrelated ones", () => {
  assert.equal(sharedFamily("Jenkins", "GitHub Actions"), "CI/CD");
  assert.equal(sharedFamily("AWS", "Azure"), "cloud platforms");
  assert.equal(sharedFamily("React", "PostgreSQL"), null);
});

test("stemming and similarity treat word forms as the same", () => {
  assert.equal(stem("deployments"), stem("deploying"));
  assert.equal(stem("automated"), stem("automation"));
  assert.ok(similarity("Led a team of 4 engineers", "Led a team of four engineers") > 0.7);
  assert.ok(similarity("Built REST APIs in Express", "Planted trees in the park") < 0.2);
});

test("job parsing finds title, company, requirement kinds and years; ignores benefits", () => {
  const job = parseJob(PLATFORM_POSTING);
  assert.equal(job.title, "Platform Engineer");
  assert.equal(job.company, "Brightwave");
  assert.equal(job.yearsRequired, 4);
  const kinds = new Map(job.requirements.map((r) => [r.text, r.kind]));
  assert.equal(kinds.get("Hands-on experience with Kubernetes and Terraform"), "required");
  assert.equal(kinds.get("Experience with Prometheus and Grafana"), "preferred");
  assert.equal(kinds.get("Improve observability and on-call health"), "responsibility");
  assert.ok(!job.requirements.some((r) => /budget|flexible hours/i.test(r.text)), "benefits are not requirements");
  assert.ok(job.requirements.find((r) => /automating deployments/.test(r.text))?.skills.includes("CI/CD"));
  assert.ok(job.education.length === 1 && job.certifications.length === 1);
  assert.ok(!job.keywords.some((k) => k.term === "Brightwave"), "company name is not a keyword");
});

test("job parsing handles a title line followed by a company line", () => {
  const job = parseJob(LOW_MATCH_POSTING);
  assert.equal(job.title, "Registered Nurse");
  assert.equal(job.company, "Riverside General Hospital");
});

test("requirement ids are stable across re-analysis", () => {
  assert.deepEqual(parseJob(SAMPLE_POSTING).requirements.map((r) => r.id), parseJob(SAMPLE_POSTING).requirements.map((r) => r.id));
});

test("matching distinguishes exact, related, listed and missing evidence, with reasons", () => {
  const lib = sampleLibrary();
  const report = matchCareer(parseJob(PLATFORM_POSTING), lib, { now: NOW });
  const byText = (t: string) => report.requirements.find((m) => m.requirement.text.includes(t))!;

  const deploy = byText("automating deployments");
  assert.equal(deploy.coverage, "strong");
  assert.ok(deploy.evidence.some((e) => e.strength === "exact" && /Docker-based CI pipelines/.test(e.text)));

  const k8s = byText("Kubernetes and Terraform");
  assert.equal(k8s.coverage, "partial");
  assert.ok(k8s.evidence.some((e) => e.strength === "related" && /Docker/.test(e.reason)), "Docker is related to Kubernetes");
  assert.deepEqual(k8s.missingSkills.sort(), ["Kubernetes", "Terraform"]);

  const prom = byText("Prometheus and Grafana");
  assert.equal(prom.coverage, "gap");
  assert.equal(prom.evidence.length, 0);

  for (const m of report.requirements) for (const e of m.evidence) assert.ok(e.reason.length > 5, "every piece of evidence explains itself");
  assert.ok(report.matchingSkills.includes("CI/CD"));
  assert.ok(report.relatedSkills.some((r) => r.skill === "Kubernetes" && r.via === "Docker"));
});

test("a skill only in the skills list is flagged as needing an example", () => {
  const lib = emptyLibrary();
  lib.skills = ["GraphQL"];
  lib.roles = [newRole({ title: "Engineer", company: "Acme", start: "2020", end: "Present" }, ["Built internal tools"])];
  const m = matchCareer(parseJob("Requirements:\n- Experience with GraphQL APIs"), lib, { now: NOW }).requirements[0];
  assert.equal(m.coverage, "partial");
  assert.equal(m.evidence[0].strength, "listed");
});

test("rejected evidence is excluded and confirmed evidence counts as strong", () => {
  const lib = sampleLibrary();
  const job = parseJob(PLATFORM_POSTING);
  const req = job.requirements.find((r) => /Kubernetes and Terraform/.test(r.text))!;
  const ansible = lib.roles.flatMap((r) => r.achievements).find((a) => /Ansible/.test(a.text))!;
  const confirmed = matchCareer(job, lib, { now: NOW, confirmed: { [req.id]: [ansible.id] } }).requirements.find((m) => m.requirement.id === req.id)!;
  assert.equal(confirmed.coverage, "strong");
  assert.ok(confirmed.confirmed);
  const rejected = matchCareer(job, lib, { now: NOW, rejected: [ansible.id] }).requirements.find((m) => m.requirement.id === req.id)!;
  assert.ok(!rejected.evidence.some((e) => e.id === ansible.id));
});

test("education with a different subject is only related; years never prop up a gap", () => {
  const report = matchCareer(parseJob(LOW_MATCH_POSTING), sampleLibrary(), { now: NOW });
  const bsn = report.requirements.find((m) => /Nursing/.test(m.requirement.text))!;
  assert.equal(bsn.coverage, "partial");
  const icu = report.requirements.find((m) => /ICU nursing/.test(m.requirement.text))!;
  assert.equal(icu.coverage, "gap");
  assert.ok(!icu.evidence.some((e) => e.kind === "years"));
  assert.ok(report.gaps.length >= 5, "a very different role shows its gaps honestly");
  assert.equal(report.matchingSkills.length, 0);
});

test("degree level and subject that match count as strong", () => {
  const lib = emptyLibrary();
  lib.credentials.push(newCredential("education", "BS, Computer Science", "State University", "2016"));
  const m = matchCareer(parseJob("Requirements:\n- Bachelor's degree in Computer Science"), lib, { now: NOW }).requirements[0];
  assert.equal(m.coverage, "strong");
});

test("years of experience merge overlapping roles", () => {
  const roles = [
    { start: "Jan 2018", end: "Dec 2020" },
    { start: "Jun 2020", end: "Dec 2022" },
  ];
  assert.equal(yearsOfExperience(roles, NOW), 4.9);
});

test("matching is deterministic", () => {
  const a = matchCareer(parseJob(SAMPLE_POSTING), sampleLibrary(), { now: NOW });
  const b = matchCareer(parseJob(SAMPLE_POSTING), sampleLibrary(), { now: NOW });
  const strip = (r: typeof a) => r.requirements.map((m) => [m.coverage, m.evidence.map((e) => [e.strength, e.reason, e.text])]);
  assert.deepEqual(strip(a), strip(b));
});

test("job titles count toward years asked for in a role", () => {
  const lib = emptyLibrary();
  lib.roles = [
    newRole({ title: "Data Analyst", company: "Acme", start: "Jan 2019", end: "Dec 2021" }, ["Built weekly retention dashboards"]),
    newRole({ title: "Senior Data Analyst", company: "Globex", start: "Jan 2022", end: "Present" }, ["Owned pricing reports"]),
  ];
  const m = matchCareer(parseJob("Requirements:\n- 4+ years of experience as a data analyst"), lib, { now: NOW }).requirements[0];
  assert.equal(m.coverage, "strong");
  assert.ok(m.evidence.some((e) => /job title|role as/i.test(e.reason)));
});

test("a quantitative degree satisfies a quantitative-field requirement", () => {
  const lib = emptyLibrary();
  lib.credentials.push(newCredential("education", "BA, Economics", "State University", "2017"));
  const m = matchCareer(parseJob("Requirements:\n- Bachelor's degree in a quantitative field"), lib, { now: NOW }).requirements[0];
  assert.equal(m.coverage, "strong");
});

test("the people you work with are not skills, and About sections are skipped", () => {
  const job = parseJob(
    "Product Designer at Lumen\nAbout the role\nYou will join a 12-person design team building tools for clinics.\nRequirements:\n- Partner closely with product managers and engineers\n- Present design work to leadership\n- Run usability testing with real users",
  );
  assert.equal(job.requirements.length, 3, "the About intro is not a requirement");
  const skills = job.requirements.flatMap((r) => r.skills);
  assert.ok(!skills.includes("Product Management"));
  assert.ok(!skills.includes("Leadership"));
  assert.ok(skills.includes("User Research"));
  assert.ok(!skills.includes("Testing"), "usability testing is not software testing");
});

test("irregular verbs share a stem", () => {
  assert.equal(stem("led"), stem("leading"));
  assert.equal(stem("built"), stem("build"));
  assert.equal(stem("analysis"), stem("analytics"));
});

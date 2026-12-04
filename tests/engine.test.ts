import { test } from "node:test";
import assert from "node:assert/strict";
import { extractKeywords, matchResume, countAlias } from "../src/lib/keywords.ts";
import { analyzeResume } from "../src/lib/ats.ts";
import { sampleResume, SAMPLE_POSTING } from "../src/lib/sample.ts";
import { normalizeResume } from "../src/lib/resume.ts";

test("alias matching respects symbol boundaries and suffixes", () => {
  assert.equal(countAlias("we use c++ and c#", "c++"), 1);
  assert.equal(countAlias("node.js and nodejs", "node.js"), 1);
  assert.equal(countAlias("mentored juniors", "mentor"), 1);
  assert.equal(countAlias("rest apis", "rest api"), 1);
  assert.equal(countAlias("reactive streams", "react"), 0);
});

test("extracts weighted keywords with importance", () => {
  const kws = extractKeywords(SAMPLE_POSTING);
  const by = (t: string) => kws.find((k) => k.term === t);
  assert.equal(by("TypeScript")?.importance, "required");
  assert.equal(by("Terraform")?.importance, "preferred");
  assert.ok(by("Kubernetes"));
  assert.ok(by("GitHub Actions"));
  assert.ok((by("React")?.weight ?? 0) > (by("Jest")?.weight ?? 0));
});

test("ignored keywords are dropped", () => {
  const kws = extractKeywords(SAMPLE_POSTING, ["typescript"]);
  assert.equal(kws.find((k) => k.term === "TypeScript"), undefined);
});

test("matches resume and computes score", () => {
  const r = sampleResume();
  const m = matchResume(r, extractKeywords(SAMPLE_POSTING));
  assert.ok(m.matched.some((k) => k.term === "React"));
  assert.ok(m.missing.some((k) => k.term === "TypeScript"));
  assert.ok(m.score > 0 && m.score < 100);
});

test("ATS report scores 0-100 and flags weak phrases", () => {
  const r = sampleResume();
  r.job.posting = SAMPLE_POSTING;
  r.job.title = "Senior Full-Stack Engineer";
  const report = analyzeResume(r);
  assert.ok(report.score >= 0 && report.score <= 100);
  assert.ok(report.checks.find((c) => c.id === "weak-phrases")?.status !== "pass");
  assert.ok(report.match!.score > 0);
});

test("normalizeResume fills missing fields", () => {
  const r = normalizeResume({ label: "x", experience: [{ company: "A" } as never] });
  assert.equal(r.experience[0].bullets.length, 0);
  assert.deepEqual(r.job.ignored, []);
});

test("text-based ATS scan of an uploaded resume", async () => {
  const { analyzeText } = await import("../src/lib/ats-text.ts");
  const { toPlainText } = await import("../src/lib/export/text.ts");
  const good = analyzeText(toPlainText(sampleResume()), SAMPLE_POSTING, "Senior Full-Stack Engineer");
  assert.ok(good.score > 50, `score ${good.score}`);
  assert.ok(good.stats.sections.includes("Experience"));
  assert.ok(good.keywords!.some((k) => k.term === "React" && k.matched));
  const scanned = analyzeText("  ");
  assert.equal(scanned.checks.find((c) => c.id === "readable")!.status, "fail");
});

import { test } from "node:test";
import assert from "node:assert/strict";
import { highlight, pasteProblem, sameOpportunity, savedList, sourceOf } from "../src/app-state/opportunity.ts";
import { createApplication } from "../src/lib/engine/application.ts";

test("a paste needs 40 characters", () => {
  assert.equal(pasteProblem(" "), "Paste a posting first.");
  assert.match(pasteProblem("Engineer")!, /too short/);
  assert.equal(pasteProblem("x".repeat(40)), null);
});

test("the source is the link's site, or Pasted", () => {
  const job = { title: "", company: "", posting: "", url: "" };
  assert.equal(sourceOf({ job }), "Pasted");
  assert.equal(sourceOf({ job: { ...job, url: "https://www.LinkedIn.com/jobs/1?x=1" } }), "linkedin.com");
  assert.equal(sourceOf({ job: { ...job, url: "not a link" } }), "Pasted");
});

test("the saved list is newest first, and a repeat paste finds the saved one", () => {
  const a = createApplication("Senior Engineer at Acme. We need Node.js and PostgreSQL experience.", "a");
  const b = { ...createApplication("Data Analyst at Beta. SQL and Python required for this role.", "b"), updatedAt: a.updatedAt + 5, scans: { resume: 91 } };
  const list = savedList([a, b]);
  assert.deepEqual(list.map((x) => x.id), ["b", "a"]);
  assert.equal(list[0].resume, 91);
  assert.equal(list[1].letter, null);
  assert.equal(sameOpportunity([a, b], `  ${a.job.posting}\n`)?.id, "a");
  assert.equal(sameOpportunity([a, b], "something else entirely", ""), undefined);
});

test("skills are marked in text, whatever their case", () => {
  assert.deepEqual(highlight("Node.js and node", ["Node.js", "node"]), [
    { text: "Node.js", term: true },
    { text: " and ", term: false },
    { text: "node", term: true },
  ]);
  assert.deepEqual(highlight("plain", []), [{ text: "plain", term: false }]);
});

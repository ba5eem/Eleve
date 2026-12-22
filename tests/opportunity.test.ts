import { test } from "node:test";
import assert from "node:assert/strict";
import { detailsForm, highlight, pasteProblem, saveDetails, sameOpportunity, savedList, sourceOf } from "../src/app-state/opportunity.ts";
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

const marked = (text: string, terms: string[]) => highlight(text, terms).filter((p) => p.term).map((p) => p.text);

test("a skill is marked only as a whole word (#192)", () => {
  assert.deepEqual(marked("Good at Google, going to Go. An excellent, reactive team.", ["Go", "React", "C"]), ["Go"]);
  assert.deepEqual(marked("C, C++, C# and .NET (or ASP.NET); C.", ["C", "C++", "C#", ".NET"]), ["C", "C++", "C#", ".NET", "C"]);
  assert.deepEqual(marked("React Native, React-based and React", ["React", "React Native"]), ["React Native", "React", "React"]);
  assert.deepEqual(marked("Un caféGo et l'IA, Go", ["Go", "caf"]), ["Go"], "accented letters are letters");
  const text = "Node.js/React; SQL";
  assert.equal(highlight(text, ["React", "SQL"]).map((p) => p.text).join(""), text, "nothing is lost");
});

test("the title, company and link of an opportunity can be corrected (#181)", () => {
  const a = createApplication("Senior Engineer at Acme. We need Node.js and PostgreSQL experience.", "a");
  assert.deepEqual(detailsForm(a).fields.map((f) => f.key), ["title", "company", "url"]);
  const ok = saveDetails({ ...a, draft: null }, { title: " Staff  Engineer ", company: "Brightwave", url: "https://jobs.example.com/1" });
  assert.ok(ok.ok);
  assert.deepEqual([ok.app.job.title, ok.app.job.company, ok.app.job.url], ["Staff Engineer", "Brightwave", "https://jobs.example.com/1"]);
  assert.equal(ok.app.job.posting, a.job.posting);
  const letter = { greeting: "Dear Acme hiring team,", blocks: [{ id: "p", part: "body" as const, text: "My own words.", source: "library" as const }], signoff: "Sincerely,", name: "A" };
  const written = saveDetails({ ...a, letter } as typeof a, { title: "Staff Engineer", company: "Brightwave", url: "" });
  assert.deepEqual(written.ok && [written.app.letter?.greeting, written.app.letter?.blocks[0].text], ["Dear Brightwave hiring team,", "My own words."], "a changed letter keeps its lines, and its greeting follows");
  assert.equal(saveDetails(a, { title: "  ", company: "x", url: "" }).ok, false);
  for (const url of ["javascript:alert(1)", "jobs.example.com", "https://"]) assert.equal(saveDetails(a, { title: "x", company: "", url }).ok, false, url);
});

import { test } from "node:test";
import assert from "node:assert/strict";
import { generate } from "../src/lib/engine/generate.ts";
import { emptyLibrary, newRole } from "../src/lib/engine/career.ts";
import { docToDraft, docToLetter, draftToDoc, letterAlts, letterToDoc, resumeAlts } from "../src/app-state/adapt.ts";
import { moveBullet, setText, removeBullet } from "../src/ui/doc.ts";

function setup() {
  const lib = emptyLibrary();
  lib.profile.name = "Sam Lee";
  lib.skills = ["Node.js", "PostgreSQL", "React"];
  lib.roles.push(
    newRole({ company: "Acme", title: "Senior Engineer", start: "2021", end: "Present" }, [
      "Cut API latency 40% by moving Node.js services to PostgreSQL read replicas.",
      "Led a team of 4 to ship a React dashboard used by 2,000 customers.",
      "Built the billing pipeline that processes $3M a month.",
      "Wrote the on-call guide and cut pages 30%.",
      "Migrated 12 services to containers.",
      "Mentored 3 engineers through promotion.",
      "Ran 20 customer interviews for the roadmap.",
    ]),
    newRole({ company: "Beta", title: "Engineer", start: "2018", end: "2021" }, ["Built 3 internal Node.js tools.", "Moved reporting to PostgreSQL, saving 10 hours a week."]),
  );
  const g = generate("Senior Engineer at Lumen\nWe need Node.js, PostgreSQL and React experience. 5+ years.", lib);
  return { lib, g };
}

test("a draft goes to a Doc and back unchanged", () => {
  const { g } = setup();
  const doc = draftToDoc(g.draft);
  assert.deepEqual(docToDraft(doc, g.draft, g.alternatives.pool), g.draft);
  assert.equal(doc.singles.skills, g.draft.skills.join(", "));
});

test("editor moves, edits and removals map back to the draft", () => {
  const { g } = setup();
  const doc = draftToDoc(g.draft);
  const first = doc.groups[0].bullets[0];
  let next = moveBullet(doc, first.id, 1, 0);
  next = setText(next, next.groups[0].bullets[0].id, "Rewrote it myself.");
  next = removeBullet(next, next.groups[1].bullets[1].id);
  const d = docToDraft(next, g.draft, g.alternatives.pool);
  assert.equal(d.roles[1].bullets[0].id, first.id);
  assert.equal(d.roles[1].bullets[0].sourceId, g.draft.roles[0].bullets[0].sourceId);
  assert.equal(d.roles[0].bullets[0].text, "Rewrote it myself.");
  assert.equal(d.roles[1].bullets.length, g.draft.roles[1].bullets.length);
});

test("a line replaced from the library takes that line's id as its source", () => {
  const { g, lib } = setup();
  const alts = resumeAlts(g.draft, g, lib);
  const line = g.draft.roles[0].bullets[0];
  const alt = alts[line.id]?.[0];
  assert.ok(alt, "the first line has alternatives");
  assert.equal(alt.source, "Senior Engineer, Acme");
  const d = docToDraft(setText(draftToDoc(g.draft), line.id, alt.text), g.draft, g.alternatives.pool);
  assert.equal(d.roles[0].bullets[0].sourceId, alt.id);
});

test("letters go to a Doc and back, and replacements keep the paragraph's part", () => {
  const { g } = setup();
  const doc = letterToDoc(g.letter);
  assert.deepEqual(docToLetter(doc, g.letter, g.alternatives.letter), g.letter);
  const alts = letterAlts(g.letter, g);
  for (const list of Object.values(alts)) assert.ok(list.every((a) => a.text));
});

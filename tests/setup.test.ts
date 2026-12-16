import { test } from "node:test";
import assert from "node:assert/strict";
import { emptyLibrary, newRole } from "../src/lib/engine/career.ts";
import { addLetterParagraph, addWording, removeVariant, removeWording, updateVariant, updateWording } from "../src/lib/engine/library-ops.ts";
import { addHeadline } from "../src/lib/engine/library-ops.ts";
import { setupComplete, setupSteps } from "../src/lib/engine/setup.ts";
import { generate } from "../src/lib/engine/generate.ts";
import { bulletChoices, choicesFor, replaceBullet, removeBullet } from "../src/lib/engine/edit.ts";
import { sampleLibrary, PLATFORM_POSTING } from "../src/lib/engine/samples.ts";

const done = (lib: ReturnType<typeof emptyLibrary>, backup: number | null = null) => Object.fromEntries(setupSteps(lib, backup).map((s) => [s.id, s.done]));

test("setup steps follow the library, not clicks", () => {
  let lib = emptyLibrary();
  assert.deepEqual(done(lib), { experience: false, contact: false, depth: false, letter: false, backup: false });
  lib.profile = { ...lib.profile, name: "Sam Example", email: "sam@example.com" };
  lib.roles = [newRole({ title: "Engineer", company: "Acme", start: "2020", end: "Present" }, ["Built a thing", "Fixed a thing"], "manual")];
  assert.deepEqual(done(lib), { experience: true, contact: true, depth: false, letter: false, backup: false });
  lib.roles = [newRole({ title: "Engineer", company: "Acme", start: "2020", end: "Present" }, ["a", "b", "c", "d", "e", "f"], "manual")];
  lib = addLetterParagraph(addLetterParagraph(lib, "I'd like to join {company}.", "opening"), "Thanks for reading.", "closing");
  const steps = setupSteps(lib, Date.now());
  assert.ok(steps.every((s) => s.done));
  assert.ok(setupComplete(steps));
  assert.ok(!setupComplete(setupSteps(lib, null)));
});

test("other wordings of a line: edit and remove; empty text removes", () => {
  let lib = sampleLibrary();
  const id = lib.roles[0].achievements[0].id;
  lib = addWording(lib, id, "Cut release time from two days to 30 minutes with Docker-based CI.", "");
  assert.equal(lib.roles[0].achievements[0].variants.length, 1);
  lib = updateWording(lib, id, 0, "Cut release time to 30 minutes.");
  assert.equal(lib.roles[0].achievements[0].variants[0].text, "Cut release time to 30 minutes.");
  assert.equal(updateWording(lib, id, 0, " ").roles[0].achievements[0].variants.length, 0);
  assert.equal(removeWording(lib, id, 0).roles[0].achievements[0].variants.length, 0);
});

test("headlines and summaries can be edited and removed", () => {
  let lib = addHeadline(emptyLibrary(), "Platform Engineer", "");
  const id = lib.headlines[0].id;
  lib = updateVariant(lib, "headlines", id, "  Senior   Platform Engineer ");
  assert.equal(lib.headlines[0].text, "Senior Platform Engineer");
  assert.equal(updateVariant(lib, "headlines", id, "").headlines.length, 0);
  assert.equal(removeVariant(lib, "headlines", id).headlines.length, 0);
});

test("another wording is offered next to its line, and only one wording of a line is used at a time", () => {
  let lib = sampleLibrary();
  const role = lib.roles[0];
  const line = role.achievements[0];
  lib = addWording(lib, line.id, "Brought release time down to 30 minutes with Docker-based CI.", "");
  const gen = generate(PLATFORM_POSTING, lib, { now: Date.UTC(2026, 11, 1) });
  const pool = gen.alternatives.pool[role.id];
  const wording = pool.find((a) => a.of === line.id)!;
  assert.ok(wording, "the wording is in the pool");
  assert.equal(wording.relevance, pool.find((a) => a.id === line.id)!.relevance);
  const draftRole = gen.draft.roles.find((r) => r.roleId === role.id)!;
  const onResume = draftRole.bullets.find((b) => b.sourceId === line.id);
  assert.ok(onResume, "the line itself is on the resume");
  assert.ok(!bulletChoices(pool, gen.draft).some((a) => a.of === line.id), "its other wording isn't offered while it's shown");
  const offered = choicesFor(pool, gen.draft, onResume);
  assert.equal(offered[0].of, line.id, "the line's own other wording is offered first");
  const swapped = replaceBullet(gen.draft, role.id, onResume.id, wording);
  assert.equal(swapped.roles.find((r) => r.roleId === role.id)!.bullets.find((b) => b.id === onResume.id)!.sourceId, line.id);
  const freed = removeBullet(gen.draft, role.id, onResume.id);
  assert.ok(bulletChoices(pool, freed).some((a) => a.of === line.id), "removing the line offers both wordings");
});

test("emptying a wording and then deleting it leaves the next wording alone (#123)", () => {
  let lib = sampleLibrary();
  const id = lib.roles[0].achievements[0].id;
  lib = addWording(lib, id, "First other wording of the release line.", "");
  lib = addWording(lib, id, "Second other wording of the release line.", "");
  const [v0] = lib.roles[0].achievements[0].variants;
  assert.notEqual(v0.at, lib.roles[0].achievements[0].variants[1].at);
  // The textarea's blur removes the emptied wording, then its delete button's click arrives.
  lib = updateWording(lib, id, 0, "");
  lib = removeWording(lib, id, 0, v0.at);
  assert.deepEqual(lib.roles[0].achievements[0].variants.map((v) => v.text), ["Second other wording of the release line."]);
});

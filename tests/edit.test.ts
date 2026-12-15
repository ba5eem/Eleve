import { test } from "node:test";
import assert from "node:assert/strict";
import { generate } from "../src/lib/engine/generate.ts";
import { draftToResume } from "../src/lib/engine/application.ts";
import { scoreResume } from "../src/lib/engine/score.ts";
import {
  addBullet, bulletChoices, editBullet, editLetterBlock, letterChoices, moveBullet, moveLetterBlock, pushUndo,
  removeBullet, removeLetterBlock, replaceBullet, replaceLetterBlock, setIncluded, usedSources,
} from "../src/lib/engine/edit.ts";
import { sampleLibrary, PLATFORM_POSTING } from "../src/lib/engine/samples.ts";

const NOW = Date.UTC(2026, 11, 1);
const lib = sampleLibrary();
const gen = generate(PLATFORM_POSTING, lib, { id: "t", now: NOW });
const role = gen.draft.roles[0];

test("the pool holds every line of a role, best first, and choices are the unused ones", () => {
  const pool = gen.alternatives.pool[role.roleId];
  const all = lib.roles.find((r) => r.id === role.roleId)!.achievements.filter((a) => a.text.trim());
  assert.equal(pool.length, all.length);
  assert.deepEqual([...pool].sort((a, b) => b.relevance - a.relevance), pool);
  const choices = bulletChoices(pool, gen.draft);
  assert.equal(choices.length, pool.length - role.bullets.length);
  assert.ok(choices.every((c) => !usedSources(gen.draft).has(c.id)));
  assert.deepEqual(choices, gen.alternatives.bullets[role.roleId], "matches the generator's own unused list");
});

test("swapping a line puts the library text in place and returns the old one to the choices", () => {
  const pool = gen.alternatives.pool[role.roleId];
  // The sample uses every line of the role, so free one first.
  const [first, target] = role.bullets;
  const start = removeBullet(gen.draft, role.roleId, first.id);
  const [alt] = bulletChoices(pool, start);
  assert.equal(alt.id, first.sourceId);
  const next = replaceBullet(start, role.roleId, target.id, alt);
  assert.equal(next.roles[0].bullets[0].text, alt.text);
  assert.equal(next.roles[0].bullets[0].sourceId, alt.id);
  assert.equal(next.roles[0].bullets.length, role.bullets.length - 1);
  assert.deepEqual(bulletChoices(pool, next).map((c) => c.id), [target.sourceId], "the swapped-out line can come back");
  assert.equal(start.roles[0].bullets[0].id, target.id, "the input is unchanged");
});

test("remove, add back, move and edit", () => {
  const [first, second] = role.bullets;
  let d = removeBullet(gen.draft, role.roleId, first.id);
  assert.equal(d.roles[0].bullets.length, role.bullets.length - 1);
  const back = bulletChoices(gen.alternatives.pool[role.roleId], d).find((c) => c.id === first.sourceId)!;
  d = addBullet(d, role.roleId, back);
  assert.equal(d.roles[0].bullets.at(-1)!.text, first.text);

  d = moveBullet(gen.draft, role.roleId, second.id, -1);
  assert.deepEqual(d.roles[0].bullets.slice(0, 2).map((b) => b.id), [second.id, first.id]);
  assert.deepEqual(moveBullet(gen.draft, role.roleId, first.id, -1).roles[0].bullets, role.bullets, "the top line can't move up");

  d = editBullet(gen.draft, role.roleId, first.id, "  Cut release time   to 30 minutes. ");
  assert.equal(d.roles[0].bullets[0].text, "Cut release time to 30 minutes.");
  assert.equal(d.roles[0].bullets[0].sourceId, first.sourceId);
  assert.equal(editBullet(gen.draft, role.roleId, first.id, "   ").roles[0].bullets.length, role.bullets.length - 1, "emptying a line removes it");
});

test("hiding a role takes it off the resume and lowers or keeps the score, never raises it", () => {
  const meta = { id: "t", job: { title: gen.job.title, company: gen.job.company, url: "", posting: PLATFORM_POSTING }, createdAt: NOW, updatedAt: NOW };
  const hidden = setIncluded(gen.draft, role.roleId, false);
  const resume = draftToResume(hidden, lib, meta);
  assert.equal(resume.experience.length, gen.resume.experience.length - 1);
  assert.ok(scoreResume(resume, gen.job).alignment <= gen.score.alignment);
  assert.equal(draftToResume(setIncluded(hidden, role.roleId, true), lib, meta).experience.length, gen.resume.experience.length);
});

test("letter blocks: swap for the user's paragraph, edit, move and remove", () => {
  const letter = gen.letter;
  const [a, b] = letter.blocks;
  const swapped = replaceLetterBlock(letter, a.id, { id: "p1", text: "My own opening." });
  assert.equal(swapped.blocks[0].source, "library");
  assert.equal(swapped.blocks[0].sourceId, "p1");
  assert.deepEqual(letterChoices([{ id: "p1", text: "x", relevance: 1, reasons: [] }, { id: "p2", text: "y", relevance: 1, reasons: [] }], swapped).map((c) => c.id), ["p2"]);
  assert.deepEqual(moveLetterBlock(letter, b.id, -1).blocks.slice(0, 2).map((x) => x.id), [b.id, a.id]);
  assert.equal(editLetterBlock(letter, a.id, "Edited.").blocks[0].text, "Edited.");
  assert.equal(removeLetterBlock(letter, a.id).blocks.length, letter.blocks.length - 1);
  assert.equal(editLetterBlock(letter, a.id, "  ").blocks.length, letter.blocks.length - 1);
});

test("the undo stack keeps the newest entries up to its limit", () => {
  let stack: { value: number; label: string }[] = [];
  for (let i = 0; i < 5; i++) stack = pushUndo(stack, i, `edit ${i}`, 3);
  assert.deepEqual(stack.map((s) => s.value), [2, 3, 4]);
});

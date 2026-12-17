import { test } from "node:test";
import assert from "node:assert/strict";
import { newRecord, open, parseReview, readRecord, reviewLines, reviewPrompt, seal, unlock, UnreadableReply } from "../src/app-state/owner-core.ts";
import type { Doc } from "../src/ui/doc.ts";

const doc: Doc = {
  singles: { summary: "I build backend services.", skills: "Node.js, PostgreSQL" },
  groups: [{ id: "r1", kind: "role", title: "Engineer", org: "Acme", dates: "2020 – 2024", bullets: [{ id: "b1", text: "Helped with the API." }, { id: "b2", text: "  " }] }],
};

test("the passphrase seals and opens the key; a wrong one doesn't", async () => {
  const { record, key } = await newRecord(" owner@example.com ", "correct horse battery");
  assert.equal(record.email, "owner@example.com");
  const sealed = await seal(key, "sk-ant-secret");
  assert.ok(!JSON.stringify(sealed).includes("secret"));
  const again = await unlock(record, "correct horse battery");
  assert.ok(again);
  assert.equal(await open(again!, sealed), "sk-ant-secret");
  assert.equal(await unlock(record, "wrong passphrase!!"), null);
});

test("a stored record is read back, and junk is ignored", async () => {
  const { record } = await newRecord("a@b.c", "a long passphrase");
  const back = readRecord(JSON.stringify({ ...record, model: { id: "m1", label: "Model one" } }));
  assert.deepEqual(back?.model, { id: "m1", label: "Model one" });
  assert.equal(back?.key, undefined);
  assert.equal(readRecord("{nope"), null);
  assert.equal(readRecord(JSON.stringify({ v: 2 })), null);
  assert.equal(readRecord(null), null);
});

test("the review prompt carries the posting and each non-blank line with its id", () => {
  assert.deepEqual(reviewLines(doc).map((l) => l.id), ["summary", "skills", "b1"]);
  const p = reviewPrompt("resume", "We need Go.", doc);
  assert.match(p, /We need Go\./);
  assert.match(p, /\[b1\] \(Engineer, Acme\) Helped with the API\./);
  assert.doesNotMatch(p, /\[b2\]/);
});

test("the reply is read robustly and kept to known lines", () => {
  const reply = 'Here you go:\n```json\n{"notes":[{"id":"b1","note":" Weak opening. ","suggestion":"Built the API."},{"id":"b1","note":"dup"},{"id":"zz","note":"unknown"},{"id":"summary","note":"First person.","suggestion":""},{"id":"skills"}]}\n```';
  assert.deepEqual(parseReview(reply, ["summary", "skills", "b1"]), [
    { id: "b1", note: "Weak opening.", suggestion: "Built the API." },
    { id: "summary", note: "First person." },
  ]);
  assert.deepEqual(parseReview('{"notes":[]}', ["b1"]), []);
  assert.throws(() => parseReview("Sorry, I can't.", ["b1"]), UnreadableReply);
  assert.throws(() => parseReview('{"notes": 3}', ["b1"]), UnreadableReply);
});

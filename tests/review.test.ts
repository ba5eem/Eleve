import { test } from "node:test";
import assert from "node:assert/strict";
import { problemMessage, problemOfStatus, readReview, reviewAlts, reviewedMessage, reviewLineNotes } from "../src/app-state/review.ts";
import { setText, type Alts, type Doc } from "../src/ui/doc.ts";

const doc: Doc = { singles: { summary: "I build things." }, groups: [{ id: "r1", kind: "role", title: "Engineer", org: "Acme", dates: "", bullets: [{ id: "b1", text: "Helped with the API." }] }] };
const alts: Alts = { b1: [{ id: "lib1", text: "Built the API.", source: "Engineer, Acme", matches: [], fit: "Good match" }] };
const reviewed = { snapshot: doc, notes: [{ id: "b1", note: "Say what you did.", suggestion: "Designed and shipped the billing API." }, { id: "summary", note: "Too vague." }] };

test("Claude's wording comes first under Replace, until the line changes", () => {
  assert.deepEqual(reviewAlts(alts, null, doc), alts);
  const out = reviewAlts(alts, reviewed, doc);
  assert.equal(out.b1[0].fit, "Suggested by Claude");
  assert.equal(out.b1[0].text, "Designed and shipped the billing API.");
  assert.equal(out.b1[1].id, "lib1");
  assert.equal(out.summary, undefined);
  const changed = setText(doc, "b1", "Something else.");
  assert.deepEqual(reviewAlts(alts, reviewed, changed), alts);
});

test("Claude's notes show under the lines it read", () => {
  assert.deepEqual(reviewLineNotes(reviewed, doc), { b1: "Claude: Say what you did. Its wording is first under Replace.", summary: "Claude: Too vague." });
  assert.deepEqual(Object.keys(reviewLineNotes(reviewed, setText(doc, "summary", "New."))), ["b1"]);
  assert.equal(reviewedMessage("line", reviewed.notes), "Claude marked 2 lines. Its wordings are first under Replace.");
  assert.equal(reviewedMessage("paragraph", []), "Claude has nothing to change.");
});

test("a reply is read without throwing, and failures have plain messages", () => {
  assert.deepEqual(readReview('{"notes":[{"id":"b1","note":"Fine."}]}', ["b1"]), { ok: true, notes: [{ id: "b1", note: "Fine." }] });
  assert.deepEqual(readReview("no json here", ["b1"]), { ok: false, problem: "Claude's reply couldn't be read. Try again." });
  assert.equal(problemOfStatus(401), "auth");
  assert.equal(problemOfStatus(429), "rateLimit");
  assert.equal(problemOfStatus(529), "server");
  assert.equal(problemOfStatus(400), "refused");
  assert.match(problemMessage("refused", 400), /\(400\)/);
  assert.match(problemMessage("auth"), /didn't accept this key/);
});

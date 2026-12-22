import { test } from "node:test";
import assert from "node:assert/strict";
import { docPage, dropItem, editItem, exportDoc, itemAction, replaceItem, saveDoc, scanCard, scanDoc, startDoc } from "../src/app-state/documents.ts";
import { createApplication } from "../src/lib/engine/application.ts";
import { generate } from "../src/lib/engine/generate.ts";
import { sampleLibrary, PLATFORM_POSTING } from "../src/lib/engine/samples.ts";
import { textOf, type Doc } from "../src/ui/doc.ts";
import { docMenu } from "../src/ui/doc-menu.ts";

const lib = sampleLibrary();
const app = createApplication(PLATFORM_POSTING, "doc-app");
const g = generate(PLATFORM_POSTING, lib, { id: app.id });

const commitOf = (o: ReturnType<typeof itemAction>): { doc: Doc; message: string } => {
  assert.equal(o.kind, "commit");
  return o as { doc: Doc; message: string };
};

test("a resume's menu choices move, remove and say where the line went", () => {
  const doc = startDoc("resume", app, g);
  const gi = doc.groups.findIndex((x) => x.bullets.length > 1);
  const [first, second] = doc.groups[gi].bullets;
  const down = commitOf(itemAction("resume", doc, first.id, "down"));
  assert.equal(down.doc.groups[gi].bullets[1].id, first.id);
  assert.equal(down.message, `Moved to ${doc.groups[gi].org}, line 2 of ${doc.groups[gi].bullets.length}.`);
  assert.equal(itemAction("resume", doc, doc.groups[0].bullets[0]?.id ?? "", "up").kind, "none");
  const removed = commitOf(itemAction("resume", doc, second.id, "remove"));
  assert.equal(removed.message, "Line removed.");
  assert.equal(textOf(removed.doc, second.id), "");
  assert.deepEqual(itemAction("resume", doc, first.id, "edit"), { kind: "edit", id: first.id });
  assert.deepEqual(itemAction("resume", doc, first.id, "replace"), { kind: "replace", id: first.id });
  const other = doc.groups.findIndex((_, i) => i !== gi);
  if (other >= 0) {
    const moved = commitOf(itemAction("resume", doc, first.id, `to:${other}`));
    const list = moved.doc.groups[other].bullets;
    assert.equal(list[list.length - 1].id, first.id);
  }
});

test("dropping a line where it already is changes nothing", () => {
  const doc = startDoc("resume", app, g);
  const gi = doc.groups.findIndex((x) => x.bullets.length);
  assert.equal(dropItem("resume", doc, doc.groups[gi].bullets[0].id, gi, 0).kind, "none");
});

test("edits are tidied, and an unchanged one changes nothing", () => {
  const doc = startDoc("letter", app, g);
  const p = doc.groups[0].bullets[0];
  const edited = commitOf(editItem("letter", doc, p.id, "  Hello   there. "));
  assert.equal(textOf(edited.doc, p.id), "Hello there.");
  assert.equal(edited.message, "Paragraph edited.");
  const emptied = commitOf(editItem("letter", doc, p.id, "   "));
  assert.equal(emptied.message, "Paragraph removed.", "clearing a line's text takes it off, with Undo");
  assert.ok(!emptied.doc.groups[0].bullets.some((b) => b.id === p.id));
  assert.equal(editItem("letter", doc, p.id, p.text).kind, "none");
  assert.equal(commitOf(replaceItem("letter", doc, p.id, "Another.")).message, "Paragraph replaced from your library.");
});

test("a saved document is what the next page and export are built from", () => {
  const doc = startDoc("resume", app, g);
  const changed = commitOf(editItem("resume", doc, "summary", "I build payment systems for {company}."));
  const saved = saveDoc("resume", app, g, changed.doc);
  assert.equal(saved.draft?.summary, "I build payment systems for {company}.");
  assert.deepEqual(startDoc("resume", saved, g), changed.doc);
  const out = exportDoc("resume", saved, g, lib);
  assert.ok(out.ok);
  if (out.ok) {
    assert.match(out.resume.basics.summary, new RegExp(`for ${app.job.company || "your team"}\\.`));
    assert.ok(out.fileBase.length > 0);
  }
  const blank = saveDoc("resume", app, g, commitOf(editItem("resume", doc, "summary", "I led {team_size} engineers.")).doc);
  assert.deepEqual(exportDoc("resume", blank, g, lib), { ok: false, problem: "Fill {team_size} in your resume first. Nothing was downloaded." });
  const letter = exportDoc("letter", app, g, lib);
  assert.ok(letter.ok && letter.fileBase.endsWith("-cover-letter") && letter.text.includes(g.letter.greeting));
});

test("the page has the heading, name and what each line can become", () => {
  const page = docPage("resume", app, g, lib);
  assert.equal(page.noun, "line");
  assert.equal(page.name, lib.profile.name || "Your name");
  assert.equal(page.title, `Your resume for ${app.job.company}`);
  assert.equal(typeof page.alts, "object");
  const letter = docPage("letter", app, g, lib);
  assert.equal(letter.noun, "paragraph");
  assert.equal(letter.greeting, g.letter.greeting);
});

test("the scan card follows the document: stale after a change, the changed line noted", () => {
  const doc = startDoc("resume", app, g);
  const { scan, app: scanned } = scanDoc("resume", app, g, lib, doc);
  assert.equal(scanned.scans?.resume, scan.score);
  const fresh = scanCard("line", scan, doc);
  assert.equal(fresh.stale, false);
  // The iPhone sends the document back re-encoded: other key order, no nulls. Still the same document.
  const reorder = (v: unknown): unknown =>
    Array.isArray(v) ? v.map(reorder) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).filter(([, x]) => x !== null).reverse().map(([k, x]) => [k, reorder(x)])) : v;
  assert.equal(scanCard("line", scan, reorder(doc) as typeof doc).stale, false);
  assert.equal(fresh.open.length, scan.flags.length);
  assert.equal(fresh.checks.length, scan.checks.length);
  const flagged = scan.flags[0];
  if (flagged) {
    const after = commitOf(editItem("resume", doc, flagged.id, "Rewrote it completely.")).doc;
    const card = scanCard("line", scan, after);
    assert.equal(card.stale, true);
    assert.equal(card.heading, "You've made changes since this scan");
    assert.deepEqual(card.notes[flagged.id], { text: "Changed since the scan. Re-scan to check it.", stale: true });
    assert.ok(!card.open.some((o) => o.id === flagged.id));
  }
});

test("the summary and skills can be taken off a resume, and a wording says where it came from (#196)", () => {
  const doc = startDoc("resume", app, g);
  const off = commitOf(itemAction("resume", doc, "summary", "remove"));
  assert.equal(off.message, "Summary removed.");
  assert.equal(off.doc.singles.summary, "");
  assert.equal(itemAction("resume", off.doc, "summary", "remove").kind, "none");
  const saved = saveDoc("resume", app, g, off.doc);
  const out = exportDoc("resume", saved, g, lib);
  assert.ok(out.ok && !out.resume.basics.summary);
  const menu = (d: typeof doc) => docMenu(d, "skills", {}).flatMap((s) => s.entries).find((e) => e.action === "remove");
  assert.equal(menu(doc)?.disabled, false);
  assert.equal(menu(commitOf(editItem("resume", doc, "skills", "")).doc)?.disabled, true);
  assert.equal(commitOf(replaceItem("resume", doc, "summary", "New words.", "Claude")).message, "Summary replaced with Claude's wording.");
  assert.equal(commitOf(replaceItem("resume", doc, "summary", "New words.", "Your summaries")).message, "Summary replaced from your library.");
});

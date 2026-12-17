import { test } from "node:test";
import assert from "node:assert/strict";
import { addLibraryLine, backupFile, editLibraryLine, libraryAction, libraryFilters, libraryMenu, libraryView, restoreFile, saveLibraryForm } from "../src/app-state/library.ts";
import { emptyLibrary } from "../src/lib/engine/career.ts";
import { createApplication } from "../src/lib/engine/application.ts";

function withRole() {
  const r = saveLibraryForm(emptyLibrary(), { kind: "role" }, { title: "Engineer", company: "Acme", start: "2020", end: "", location: "" });
  assert.equal(r.kind, "commit");
  const lib = r.kind === "commit" ? r.library : emptyLibrary();
  const roleId = lib.roles[0].id;
  const added = addLibraryLine(lib, `role:${roleId}`, "Built the billing API in Node.js.");
  return { lib: added.kind === "commit" ? added.library : lib, roleId };
}

test("a new role with no end date is current", () => {
  const { lib } = withRole();
  assert.equal(lib.roles[0].end, "Present");
  assert.equal(libraryView(lib).roles[0].dates, "2020 – Present");
});

test("a line's menu, marking it for review, and the filter counts", () => {
  const { lib } = withRole();
  const id = lib.roles[0].achievements[0].id;
  const menu = libraryMenu(libraryView(lib), id);
  assert.deepEqual(menu.map((s) => s.label ?? ""), ["", "Mark as", ""]);
  const out = libraryAction(lib, id, "status:review");
  assert.equal(out.kind, "commit");
  if (out.kind !== "commit") return;
  assert.match(out.message, /stays out of resumes/);
  const counts = Object.fromEntries(libraryFilters(libraryView(out.library)).map((f) => [f.id, f.n]));
  assert.equal(counts.review, 1);
  assert.equal(counts.ready, 0);
});

test("editing to the same text or nothing changes nothing; a repeat summary is refused", () => {
  const { lib, roleId } = withRole();
  const id = lib.roles[0].achievements[0].id;
  assert.equal(editLibraryLine(lib, id, "  Built the billing API in Node.js. ").kind, "none");
  assert.equal(editLibraryLine(lib, id, "   ").kind, "none");
  assert.equal(addLibraryLine(lib, `role:${roleId}`, "  ").kind, "none");
  const once = addLibraryLine(lib, "summary", "Backend engineer who ships.");
  assert.equal(once.kind, "commit");
  if (once.kind === "commit") assert.equal(addLibraryLine(once.library, "summary", "Backend engineer who ships.").kind, "note");
});

test("a backup restores into an empty device, and junk is refused", () => {
  const { lib } = withRole();
  const app = createApplication("Senior Engineer at Northwind. Node.js and PostgreSQL required.", "x1");
  const file = backupFile(lib, [app], Date.UTC(2026, 0, 2));
  assert.equal(file.name, "eleve-backup-2026-01-02.json");
  const r = restoreFile(emptyLibrary(), [], file.text);
  assert.ok(r.ok);
  if (!r.ok) return;
  assert.equal(r.library.roles.length, 1);
  assert.deepEqual(r.changed.map((a) => a.id), ["x1"]);
  assert.equal(restoreFile(lib, [], "nope").ok, false);
});

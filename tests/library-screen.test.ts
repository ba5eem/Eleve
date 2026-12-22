import { test } from "node:test";
import assert from "node:assert/strict";
import { addLibraryLine, backupFile, editLibraryLine, importLibrary, libraryAction, libraryFilters, libraryMenu, libraryView, markReviewed, readResumeText, restoreFile, saveLibraryForm, undoRestoredApps } from "../src/app-state/library.ts";
import { sampleResume } from "../src/lib/sample.ts";
import { toPlainText } from "../src/lib/export/text.ts";
import { emptyLibrary, usableLibrary } from "../src/lib/engine/career.ts";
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

test("a resume's text imports like a library file, with a preview first", () => {
  const r = readResumeText(toPlainText(sampleResume()));
  assert.ok(r.preview.ok && r.library);
  assert.equal(r.preview.format, "a resume, read on this device");
  assert.equal(r.preview.counts.find((c) => c.label === "roles")?.n, 3);
  assert.ok((r.preview.counts.find((c) => c.label === "resume lines")?.n ?? 0) >= 10);
  assert.ok(r.preview.notes[0].startsWith("Read from the resume's text"));
  const o = importLibrary(emptyLibrary(), r.library);
  assert.equal(o.kind, "commit");
  assert.equal(o.kind === "commit" && o.library.roles[0].company, "Northwind Analytics");
});

test("a resume with too little text, or nothing Elevé can place, says why", () => {
  const short = readResumeText("Alex Rivera\nEngineer");
  assert.equal(short.preview.ok, false);
  assert.match(short.preview.problem ?? "", /couldn't read much text/);
  const prose = readResumeText(Array(40).fill("lorem").join(" "));
  assert.equal(prose.library, null);
  assert.match(prose.preview.problem ?? "", /couldn't find roles, lines or skills/);
});

test("a resume whose bullet marks were lost (PDF, Word) still reads its lines as lines, not roles", () => {
  const text = "Alex Rivera\nalex@example.com\n\nEXPERIENCE\nSenior Software Engineer, Northwind Analytics Mar 2022 – Present | Remote\nLed the rebuild of the customer dashboard in React and Node.js, cutting page load time by 45%.\nMigrated legacy jQuery pages to React components, shrinking bundle size by 30%.\nSoftware Engineer, Bluefin Labs Jun 2019 – Feb 2022 | Austin, TX\nAutomated infrastructure provisioning with Bash and Ansible scripts.\n\nSKILLS\nJavaScript, Node.js, React, PostgreSQL, Docker, Bash, Ansible, Linux, Express, HTML, CSS, MySQL";
  const r = readResumeText(text);
  assert.ok(r.library);
  assert.deepEqual(r.library.roles.map((x) => [x.company, x.achievements.length]), [["Northwind Analytics", 2], ["Bluefin Labs", 1]]);
});

test("lines read from a resume wait for review, and don't hold back what's already in use (#159)", () => {
  const r = readResumeText(toPlainText(sampleResume()));
  assert.ok(r.library);
  assert.deepEqual(Object.keys(r.preview.statuses), ["review"]);
  const v = libraryView(r.library);
  assert.ok([...v.roles.flatMap((g) => g.lines), ...v.summaries, ...v.headlines, ...v.skills].every((x) => x.status === "review"));
  assert.equal(usableLibrary(r.library).roles.flatMap((x) => x.achievements).length, 0, "nothing goes on a resume yet");

  const skill = r.library.skills[0];
  const mine = { ...emptyLibrary(), skills: [skill] };
  const o = importLibrary({ ...mine, headlines: [{ id: "h", text: "Engineer", label: "" }] } as ReturnType<typeof emptyLibrary>, r.library);
  assert.ok(o.kind === "commit");
  const after = libraryView(o.library);
  assert.equal(after.skills.find((k) => k.name === skill)?.status, "ready", "a skill already here keeps its status");

  const all = markReviewed(o.library);
  assert.ok(all.kind === "commit");
  assert.equal(libraryFilters(libraryView(all.library)).find((f) => f.id === "review")?.n, 0);
  assert.equal(markReviewed(all.library).kind, "none");
});

test("undoing a restore puts the opportunities back too, except ones changed since (#194)", () => {
  const app = (id: string, updatedAt: number, title = id) => ({ ...createApplication("A posting that is long enough to be read as one.", id), updatedAt, job: { posting: "", title, company: "", url: "" } });
  const before = [app("mine", 1), app("old", 1, "before")];
  const restored = [app("old", 5, "from the backup"), app("new", 5), app("edited", 5)];
  const now = [app("later", 9), { ...app("edited", 8) }, restored[1], restored[0], before[0]];
  assert.deepEqual(undoRestoredApps(now, before, restored).map((a) => [a.id, a.job.title]), [["later", "later"], ["edited", "edited"], ["old", "before"], ["mine", "mine"]]);
});

test("a cover letter's paragraphs are read, held for review, and lose the old employer's name (#159)", () => {
  const opening = "I'm applying for the Backend Engineer role at Acme. I have built payment systems in Node.js for eight years, and most of that time was spent on reliability work.";
  const body = "At Northwind I led the move to PostgreSQL, which cut report times from hours to seconds. My team still uses the runbooks I wrote for it.";
  const closing = "I'd welcome a conversation about how I can help Acme. Thank you for reading this.";
  const word = ["Alex Rivera", "alex@example.com", "", "Dear Acme hiring team,", "", opening, "", body, "", closing, "", "Sincerely,", "Alex Rivera"].join("\n");
  const wrap = (t: string) => t.replace(/(.{1,60})(\s|$)/g, "$1\n").trim();
  const pdf = ["Alex Rivera", "Dear Acme hiring team,", wrap(opening), wrap(body), wrap(closing), "Best regards,", "Alex Rivera"].join("\n");
  for (const text of [word, pdf]) {
    const r = readResumeText(text);
    assert.ok(r.library && r.preview.ok);
    assert.deepEqual(r.library.letterParagraphs.map((p) => p.part), ["opening", "body", "closing"], text);
    assert.deepEqual(r.library.letterParagraphs.map((p) => p.text), [opening, body, closing].map((t) => t.replace("Acme", "{company}")));
    assert.equal(usableLibrary(r.library).letterParagraphs.length, 0);
    assert.equal(r.library.roles.length + r.library.skills.length, 0);
    const merged = importLibrary({ ...emptyLibrary(), headlines: [{ id: "h", text: "Engineer", label: "" }] } as ReturnType<typeof emptyLibrary>, r.library);
    assert.match(merged.kind === "commit" ? merged.message : "", /and 3 cover letter paragraphs/);
  }
  assert.equal(readResumeText(toPlainText(sampleResume())).library?.letterParagraphs.length, 0, "a resume isn't a letter");
  // A letter first, then the resume: neither import takes the other's place.
  const first = importLibrary(emptyLibrary(), readResumeText(word).library!);
  assert.ok(first.kind === "commit" && !libraryView(first.library).empty, "its paragraphs can be found and marked ready");
  const both = importLibrary(first.library, readResumeText(toPlainText(sampleResume())).library!);
  assert.ok(both.kind === "commit" && both.library.letterParagraphs.length === 3 && both.library.roles.length > 0);
  const untitled = readResumeText(word.replace("Dear Acme hiring team,", "Dear Hiring Manager,"));
  assert.match(untitled.library?.letterParagraphs[0].text ?? "", /role at Acme/, "a name it can't be sure of is left for the review");
});

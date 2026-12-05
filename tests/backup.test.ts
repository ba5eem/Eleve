import { test } from "node:test";
import assert from "node:assert/strict";
import { mergeApplications, normalizeApplication, readBackup, restoreMessage } from "../src/lib/engine/backup.ts";
import { createApplication } from "../src/lib/engine/application.ts";
import { allAchievements } from "../src/lib/engine/career.ts";
import { sampleLibrary, PLATFORM_POSTING } from "../src/lib/engine/samples.ts";
import { sampleResume } from "../src/lib/sample.ts";

const roundTrip = <T>(v: T): unknown => JSON.parse(JSON.stringify(v));

function legacyResume() {
  return { ...sampleResume(), label: "My resume", basics: { ...sampleResume().basics, name: "Sam Example", email: "sam@example.com" } };
}

test("a version 2 backup restores its library and applications", () => {
  const lib = sampleLibrary();
  const app = createApplication(PLATFORM_POSTING, "app1");
  const b = readBackup(roundTrip({ app: "eleve", version: 2, library: lib, applications: [app] }));
  assert.ok(b);
  assert.equal(b.format, "v2");
  assert.equal(allAchievements(b.library).length, allAchievements(lib).length);
  assert.equal(b.applications.length, 1);
  assert.deepEqual(b.applications[0], app);
});

test("a version 1 backup (resumes plus a snippet list) is migrated, not read as an empty library", () => {
  const b = readBackup(
    roundTrip({
      app: "eleve",
      resumes: [legacyResume()],
      library: [{ id: "s1", kind: "summary", text: "Engineer who likes tidy systems.", context: "", tags: [] }],
    }),
  );
  assert.ok(b);
  assert.equal(b.format, "v1");
  assert.equal(b.resumes, 1);
  assert.equal(b.library.profile.name, "Sam Example");
  assert.ok(b.library.roles.length > 0, "roles come from the resume");
  assert.ok(b.library.summaries.some((s) => /tidy systems/.test(s.text)), "snippets are kept");
});

test("version 1 backups with only resumes, a bare list, or one resume are accepted", () => {
  assert.equal(readBackup(roundTrip({ app: "eleve", resumes: [legacyResume()] }))?.resumes, 1);
  assert.equal(readBackup(roundTrip([legacyResume()]))?.resumes, 1);
  assert.equal(readBackup(roundTrip(legacyResume()))?.resumes, 1);
});

test("files that are not backups are refused", () => {
  for (const data of [null, 42, "text", {}, { app: "eleve" }, { library: "nope" }]) assert.equal(readBackup(data), null, JSON.stringify(data));
});

test("damaged applications are repaired or dropped", () => {
  assert.equal(normalizeApplication({ job: { posting: "x" } }), null, "no id");
  assert.equal(normalizeApplication("nope"), null);
  const app = normalizeApplication({ id: "a1", step: "warp", status: "won", draft: { roles: [{ title: "Engineer", bullets: [{ text: "Did a thing" }, 7] }] }, confirmed: { r1: ["e1", 3] } }, 1000);
  assert.ok(app);
  assert.equal(app.step, "job");
  assert.equal(app.furthest, "job");
  assert.equal(app.status, "draft");
  assert.equal(app.createdAt, 1000);
  assert.deepEqual(app.job, { title: "", company: "", url: "", posting: "" });
  assert.deepEqual(app.confirmed, { r1: ["e1"] });
  assert.equal(app.draft!.roles[0].bullets.length, 1);
  assert.deepEqual(app.draft!.skills, []);
  assert.deepEqual(app.versions, []);
});

test("restoring keeps local applications and only replaces them with newer copies", () => {
  const local = { ...createApplication(PLATFORM_POSTING, "a"), updatedAt: 200, job: { title: "Local", company: "", url: "", posting: "" } };
  const other = { ...createApplication(PLATFORM_POSTING, "b"), updatedAt: 100 };
  const older = { ...local, updatedAt: 100, job: { ...local.job, title: "Older" } };
  const r1 = mergeApplications([local, other], [older]);
  assert.equal(r1.added + r1.updated, 0);
  assert.equal(r1.apps.find((a) => a.id === "a")!.job.title, "Local");

  const newer = { ...local, updatedAt: 300, job: { ...local.job, title: "Newer" } };
  const fresh = { ...createApplication(PLATFORM_POSTING, "c"), updatedAt: 50 };
  const r2 = mergeApplications([local, other], [newer, fresh, fresh]);
  assert.equal(r2.added, 1);
  assert.equal(r2.updated, 1);
  assert.deepEqual(r2.apps.map((a) => a.id), ["c", "a", "b"]);
  assert.equal(r2.apps.find((a) => a.id === "a")!.job.title, "Newer");
});

test("the restore message says what changed", () => {
  const b = readBackup(roundTrip({ library: sampleLibrary(), applications: [] }))!;
  assert.equal(restoreMessage(b, 0, 0), "Restored your career library.");
  assert.equal(restoreMessage(b, 2, 1), "Restored your career library and added 2 applications, updated 1 application.");
  const v1 = readBackup(roundTrip([legacyResume()]))!;
  assert.equal(restoreMessage(v1, 0, 0), "Imported 1 resume into your career library.");
});

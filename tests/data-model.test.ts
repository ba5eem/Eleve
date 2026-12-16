import { test } from "node:test";
import assert from "node:assert/strict";
import {
  createApplication,
  freezePacket,
  migrateApplication,
  migrateStatus,
  needsMigration,
  setNotes,
  setStatus,
  STATUSES,
  statusSince,
} from "../src/lib/engine/application.ts";
import { backupProblem, BACKUP_VERSION, makeBackup, normalizeApplication, readBackup } from "../src/lib/engine/backup.ts";
import { emptyLibrary, mergeLibraries, normalizeLibrary } from "../src/lib/engine/career.ts";
import { addLetterParagraph, removeLetterParagraph, updateLetterParagraph } from "../src/lib/engine/library-ops.ts";
import { addSnapshot, hasContent, readSnapshots, SNAPSHOT_LIMIT } from "../src/lib/engine/snapshots.ts";
import { sampleLibrary, PLATFORM_POSTING } from "../src/lib/engine/samples.ts";
import { sampleResume } from "../src/lib/sample.ts";
import { createStores } from "../src/lib/state/stores.ts";

const roundTrip = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

test("the six statuses, in order", () => {
  assert.deepEqual(STATUSES.map((s) => s.id), ["saved", "applied", "interviewing", "offer", "rejected", "withdrawn"]);
  assert.equal(createApplication("x").status, "saved");
});

test("older statuses convert: draft and ready to Saved, closed to Rejected", () => {
  assert.equal(migrateStatus("draft"), "saved");
  assert.equal(migrateStatus("ready"), "saved");
  assert.equal(migrateStatus("closed"), "rejected");
  for (const s of STATUSES) assert.equal(migrateStatus(s.id), s.id);
  assert.equal(migrateStatus("nonsense"), "saved");
  assert.equal(migrateStatus(undefined), "saved");
});

test("an old application migrates its status and log and keeps everything else", () => {
  const a = createApplication(PLATFORM_POSTING, "old");
  const old = { ...a, status: "closed", statusLog: [{ status: "ready", at: 1 }, { status: "applied", at: 2 }, { status: "closed", at: 3 }], extraField: "kept" };
  assert.equal(needsMigration(old), true);
  const m = migrateApplication(old);
  assert.equal(m.status, "rejected");
  assert.deepEqual(m.statusLog, [{ status: "saved", at: 1 }, { status: "applied", at: 2 }, { status: "rejected", at: 3 }]);
  assert.equal(m.extraField, "kept");
  assert.equal(m.job.posting, PLATFORM_POSTING);
  assert.equal(statusSince(m as never), 3);
  assert.equal(old.status, "closed", "input is not changed");
  const current = createApplication("x");
  assert.equal(needsMigration(current), false);
  assert.equal(migrateApplication(current), current, "current data comes back unchanged");
});

test("the user can move a migrated Rejected to Withdrawn", () => {
  const m = migrateApplication({ ...createApplication("x"), status: "closed" } as never);
  const w = setStatus(m, "withdrawn", 10);
  assert.equal(w.status, "withdrawn");
  assert.equal(statusSince(w), 10);
});

test("notes and the sent packet are kept, frozen and restored", () => {
  let a = createApplication(PLATFORM_POSTING, "a1");
  a = setNotes(a, "Recruiter: Dana. Call Tuesday.", 5);
  assert.equal(a.notes, "Recruiter: Dana. Call Tuesday.");
  assert.equal(setNotes(a, a.notes!, 6), a, "same notes is a no-op");
  const resume = sampleResume();
  a = freezePacket(a, { via: "pdf", resume, letter: "Dear team,", alignment: 71, readiness: 88 }, 7);
  resume.basics.name = "Changed later";
  assert.notEqual(a.sent!.resume.basics.name, "Changed later", "later edits never change what was sent");
  assert.equal(a.sent!.at, 7);
  const back = normalizeApplication(roundTrip(a))!;
  assert.equal(back.notes, a.notes);
  assert.equal(back.sent!.letter, "Dear team,");
  assert.equal(back.sent!.via, "pdf");
  assert.equal(back.sent!.alignment, 71);
  assert.equal(back.sent!.resume.basics.name, a.sent!.resume.basics.name);
});

test("a damaged sent packet is dropped and counted", () => {
  const skipped = { count: 0 };
  const a = normalizeApplication({ ...roundTrip(createApplication("x", "z")), sent: { resume: { experience: "nope" } } }, 0, skipped)!;
  assert.equal(a.sent, undefined);
  assert.equal(skipped.count, 1);
});

test("letter paragraphs: added, deduplicated, edited, removed, and kept through normalize", () => {
  let lib = emptyLibrary();
  assert.deepEqual(lib.letterParagraphs, []);
  lib = addLetterParagraph(lib, "I led the move from a monolith to services on Kubernetes, cutting deploy time from an hour to eight minutes.", "body");
  lib = addLetterParagraph(lib, "I led the move from a monolith to services on Kubernetes, cutting deploy time from an hour to eight minutes!", "body");
  assert.equal(lib.letterParagraphs.length, 1, "a near-copy is not added");
  assert.ok(lib.letterParagraphs[0].skills.includes("Kubernetes"));
  const id = lib.letterParagraphs[0].id;
  lib = updateLetterParagraph(lib, id, { part: "opening" });
  assert.equal(lib.letterParagraphs[0].part, "opening");
  const back = normalizeLibrary(roundTrip(lib));
  assert.deepEqual(back.letterParagraphs, lib.letterParagraphs);
  lib = removeLetterParagraph(lib, id);
  assert.equal(lib.letterParagraphs.length, 0);
});

test("a library saved before letter paragraphs existed loads with none; a bad part becomes body", () => {
  const old = roundTrip(sampleLibrary()) as unknown as Record<string, unknown>;
  delete old.letterParagraphs;
  assert.deepEqual(normalizeLibrary(old).letterParagraphs, []);
  const odd = normalizeLibrary({ ...old, letterParagraphs: [{ id: "p", text: "Hello", part: "middle" }, { nope: 1 }] });
  assert.equal(odd.letterParagraphs.length, 1);
  assert.equal(odd.letterParagraphs[0].part, "body");
});

test("backups are written as version 3 and version 2 backups still restore, with statuses converted", () => {
  assert.equal(BACKUP_VERSION, 3);
  const lib = sampleLibrary();
  const app = { ...createApplication(PLATFORM_POSTING, "a2"), notes: "n" };
  const file = roundTrip(makeBackup(lib, [app], new Date(0)));
  assert.equal(file.version, 3);
  assert.equal(file.exportedAt, "1970-01-01T00:00:00.000Z");
  const b3 = readBackup(file)!;
  assert.equal(b3.format, "v3");
  assert.equal(b3.applications[0].notes, "n");
  const v2 = roundTrip({ app: "eleve", version: 2, library: lib, applications: [{ ...app, status: "ready", statusLog: [{ status: "draft", at: 1 }, { status: "ready", at: 2 }] }] });
  assert.equal(backupProblem(v2), null);
  const b2 = readBackup(v2)!;
  assert.equal(b2.format, "v2");
  assert.equal(b2.applications[0].status, "saved");
  assert.deepEqual(b2.applications[0].statusLog?.map((s) => s.status), ["saved", "saved"]);
  assert.match(backupProblem({ app: "eleve", version: 4, library: {} })!, /newer version/);
});

test("snapshots keep the newest five, copy their data, and survive storage", () => {
  const lib = sampleLibrary();
  const apps = [createApplication(PLATFORM_POSTING, "s1")];
  let list = addSnapshot([], lib, apps, "restore", 100);
  lib.profile.name = "Changed";
  assert.notEqual(list[0].library.profile.name, "Changed", "a snapshot is a copy");
  for (let i = 1; i <= 7; i++) list = addSnapshot(list, lib, apps, i % 2 ? "import" : "bulk-delete", 100 + i);
  assert.equal(list.length, SNAPSHOT_LIMIT);
  assert.equal(list[0].at, 107, "newest first");
  const back = readSnapshots(roundTrip([...list, { id: "bad" }, null, { ...list[0], reason: "unknown" }]));
  assert.equal(back.length, SNAPSHOT_LIMIT);
  assert.equal(back[0].applications[0].id, "s1");
  assert.deepEqual(readSnapshots("nope"), []);
});

test("stores saved at schema 2 load and convert their statuses", async () => {
  const saved = new Map<string, unknown>();
  const app = { ...roundTrip(createApplication(PLATFORM_POSTING, "legacy")), status: "closed", statusLog: [{ status: "closed", at: 9 }] };
  saved.set("eleve:applications:v2", { state: { apps: [app] }, version: 2 });
  const lib = roundTrip(sampleLibrary()) as unknown as Record<string, unknown>;
  delete lib.letterParagraphs;
  saved.set("eleve:career:v2", { state: { library: lib, migrated: true, migrationNote: null }, version: 2 });
  const storage = {
    getItem: async (k: string) => (saved.get(k) ?? null) as never,
    setItem: async (k: string, v: unknown) => void saved.set(k, v),
    removeItem: async (k: string) => void saved.delete(k),
  };
  const { useCareer, useApplications } = createStores(storage, async () => null);
  await useCareer.persist.rehydrate();
  await useApplications.persist.rehydrate();
  const apps = useApplications.getState().apps;
  assert.equal(apps.length, 1);
  assert.equal(apps[0].status, "rejected");
  assert.equal(apps[0].statusLog?.[0].status, "rejected");
  assert.equal(useCareer.getState().library.roles.length, sampleLibrary().roles.length);
  assert.deepEqual(useCareer.getState().library.letterParagraphs, []);
});

test("restoring a backup keeps cover letter paragraphs and skips near-duplicates (#90)", () => {
  let lib = addLetterParagraph(emptyLibrary(), "I led the move from a monolith to services on Kubernetes, cutting deploy time from an hour to eight minutes.", "body");
  const restored = readBackup(JSON.parse(JSON.stringify(makeBackup(lib, [], new Date(0)))))!;
  assert.equal(restored.library.letterParagraphs.length, 1);
  const merged = mergeLibraries(emptyLibrary(), restored.library).library;
  assert.equal(merged.letterParagraphs.length, 1);
  lib = addLetterParagraph(emptyLibrary(), "I led the move from a monolith to services on Kubernetes, cutting deploy time from an hour to eight minutes!", "body");
  assert.equal(mergeLibraries(lib, restored.library).library.letterParagraphs.length, 1);
});

test("snapshots count any library content and keep unique ids at the limit (#94)", () => {
  assert.equal(hasContent(emptyLibrary()), false);
  const lib = emptyLibrary();
  lib.profile.email = "a@b.c";
  assert.equal(hasContent(lib), true);
  assert.equal(hasContent(addLetterParagraph(emptyLibrary(), "Hello there, I am writing to apply.", "opening")), true);
  let list: ReturnType<typeof addSnapshot> = [];
  for (let i = 0; i < SNAPSHOT_LIMIT + 3; i++) list = addSnapshot(list, lib, [], "import", 1000);
  assert.equal(new Set(list.map((s) => s.id)).size, list.length);
});

test("an unsent application's edited letter survives a backup round trip (#116)", () => {
  const app = { ...createApplication(PLATFORM_POSTING, "l1"), letter: { greeting: "Hi,", signoff: "Best,", name: "Alex", blocks: [{ id: "b1", part: "body" as const, text: "Edited.", source: "library" as const }] } };
  const back = normalizeApplication(JSON.parse(JSON.stringify(app)), 0)!;
  assert.deepEqual(back.letter, app.letter);
  assert.equal(normalizeApplication({ ...app, letter: "nope" }, 0)!.letter, undefined);
});

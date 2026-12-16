import { test } from "node:test";
import assert from "node:assert/strict";
import { createApplication, followUpHint, freezePacket, setNotes, setStatus, type Application } from "../src/lib/engine/application.ts";
import { groupByStatus, matchesQuery, needsFollowUp, summary, timeline } from "../src/lib/engine/history.ts";
import { emptyResume } from "../src/lib/resume.ts";

const DAY = 86_400_000;
const T0 = Date.UTC(2026, 0, 5);

function app(title: string, company: string, at: number): Application {
  const a = createApplication(`${title}\n${company}\nWe need Kubernetes and Go.`);
  return { ...a, createdAt: at, updatedAt: at, job: { ...a.job, title, company } };
}

test("groups every status, newest change first, and search narrows all groups", () => {
  const a = setStatus(app("Platform Engineer", "Brightwave", T0), "applied", T0 + DAY);
  const b = setStatus(app("SRE", "Northwind", T0), "applied", T0 + 2 * DAY);
  const c = setNotes(app("Backend Engineer", "Acme", T0), "Recruiter: Dana, call Tuesday", T0 + 3 * DAY);
  const cols = groupByStatus([a, b, c]);
  assert.deepEqual(cols.map((x) => x.status), ["saved", "applied", "interviewing", "offer", "rejected", "withdrawn"]);
  assert.deepEqual(cols[1].apps.map((x) => x.job.company), ["Northwind", "Brightwave"]);
  assert.equal(cols[0].apps.length, 1);
  assert.deepEqual(groupByStatus([a, b, c], "dana").flatMap((x) => x.apps).map((x) => x.job.company), ["Acme"], "notes are searched");
  assert.deepEqual(groupByStatus([a, b, c], "engineer bright").flatMap((x) => x.apps).map((x) => x.job.company), ["Brightwave"], "every word must match");
  assert.ok(matchesQuery(a, "kubernetes"), "the posting is searched");
  assert.ok(matchesQuery(a, "  "));
  assert.deepEqual(summary([a, b, setStatus(c, "rejected", T0)]), { active: 2, closed: 1 });
});

test("follow-ups list only waiting applications, longest wait first", () => {
  const a = setStatus(app("A", "One", T0), "applied", T0);
  const b = setStatus(app("B", "Two", T0), "applied", T0 + 2 * DAY);
  const c = setStatus(app("C", "Three", T0), "applied", T0 + 9 * DAY);
  const d = setStatus(setStatus(app("D", "Four", T0), "applied", T0), "offer", T0 + DAY);
  const due = needsFollowUp([c, b, a, d], T0 + 10 * DAY);
  assert.deepEqual(due.map((x) => x.app.job.company), ["One", "Two"]);
  assert.match(due[0].hint, /Applied 10 days ago/);
});

test("the timeline shows start, each status and the send, oldest first", () => {
  let a = app("Platform Engineer", "Brightwave", T0);
  a = setStatus(a, "saved", T0); // no change: status is already saved
  a = freezePacket(a, { via: "pdf", resume: emptyResume(), letter: "Hi", alignment: 80, readiness: 90 }, T0 + 1000 * 60);
  a = setStatus(a, "applied", T0 + 1000 * 60);
  a = setStatus(a, "interviewing", T0 + 5 * DAY);
  const t = timeline(a);
  assert.deepEqual(t.map((e) => e.label), ["Started", "Packet downloaded as PDF", "Marked Applied", "Marked Interviewing"]);
  assert.equal(t[3].status, "interviewing");

  // A log entry for Saved written when the application was created isn't a separate event.
  const b = { ...app("X", "Y", T0), statusLog: [{ status: "saved" as const, at: T0 + 10 }] };
  assert.deepEqual(timeline(b).map((e) => e.label), ["Started"]);
});

test("a new saved application with a sent packet gets its follow-up nudge (#93)", () => {
  const app = freezePacket(createApplication("Engineer at Acme", "n1"), { via: "copy", resume: emptyResume(), letter: "", alignment: 50, readiness: 50 }, 1000);
  assert.equal(app.statusLog, undefined);
  assert.match(followUpHint(app, 1000 + 5 * 86_400_000) ?? "", /^Saved 5 days ago/);
});

test("follow-ups are ordered by the same wait their hint shows (#133)", () => {
  const day = 86_400_000;
  const a = { ...createApplication("A at Acme", "a"), status: "applied" as const, statusLog: [{ status: "applied" as const, at: 0 }, { status: "saved" as const, at: 30 * day }] };
  const b = { ...createApplication("B at Bolt", "b"), status: "applied" as const, statusLog: [{ status: "applied" as const, at: 10 * day }] };
  const list = needsFollowUp([b, a], 40 * day);
  assert.deepEqual(list.map((x) => x.app.id), ["a", "b"]);
});

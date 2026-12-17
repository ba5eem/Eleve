import { test } from "node:test";
import assert from "node:assert/strict";
import type { Draft } from "../src/lib/engine/application.ts";
import type { Letter } from "../src/lib/engine/generate.ts";
import { moveBulletTo } from "../src/lib/engine/edit.ts";
import { moveAchievement } from "../src/lib/engine/library-ops.ts";
import { emptyLibrary, newRole, newAchievement } from "../src/lib/engine/career.ts";
import { resumeLineFlags, scanLetter } from "../src/lib/engine/scan.ts";

const draft = (): Draft => ({
  headline: "Engineer",
  summary: "I build services.",
  roles: [
    { roleId: "r1", title: "Engineer", company: "A", location: "", start: "2020", end: "Present", include: true, bullets: [{ id: "b1", text: "Cut latency 50%." }, { id: "b2", text: "Helped the team ship releases." }] },
    { roleId: "r2", title: "Developer", company: "B", location: "", start: "2018", end: "2020", include: true, bullets: [{ id: "b3", text: "Built 3 apps." }] },
  ],
  projects: [{ projectId: "p1", name: "Tool", link: "", description: "", include: true, bullets: [] }],
  skills: ["Node.js", "PostgreSQL"],
  credentials: [],
});

test("moveBulletTo moves a line between roles at the given position", () => {
  const d = moveBulletTo(draft(), "b2", "r2", 0);
  assert.deepEqual(d.roles[0].bullets.map((b) => b.id), ["b1"]);
  assert.deepEqual(d.roles[1].bullets.map((b) => b.id), ["b2", "b3"]);
  const p = moveBulletTo(draft(), "b1", "p1", 5);
  assert.deepEqual(p.projects[0].bullets.map((b) => b.id), ["b1"]);
  const same = moveBulletTo(draft(), "b1", "r1", 1);
  assert.deepEqual(same.roles[0].bullets.map((b) => b.id), ["b2", "b1"]);
});

test("moveBulletTo leaves the draft alone for unknown lines or targets", () => {
  const d = draft();
  assert.equal(moveBulletTo(d, "nope", "r2", 0), d);
  assert.equal(moveBulletTo(d, "b1", "nope", 0), d);
});

test("moveAchievement moves an unassigned line to a role", () => {
  const lib = emptyLibrary();
  const role = newRole({ company: "A", title: "Engineer" }, ["Shipped 4 things."]);
  const loose = newAchievement("Wrote the indexing guide.", "manual");
  lib.roles.push(role);
  lib.loose.push(loose);
  const next = moveAchievement(lib, loose.id, { kind: "role", id: role.id });
  assert.equal(next.loose.length, 0);
  assert.deepEqual(next.roles[0].achievements.map((a) => a.text), ["Shipped 4 things.", "Wrote the indexing guide."]);
  assert.equal(moveAchievement(lib, loose.id, { kind: "role", id: "missing" }), lib);
});

test("resumeLineFlags notes weak openings, first person and missing skills, and leaves numberless lines to the page checks", () => {
  const flags = resumeLineFlags(draft(), { requiredSkills: ["Node.js", "AWS"], preferredSkills: ["Kubernetes"] });
  const by = Object.fromEntries(flags.map((f) => [f.id, f.notes]));
  assert.ok(by.summary[0].includes("first person"));
  assert.equal(by.b2.length, 1);
  assert.equal(by.b1, undefined);
  assert.equal(by.skills.length, 2);
  assert.ok(by.skills[0].startsWith("AWS"));
  assert.deepEqual(flags.map((f) => f.id), ["summary", "b2", "skills"]);
});

test("scanLetter flags a stock opening, a missing ask and blanks", () => {
  const letter: Letter = {
    greeting: "Dear team,",
    signoff: "Best,",
    name: "Sam",
    blocks: [
      { id: "o", part: "opening", text: "I am writing to apply for the role.", source: "library" },
      { id: "b", part: "body", text: "At A I cut latency 50% on Node.js services for {team}.", source: "library" },
      { id: "c", part: "closing", text: "Thank you for your time.", source: "library" },
    ],
  };
  const r = scanLetter(letter, { company: "Lumen", requiredSkills: ["Node.js"] });
  assert.deepEqual(r.flags.map((f) => f.id), ["o", "c", "b"]);
  assert.equal(r.checks.find((c) => c.id === "company")!.status, "fail");
  assert.equal(r.checks.find((c) => c.id === "blanks")!.status, "fail");
  assert.ok(r.score < 80);
});

import { addCredential, addProject, addRole, removeCredential, removeProject, removeRole, setProfile, updateRole } from "../src/lib/engine/library-ops.ts";

test("roles, projects, credentials and the profile can be typed in", () => {
  let lib = emptyLibrary();
  const a = addRole(lib, { title: " Engineer ", company: "Acme", location: "", start: "2018", end: "2020" });
  lib = a.library;
  assert.equal(lib.roles[0].title, "Engineer");
  const b = addRole(lib, { title: "Lead", company: "Beta", location: "Remote", start: "2021", end: "Present" });
  lib = b.library;
  assert.deepEqual(lib.roles.map((r) => r.company), ["Beta", "Acme"], "newest first");
  lib = updateRole(lib, a.role.id, { end: "2022" });
  assert.equal(lib.roles.find((r) => r.id === a.role.id)!.end, "2022");
  lib.roles[0].achievements.push(newAchievement("Shipped 2 things.", "manual"));
  lib = removeRole(lib, b.role.id);
  assert.equal(lib.roles.length, 1);
  assert.deepEqual(lib.loose.map((x) => x.text), ["Shipped 2 things."], "a removed role's lines are kept");
  const p = addProject(lib, { name: "Tool", link: "", description: "A CLI" });
  lib = removeProject(p.library, p.project.id);
  assert.equal(lib.projects.length, 0);
  lib = addCredential(lib, { kind: "education", title: "B.S.", org: "State", year: "2016" });
  assert.equal(addCredential(lib, { kind: "education", title: " ", org: "", year: "" }), lib);
  lib = removeCredential(lib, lib.credentials[0].id);
  assert.equal(lib.credentials.length, 0);
  lib = setProfile(lib, { name: " Sam  Lee ", email: "sam@example.com", phone: "", location: "Cebu", links: ["github.com/sam", " ", "github.com/sam"] });
  assert.deepEqual(lib.profile, { name: "Sam Lee", email: "sam@example.com", phone: "", location: "Cebu", links: ["github.com/sam"] });
});

import { blanksIn } from "../src/lib/engine/scan.ts";

test("blanksIn finds blanks still to fill, not the ones filled per job", () => {
  assert.deepEqual(blanksIn("Dear {manager_name}, I love {company} and the {role}. {manager_name}"), ["manager_name"]);
  assert.deepEqual(blanksIn("No blanks {here is not one}"), []);
});

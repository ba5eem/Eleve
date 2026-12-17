import { test } from "node:test";
import assert from "node:assert/strict";
import { contentImportNote, formatContentDate, isContentLibrary, libraryFromContentLibrary } from "../src/lib/engine/content-library.ts";
import { allAchievements, emptyLibrary, mergeLibraries, normalizeLibrary } from "../src/lib/engine/career.ts";
import { removeTag, setTagStatus } from "../src/lib/engine/library-ops.ts";
import { isHeld, usableLibrary } from "../src/lib/engine/career.ts";
import { generate } from "../src/lib/engine/generate.ts";

/** A small, fictional career content library in the exported format. */
function fixture() {
  return {
    schema_version: "1.0.0",
    library_type: "eleve_career_content_library",
    usage_rules: { default_include_statuses: ["ready"], exclude_statuses: ["review", "planned"] },
    profile: {
      name: "Sam Example",
      location: { country: "Canada", region: "Ontario", precision: "regional" },
      contact: { email: "sam@example.com", linkedin: "https://linkedin.com/in/sam-example", github: "https://github.com/sam-example", personal_website: "" },
    },
    employment_history: [
      { id: "job_now", organization: "Northwind", title: "Senior Engineer", start: "2021-03", end: null, status: "ready", accomplishment_ids: ["a_api"] },
      { id: "job_old", organization: "Acme", title: "Engineer", start: "2017-06", end: "2021-02", status: "ready", accomplishment_ids: [] },
      { id: "job_maybe", organization: "Globex", title: "Contractor", start: "2016", end: "2017", status: "review", accomplishment_ids: [] },
    ],
    accomplishments: [
      {
        id: "a_api",
        title: "API latency",
        employment_id: "job_now",
        status: "ready",
        keywords: ["Node.js", "PostgreSQL", "latency"],
        content: {
          resume_bullets: [
            { id: "b1", focus: "backend", text: "Cut API latency by 40% by rewriting PostgreSQL queries in the Node.js service." },
            { id: "b2", focus: "leadership", text: "Led a performance effort that cut API latency by 40%." },
          ],
          cover_letter: [{ id: "c1", focus: "backend", text: "At Northwind I cut API latency by 40% by rewriting slow queries." }],
        },
      },
      {
        id: "a_side",
        title: "Volunteer site",
        employment_id: null,
        status: "ready",
        keywords: [],
        content: { resume_bullets: [{ id: "b3", text: "Built a volunteer scheduling site used by 30 people." }], cover_letter: [] },
      },
      { id: "a_unsure", title: "Unsure", employment_id: "job_now", status: "review", content: { resume_bullets: [{ id: "b4", text: "Something unconfirmed." }] } },
    ],
    projects: [
      { id: "p1", title: "Tidy", status: "ready", description: "A note-taking app.", links: ["https://tidy.example.com"], keywords: ["React"], content: { resume_bullets: [{ id: "pb1", text: "Shipped a React note-taking app." }], cover_letter: [] } },
      { id: "p2", title: "Someday", status: "planned", description: "An idea.", links: [], content: { resume_bullets: [{ id: "pb2", text: "Will build a thing." }] } },
    ],
    professional_headlines: [{ id: "h1", text: "Backend engineer", relevant_roles: ["Backend Engineer"], status: "ready" }],
    professional_summaries: [{ id: "s1", text: "Backend engineer who makes slow systems fast.", relevant_roles: ["Backend Engineer"], status: "ready" }],
    technical_skills: [
      { id: "k1", name: "Node.js", status: "ready", keyword_eligible: true },
      { id: "k2", name: "Kubernetes", status: "planned", keyword_eligible: true },
      { id: "k3", name: "Rust", status: "ready", keyword_eligible: false },
    ],
    cover_letter_openings: [
      { id: "o1", text: "I am applying for the {{role}} position at {{company}}.", status: "ready", placeholders: ["role", "company"] },
      { id: "o2", text: "Dear {{hiring_manager}}, I am applying.", status: "ready", placeholders: ["hiring_manager"] },
    ],
    cover_letter_closings: [{ id: "cl1", text: "Thank you for considering my application.", status: "ready" }],
    education_and_certifications: [
      { id: "e1", type: "education", name: "BSc Computer Science", start: "2012", end: "2016", status: "ready" },
      { id: "e2", type: "certification_study", name: "Cloud Architect", status: "ready" },
      { id: "e3", type: "certification", name: "Old cert", status: "review" },
    ],
    interview_stories: [{ id: "i1", situation: "x", status: "ready" }],
  };
}

test("recognizes career content library files", () => {
  assert.ok(isContentLibrary(fixture()));
  assert.ok(!isContentLibrary({ app: "eleve", version: 3, library: {} }));
  assert.ok(!isContentLibrary(null));
  assert.ok(!isContentLibrary([]));
});

test("dates read as resume dates", () => {
  assert.equal(formatContentDate("2025-04"), "Apr 2025");
  assert.equal(formatContentDate("2019"), "2019");
  assert.equal(formatContentDate(null), "");
});

test("imports every record whatever its status, keeping the status as a tag", () => {
  const { library: lib, statuses, notImported, empty } = libraryFromContentLibrary(fixture());
  assert.equal(lib.profile.name, "Sam Example");
  assert.equal(lib.profile.email, "sam@example.com");
  assert.equal(lib.profile.location, "Ontario, Canada");
  assert.deepEqual(lib.profile.links, ["https://linkedin.com/in/sam-example", "https://github.com/sam-example"]);

  assert.deepEqual(lib.roles.map((r) => [r.company, r.start, r.end, r.tags]), [
    ["Northwind", "Mar 2021", "Present", ["status: ready"]],
    ["Acme", "Jun 2017", "Feb 2021", ["status: ready"]],
    ["Globex", "2016", "2017", ["status: review"]],
  ]);
  const now = lib.roles[0];
  assert.deepEqual(now.achievements.map((a) => [a.text, a.tags]), [
    ["Cut API latency by 40% by rewriting PostgreSQL queries in the Node.js service.", ["status: ready"]],
    ["Something unconfirmed.", ["status: review"]],
  ]);
  assert.deepEqual(now.achievements[0].variants.map((v) => v.text), ["Led a performance effort that cut API latency by 40%."], "other bullets are wordings, not new lines");
  assert.ok(now.achievements[0].skills.includes("PostgreSQL"));

  assert.deepEqual(lib.loose.map((a) => [a.text, a.tags]), [["Built a volunteer scheduling site used by 30 people.", ["status: ready", "no employer"]]], "no employer means unattached");
  assert.deepEqual(lib.projects.map((p) => [p.name, p.tags]), [["Tidy", ["status: ready"]], ["Someday", ["status: planned"]]]);
  assert.deepEqual(lib.skills, ["Node.js", "Kubernetes", "Rust"]);
  assert.deepEqual(lib.skillTags?.["kubernetes"], ["status: planned"]);
  assert.deepEqual(lib.skillTags?.["rust"], ["status: ready", "not keyword-eligible"]);
  assert.deepEqual(lib.credentials.map((c) => [c.title, c.year, c.tags]), [
    ["BSc Computer Science", "2016", ["status: ready", "2012–2016"]],
    ["Cloud Architect", "", ["status: ready", "type: certification study"]],
    ["Old cert", "", ["status: review"]],
  ]);
  assert.equal(lib.headlines.length, 1);
  assert.equal(lib.summaries.length, 1);

  const byPart = (part: string) => lib.letterParagraphs.filter((p) => p.part === part).map((p) => [p.text, p.tags]);
  assert.deepEqual(byPart("opening"), [
    ["I am applying for the {role} position at {company}.", ["status: ready"]],
    ["Dear {hiring_manager}, I am applying.", ["status: ready", "fill in: hiring_manager"]],
  ]);
  assert.deepEqual(byPart("body"), [
    ["At Northwind I cut API latency by 40% by rewriting slow queries.", ["status: ready"]],
    ["x", ["status: review", "interview story"]],
  ]);
  assert.deepEqual(byPart("closing"), [["Thank you for considering my application.", ["status: ready"]]]);

  assert.equal(statuses.review, 3);
  assert.equal(statuses.planned, 2);
  assert.deepEqual(notImported, []);
  assert.equal(empty, 0);
  assert.match(contentImportNote({ statuses, notImported, empty })[0], /3 marked review and 2 marked planned/);
});

test("sections with no place in the library are named, never dropped quietly", () => {
  const r = libraryFromContentLibrary({ ...fixture(), supporting_evidence: [{ id: "e", url: "https://x.example" }], review_queue: [], statistics: { sources: 3 } });
  assert.deepEqual(r.notImported, [{ section: "supporting_evidence", count: 1 }]);
  assert.ok(contentImportNote(r).some((n) => /supporting evidence \(1\)/.test(n)));
});

test("tags survive a backup round trip and can be removed", () => {
  const { library } = libraryFromContentLibrary(fixture());
  const restored = normalizeLibrary(JSON.parse(JSON.stringify(library)));
  assert.deepEqual(restored.roles[2].tags, ["status: review"]);
  assert.deepEqual(restored.skillTags?.["kubernetes"], ["status: planned"]);
  const id = restored.roles[0].achievements[1].id;
  const cleared = removeTag(restored, { kind: "achievement", id }, "status: review");
  assert.equal(cleared.roles[0].achievements[1].tags, undefined);
  const noSkillTag = removeTag(restored, { kind: "skill", skill: "Kubernetes" }, "status: planned");
  assert.equal(noSkillTag.skillTags?.["kubernetes"], undefined);
});

test("merging an import keeps letter paragraphs and skips repeats", () => {
  const { library } = libraryFromContentLibrary(fixture());
  const first = mergeLibraries(emptyLibrary(), library);
  assert.equal(first.report.letterParagraphsAdded, 5);
  assert.equal(first.library.letterParagraphs.length, 5);
  const again = mergeLibraries(first.library, libraryFromContentLibrary(fixture()).library);
  assert.equal(again.report.letterParagraphsAdded, 0);
  assert.equal(again.report.achievementsAdded, 0);
  assert.equal(allAchievements(again.library).length, allAchievements(first.library).length);
});

test("items marked review or planned stay out of packets until their status changes", () => {
  const { library } = libraryFromContentLibrary(fixture());
  const usable = usableLibrary(library);
  assert.deepEqual(usable.roles.map((r) => r.company), ["Northwind", "Acme"], "the review role is held back");
  assert.deepEqual(usable.roles[0].achievements.map((a) => a.text), ["Cut API latency by 40% by rewriting PostgreSQL queries in the Node.js service."]);
  assert.deepEqual(usable.projects.map((p) => p.name), ["Tidy"]);
  assert.deepEqual(usable.skills, ["Node.js", "Rust"]);
  assert.deepEqual(usable.credentials.map((c) => c.title), ["BSc Computer Science", "Cloud Architect"]);
  assert.ok(!usable.letterParagraphs.some((p) => p.text.includes("{hiring_manager}")), "unfillable placeholders are held back");
  assert.equal(library.roles.length, 3, "the library itself keeps everything");

  const posting = "Senior Backend Engineer at Initech. Requirements: Kubernetes, Node.js, PostgreSQL.";
  const before = generate(posting, library);
  assert.ok(!before.draft.roles.some((r) => r.company === "Globex"));
  assert.ok(!before.draft.skills.includes("Kubernetes"));
  assert.ok(!JSON.stringify(before.draft).includes("Something unconfirmed"));

  // Once the work is done, marking it ready (or done) lets packets use it.
  let lib = setTagStatus(library, { kind: "skill", skill: "Kubernetes" }, "done");
  const unsure = lib.roles[0].achievements[1].id;
  lib = setTagStatus(lib, { kind: "achievement", id: unsure }, "ready");
  assert.deepEqual(lib.skillTags?.["kubernetes"], ["status: done"]);
  assert.equal(isHeld(lib.roles[0].achievements[1].tags), false);
  const after = generate(posting, lib);
  assert.ok(after.draft.skills.includes("Kubernetes"));
  assert.ok(usableLibrary(lib).roles[0].achievements.some((a) => a.id === unsure));
});

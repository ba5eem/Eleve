import { test } from "node:test";
import assert from "node:assert/strict";
import { excludedMessage, formatContentDate, isContentLibrary, libraryFromContentLibrary } from "../src/lib/engine/content-library.ts";
import { allAchievements, emptyLibrary, mergeLibraries } from "../src/lib/engine/career.ts";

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

test("imports only ready records, with roles, wordings and letter paragraphs", () => {
  const { library: lib, excluded } = libraryFromContentLibrary(fixture());
  assert.equal(lib.profile.name, "Sam Example");
  assert.equal(lib.profile.email, "sam@example.com");
  assert.equal(lib.profile.location, "Ontario, Canada");
  assert.deepEqual(lib.profile.links, ["https://linkedin.com/in/sam-example", "https://github.com/sam-example"]);

  assert.deepEqual(lib.roles.map((r) => [r.company, r.start, r.end]), [["Northwind", "Mar 2021", "Present"], ["Acme", "Jun 2017", "Feb 2021"]]);
  const now = lib.roles[0];
  assert.equal(now.achievements.length, 1, "the review accomplishment is left out");
  assert.match(now.achievements[0].text, /Cut API latency/);
  assert.deepEqual(now.achievements[0].variants.map((v) => v.text), ["Led a performance effort that cut API latency by 40%."], "other bullets are wordings, not new lines");
  assert.ok(now.achievements[0].skills.includes("PostgreSQL"));

  assert.deepEqual(lib.loose.map((a) => a.text), ["Built a volunteer scheduling site used by 30 people."], "no employer means unattached");
  assert.deepEqual(lib.projects.map((p) => [p.name, p.link, p.achievements.length]), [["Tidy", "https://tidy.example.com", 1]]);
  assert.deepEqual(lib.skills, ["Node.js"]);
  assert.deepEqual(lib.credentials.map((c) => [c.kind, c.title, c.year]), [["education", "BSc Computer Science", "2016"]]);
  assert.equal(lib.headlines.length, 1);
  assert.equal(lib.summaries.length, 1);

  const byPart = (part: string) => lib.letterParagraphs.filter((p) => p.part === part).map((p) => p.text);
  assert.deepEqual(byPart("opening"), ["I am applying for the {role} position at {company}."], "placeholders converted; unfillable ones skipped");
  assert.deepEqual(byPart("body"), ["At Northwind I cut API latency by 40% by rewriting slow queries."]);
  assert.deepEqual(byPart("closing"), ["Thank you for considering my application."]);

  assert.deepEqual(excluded, { review: 3, planned: 2 });
  assert.match(excludedMessage(excluded), /Left out 5 records/);
});

test("merging an import keeps letter paragraphs and skips repeats", () => {
  const { library } = libraryFromContentLibrary(fixture());
  const first = mergeLibraries(emptyLibrary(), library);
  assert.equal(first.report.letterParagraphsAdded, 3);
  assert.equal(first.library.letterParagraphs.length, 3);
  const again = mergeLibraries(first.library, libraryFromContentLibrary(fixture()).library);
  assert.equal(again.report.letterParagraphsAdded, 0);
  assert.equal(again.report.achievementsAdded, 0);
  assert.equal(allAchievements(again.library).length, allAchievements(first.library).length);
});

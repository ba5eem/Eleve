import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { isContentLibrary, libraryFromContentLibrary } from "../src/lib/engine/content-library.ts";
import { usableLibrary } from "../src/lib/engine/career.ts";

const guide = readFileSync(new URL("../docs/LIBRARY-FORMAT.md", import.meta.url), "utf8");
const schema = JSON.parse(readFileSync(new URL("../public/schema/career-library-1.0.json", import.meta.url), "utf8"));

test("the guide's example imports as the guide says", () => {
  const block = guide.match(/```json\n([\s\S]*?)```/);
  assert.ok(block);
  const data = JSON.parse(block[1]);
  assert.ok(isContentLibrary(data));
  const r = libraryFromContentLibrary(data);
  const lib = r.library;
  assert.equal(lib.profile.name, "Jordan Example");
  assert.deepEqual(lib.profile.links, ["linkedin.com/in/jordan-example"]);
  assert.equal(lib.roles.length, 1);
  assert.equal(lib.roles[0].end, "Present");
  assert.equal(lib.roles[0].start, "Mar 2021");
  assert.equal(lib.roles[0].achievements.length, 1);
  assert.equal(lib.roles[0].achievements[0].variants.length, 1);
  assert.equal(lib.loose.length, 0);
  assert.equal(lib.letterParagraphs.length, 2);
  assert.deepEqual(usableLibrary(lib).skills, ["Node.js"]);
  assert.deepEqual(r.notImported, []);
});

test("the schema names every section the importer reads", () => {
  const props = Object.keys(schema.properties);
  for (const section of ["profile", "employment_history", "accomplishments", "projects", "professional_headlines", "professional_summaries", "career_positioning", "professional_strengths", "cover_letter_openings", "cover_letter_closings", "interview_stories", "technical_skills", "domain_expertise", "education_and_certifications", "entrepreneurship", "ai_assisted_engineering"])
    assert.ok(props.includes(section), section);
  assert.equal(schema.properties.library_type.const, "eleve_career_content_library");
  for (const s of props.filter((p) => !["library_type", "schema_version", "created_at", "language", "purpose"].includes(p))) assert.ok(guide.includes("`" + s + "`"), `the guide covers ${s}`);
});

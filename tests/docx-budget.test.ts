import { test } from "node:test";
import assert from "node:assert/strict";
import { strToU8, zipSync } from "fflate";
import { checkDocxExpansion } from "../src/lib/docx-budget.ts";

test("a Word archive has a cumulative expansion limit (RE-09)", () => {
  const parts = {
    "word/document.xml": strToU8("<doc>First page of a resume</doc>"),
    "word/footnotes.xml": strToU8("<notes>References and footnotes</notes>"),
  };
  const bytes = zipSync(parts);
  assert.doesNotThrow(() => checkDocxExpansion(bytes, 100));
  assert.throws(() => checkDocxExpansion(bytes, 60), /expands to too much data/);
});

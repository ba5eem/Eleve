import { test } from "node:test";
import assert from "node:assert/strict";
import { packetEdits, packetGenerate, packetSave, packetView } from "../ios/engine/packet.ts";
import { analyzeText } from "../src/lib/ats-text.ts";
import { toPlainText } from "../src/lib/export/text.ts";
import { sampleLibrary, PLATFORM_POSTING } from "../src/lib/engine/samples.ts";

// The iPhone packet shows the web ATS scanner's report for the resume as it will be sent.
test("packet view carries the ATS scan of the resume text against the posting", () => {
  const lib = sampleLibrary();
  const generated = packetGenerate(PLATFORM_POSTING, lib, null, "");
  const edits = packetEdits(generated, null);
  const view = packetView(generated, edits, lib, PLATFORM_POSTING, null, null, null);
  const direct = analyzeText(toPlainText(view.resume), PLATFORM_POSTING, generated.job.title);

  assert.equal(view.scan.score, direct.score);
  assert.equal(view.scan.grade, direct.grade);
  assert.equal(view.scan.keywordScore, direct.keywordScore);
  assert.equal(view.scan.checks.length, direct.checks.length);
  assert.ok(view.scan.score > 0 && view.scan.score <= 100);
  // Worst first, so the fixes lead.
  const rank = { fail: 0, warn: 1, pass: 2 } as const;
  const ranks = view.scan.checks.map((c) => rank[c.status]);
  assert.deepEqual(ranks, [...ranks].sort((a, b) => a - b));
  // Only keywords the resume lacks are listed as missing.
  const lower = toPlainText(view.resume).toLowerCase();
  for (const k of view.scan.missingKeywords) assert.ok(!lower.includes(k.toLowerCase()), k);
});

test("a sent packet's scan is of the resume exactly as it left", () => {
  const lib = sampleLibrary();
  const generated = packetGenerate(PLATFORM_POSTING, lib, null, "");
  const edits = packetEdits(generated, null);
  const saved = packetSave(generated, edits, lib, PLATFORM_POSTING, "", null, "applied", "pdf");
  const view = packetView(null, null, lib, PLATFORM_POSTING, saved, null, null);
  const direct = analyzeText(toPlainText(saved.sent!.resume), saved.job.posting, view.job.title);
  assert.equal(view.scan.score, direct.score);
});

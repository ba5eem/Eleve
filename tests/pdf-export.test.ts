import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createRequire } from "node:module";
import { toPdfBlob } from "../src/lib/export/pdf.ts";
import { planPdf, nonStandardChars, pdfSafeText } from "../src/lib/export/pdf-plan.ts";
import { normalizeResume } from "../src/lib/resume.ts";
import type { Resume } from "../src/lib/types.ts";

const { version: fontVersion } = createRequire(import.meta.url)("dejavu-fonts-ttf/package.json");
const fontDir = `public/fonts/${fontVersion}`;

// The coverage table and fonts are copied by `node scripts/copy-assets.mjs` (prebuild).
if (!existsSync(`${fontDir}/dejavu-coverage.json`)) execFileSync(process.execPath, ["scripts/copy-assets.mjs"]);
const coverage = JSON.parse(readFileSync(`${fontDir}/dejavu-coverage.json`, "utf8")) as [number, number][];
const fonts = { regular: readFileSync(`${fontDir}/DejaVuSans.ttf`).toString("base64"), bold: readFileSync(`${fontDir}/DejaVuSans-Bold.ttf`).toString("base64") };
const hasPdftotext = (() => {
  try {
    execFileSync("pdftotext", ["-v"], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
})();

function resume(name: string, bullets: string[] = []): Resume {
  return normalizeResume({
    basics: { name, email: "a@example.com", summary: "Summary line" },
    experience: [{ id: "e", company: "Firma", role: "Inżynier", start: "2020", end: "Present", bullets }],
  } as never);
}

async function extract(r: Resume, withFonts: boolean): Promise<string> {
  const blob = await toPdfBlob(r, withFonts ? fonts : undefined);
  const dir = mkdtempSync(join(tmpdir(), "pdf-"));
  const file = join(dir, "r.pdf");
  writeFileSync(file, Buffer.from(await blob.arrayBuffer()));
  return execFileSync("pdftotext", ["-enc", "UTF-8", file, "-"]).toString("utf8");
}

test("the plan keeps the standard font for Western European text", () => {
  assert.deepEqual(planPdf("José Müller – Zürich, “quoted” €5…", coverage), { kind: "standard" });
});

test("the plan embeds DejaVu for Central European, Greek, Cyrillic and Vietnamese text", () => {
  for (const s of ["Łukasz Ćwik, Kraków", "İstanbul, Şişli", "Αθήνα", "Москва", "Nguyễn Văn Ánh", "Dvořák"]) assert.deepEqual(planPdf(s, coverage), { kind: "unicode" }, s);
});

test("the plan prints scripts the PDF maker can't lay out", () => {
  const cjk = planPdf("李小龍", coverage);
  assert.equal(cjk.kind, "print");
  assert.deepEqual(cjk.kind === "print" && cjk.chars, ["李", "小", "龍"]);
  for (const s of ["محمد", "שלום", "हिन्दी", "สวัสดี"]) assert.equal(planPdf(s, coverage).kind, "print", s);
  assert.equal(planPdf("Łukasz", null).kind, "print", "no font table: print rather than corrupt");
});

test("decomposed accents are composed before deciding", () => {
  assert.equal(pdfSafeText("José"), "José");
  assert.deepEqual(nonStandardChars("José​"), []);
});

test("standard PDF keeps accented Western text exactly", { skip: !hasPdftotext && "pdftotext not installed" }, async () => {
  const text = await extract(resume("José Müller", ["Cut costs by 30% — “fast”"]), false);
  assert.match(text, /José Müller/);
  assert.match(text, /“fast”/);
});

test("embedded-font PDF keeps Polish, Greek and Cyrillic text across pages", { skip: !hasPdftotext && "pdftotext not installed" }, async () => {
  const many = Array.from({ length: 70 }, (_, i) => `Wdrożyłem system nr ${i} — Ελληνικά — Русский текст`);
  const text = await extract(resume("Łukasz Żółć", many), true);
  assert.match(text, /Łukasz Żółć/);
  assert.match(text, /Inżynier/);
  assert.match(text, /Wdrożyłem system nr 69/);
  assert.match(text, /Ελληνικά/);
  assert.match(text, /Русский текст/);
  assert.match(text, /\f/, "more than one page");
});

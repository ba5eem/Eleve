/**
 * Word files, as their own JavaScript file loaded only when needed (it is
 * three times the size of the engine): `EleveDocx.toDocx(resumeJson)` makes
 * a .docx (a Promise of base64) with the web app's exporter, and
 * `EleveDocx.readDocx(base64)` reads one's text for importing.
 *
 * Built by `npm run ios:engine` (scripts/build-ios-engine.mjs).
 */
import "./polyfills.ts";
import { toDocxBase64 } from "../../src/lib/export/docx.ts";
import type { Resume } from "../../src/lib/types.ts";
import { strFromU8, unzipSync } from "fflate";
import { checkDocxExpansion } from "../../src/lib/docx-budget.ts";
import { contactLine } from "../../src/lib/export/text.ts";

export function toDocx(resumeJson: string): Promise<string> {
  return toDocxBase64(JSON.parse(resumeJson) as Resume);
}

/**
 * Plain text of a Word file (base64), for importing a resume: one line per
 * paragraph, with blank lines between, like the web's mammoth `extractRawText`,
 * plus a bullet on list items.
 */
export function readDocx(base64: string): string {
  const bin = atob(base64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  checkDocxExpansion(bytes);
  const files = unzipSync(bytes, { filter: (f) => f.name === "word/document.xml" });
  const xml = files["word/document.xml"];
  if (!xml) throw new Error("This isn't a Word document.");
  const doc = strFromU8(xml);
  const decode = (s: string) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");
  // List paragraphs (w:numPr) get a bullet so the parser sees them as achievements;
  // mammoth on the web drops the marker.
  const paragraphs = doc.split(/<\/w:p>/).map((p) =>
    (/<w:numPr>/.test(p) ? "• " : "") +
    decode(
      p
        .replace(/<w:tab\/>/g, "\t")
        .replace(/<w:br[^>]*\/>/g, "\n")
        .replace(/<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>/g, "\u0000$1\u0000")
        .split("\u0000")
        .filter((_, i) => i % 2 === 1)
        .join(""),
    ),
  );
  return paragraphs.filter((p) => p.trim()).join("\n\n");
}

/** The cover letter as a .docx (a Promise of base64), laid out like the web app's letter download. */
export async function toLetterDocx(text: string, resumeJson: string): Promise<string> {
  const { Document, Packer, Paragraph, TextRun } = await import("docx");
  const r = JSON.parse(resumeJson) as Resume;
  const contact = contactLine(r);
  const paragraphs = text.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
  const children = [
    ...(r.basics.name ? [new Paragraph({ spacing: { after: 40 }, children: [new TextRun({ text: r.basics.name, bold: true, size: 32 })] })] : []),
    ...(contact ? [new Paragraph({ spacing: { after: 360 }, children: [new TextRun({ text: contact, size: 20, color: "555555" })] })] : []),
    ...paragraphs.map((p) => new Paragraph({ spacing: { after: 200 }, children: p.split("\n").flatMap((line, i) => [...(i ? [new TextRun({ break: 1 })] : []), new TextRun({ text: line, size: 22 })]) })),
  ];
  return Packer.toBase64String(new Document({ sections: [{ children }] }));
}

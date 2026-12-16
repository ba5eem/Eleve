import { version as fontVersion } from "dejavu-fonts-ttf/package.json";
import type { Resume } from "../types";
import { fileBaseName } from "../resume";
import { contactLine } from "./text";
import { nonStandardChars, PdfNeedsPrintError, pdfSafeText, planPdf } from "./pdf-plan";

const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH || "";

/**
 * Cover letter files. The letter travels as plain text (greeting, paragraphs,
 * sign-off), so what is copied, emailed and downloaded is the same words.
 * The sender's name and contact line come from the resume it goes with.
 */

export function letterFileName(r: Resume, ext: "pdf" | "docx" | "txt"): string {
  return `${fileBaseName(r)}-cover-letter.${ext}`;
}

/** Paragraphs of a letter's text: blank lines separate them. */
export function letterParagraphs(text: string): string[] {
  return text
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);
}

async function fetchBase64(path: string): Promise<string> {
  const res = await fetch(`${BASE_PATH}${path}`);
  if (!res.ok) throw new Error(`Couldn't load ${path}`);
  const bytes = new Uint8Array(await res.arrayBuffer());
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

/** A one-column letter PDF with selectable text. Uses DejaVu Sans when the text needs it; throws PdfNeedsPrintError when no bundled font can draw it. */
export async function letterPdfBlob(text: string, r: Resume): Promise<Blob> {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ unit: "pt", format: "letter" });
  let family = "helvetica";
  const all = `${r.basics.name}\n${contactLine(r)}\n${text}`;
  if (nonStandardChars(all).length) {
    let coverage: [number, number][] | null = null;
    try {
      const res = await fetch(`${BASE_PATH}/fonts/${fontVersion}/dejavu-coverage.json`);
      coverage = res.ok ? ((await res.json()) as [number, number][]) : null;
    } catch {
      coverage = null;
    }
    const plan = planPdf(all, coverage);
    // Never hand back a PDF with characters dropped or garbled.
    if (plan.kind === "print") throw new PdfNeedsPrintError(plan.chars);
    if (plan.kind === "unicode") {
      const [regular, bold] = await Promise.all([fetchBase64(`/fonts/${fontVersion}/DejaVuSans.ttf`), fetchBase64(`/fonts/${fontVersion}/DejaVuSans-Bold.ttf`)]);
      doc.addFileToVFS("DejaVuSans.ttf", regular);
      doc.addFileToVFS("DejaVuSans-Bold.ttf", bold);
      doc.addFont("DejaVuSans.ttf", "DejaVu", "normal");
      doc.addFont("DejaVuSans-Bold.ttf", "DejaVu", "bold");
      family = "DejaVu";
    }
  }
  const page = { w: doc.internal.pageSize.getWidth(), h: doc.internal.pageSize.getHeight() };
  const margin = 64;
  const width = page.w - margin * 2;
  let y = margin;
  const write = (value: string, size: number, bold = false, gap = 0, color = 20) => {
    doc.setFont(family, bold ? "bold" : "normal");
    doc.setFontSize(size);
    doc.setTextColor(color);
    const lh = size * 1.45;
    for (const line of doc.splitTextToSize(family === "helvetica" ? pdfSafeText(value) : value, width) as string[]) {
      if (y + lh > page.h - margin) {
        doc.addPage();
        y = margin;
      }
      doc.text(line, margin, y + size);
      y += lh;
    }
    y += gap;
  };
  if (r.basics.name) write(r.basics.name, 18, true, 2);
  const contact = contactLine(r);
  if (contact) write(contact, 10, false, 26, 90);
  for (const p of letterParagraphs(text)) write(p, 11, false, 10);
  return doc.output("blob");
}

/** A Word letter with plain paragraphs, easy to edit before sending. */
export async function letterDocxBlob(text: string, r: Resume): Promise<Blob> {
  const { Document, Packer, Paragraph, TextRun } = await import("docx");
  const children = [
    ...(r.basics.name ? [new Paragraph({ spacing: { after: 40 }, children: [new TextRun({ text: r.basics.name, bold: true, size: 32 })] })] : []),
    ...(contactLine(r) ? [new Paragraph({ spacing: { after: 360 }, children: [new TextRun({ text: contactLine(r), size: 20, color: "555555" })] })] : []),
    ...letterParagraphs(text).map((p) => new Paragraph({ spacing: { after: 200 }, children: p.split("\n").flatMap((line, i) => [...(i ? [new TextRun({ break: 1 })] : []), new TextRun({ text: line, size: 22 })]) })),
  ];
  return Packer.toBlob(new Document({ sections: [{ children }] }));
}

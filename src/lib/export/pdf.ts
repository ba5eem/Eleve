import type { Resume } from "../types.ts";
import { contactLine, dateRange } from "./text.ts";
import { pdfSafeText } from "./pdf-plan.ts";

/** A TrueType font to embed, regular and bold, base64-encoded. */
export interface PdfFonts {
  regular: string;
  bold: string;
}

/**
 * Text-based, single-column PDF (selectable text, no tables or images) so
 * ATS parsers read it reliably. jsPDF is loaded on demand.
 *
 * Without `fonts` it uses the standard Helvetica, which only has the
 * Windows-1252 characters: check with `planPdf` first. With `fonts` (DejaVu
 * Sans) it embeds them and can draw Latin, Greek and Cyrillic text in full.
 */
export async function toPdfBlob(r: Resume, fonts?: PdfFonts): Promise<Blob> {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ unit: "pt", format: "letter" });
  let family = "helvetica";
  if (fonts) {
    doc.addFileToVFS("DejaVuSans.ttf", fonts.regular);
    doc.addFileToVFS("DejaVuSans-Bold.ttf", fonts.bold);
    doc.addFont("DejaVuSans.ttf", "DejaVu", "normal");
    doc.addFont("DejaVuSans-Bold.ttf", "DejaVu", "bold");
    doc.addFont("DejaVuSans.ttf", "DejaVu", "italic");
    family = "DejaVu";
  }
  const page = { w: doc.internal.pageSize.getWidth(), h: doc.internal.pageSize.getHeight() };
  const margin = 50;
  const width = page.w - margin * 2;
  let y = margin;

  const ensure = (needed: number) => {
    if (y + needed > page.h - margin) {
      doc.addPage();
      y = margin;
    }
  };
  const text = (
    value: string,
    opts: { size?: number; bold?: boolean; italic?: boolean; gap?: number; indent?: number; color?: number } = {},
  ) => {
    const size = opts.size ?? 10.5;
    const style = opts.bold ? "bold" : opts.italic ? "italic" : "normal";
    doc.setFont(family, style);
    doc.setFontSize(size);
    doc.setTextColor(opts.color ?? 20);
    const indent = opts.indent ?? 0;
    const lines: string[] = doc.splitTextToSize(pdfSafeText(value), width - indent);
    const lh = size * 1.3;
    for (const line of lines) {
      ensure(lh);
      doc.text(line, margin + indent, y + size);
      y += lh;
    }
    y += opts.gap ?? 0;
  };
  const heading = (title: string) => {
    ensure(40);
    y += 8;
    text(title.toUpperCase(), { size: 11, bold: true, color: 30 });
    doc.setDrawColor(160);
    doc.setLineWidth(0.6);
    doc.line(margin, y + 1, page.w - margin, y + 1);
    y += 6;
  };
  const bullet = (value: string) => {
    const size = 10.5;
    doc.setFont(family, "normal");
    doc.setFontSize(size);
    const lines: string[] = doc.splitTextToSize(pdfSafeText(value), width - 14);
    ensure(size * 1.3);
    doc.text("•", margin + 2, y + size);
    lines.forEach((line, i) => {
      if (i > 0) ensure(size * 1.3);
      doc.text(line, margin + 14, y + size);
      y += size * 1.3;
    });
    y += 1.5;
  };

  const b = r.basics;
  text(b.name || "Your Name", { size: 20, bold: true, gap: 2 });
  if (b.headline) text(b.headline, { size: 12, gap: 2, color: 60 });
  const contact = contactLine(r);
  if (contact) text(contact, { size: 9.5, color: 70, gap: 4 });

  if (b.summary) {
    heading("Summary");
    text(b.summary);
  }
  if (r.experience.length) {
    heading("Experience");
    r.experience.forEach((e, i) => {
      ensure(48);
      if (i > 0) y += 6;
      text([e.role, e.company].filter(Boolean).join(", "), { bold: true, size: 11 });
      const meta = [dateRange(e.start, e.end), e.location].filter(Boolean).join(" | ");
      if (meta) text(meta, { italic: true, size: 9.5, color: 80, gap: 2 });
      e.bullets.filter((x) => x.trim()).forEach((x) => bullet(x.trim()));
    });
  }
  if (r.skills.some((g) => g.items.length)) {
    heading("Skills");
    for (const g of r.skills.filter((g) => g.items.length)) {
      text(g.name ? `${g.name}: ${g.items.join(", ")}` : g.items.join(", "), { gap: 2 });
    }
  }
  if (r.education.length) {
    heading("Education");
    for (const e of r.education) text([e.degree, e.school, e.year].filter(Boolean).join(", "), { gap: 2 });
  }
  for (const s of r.sections.filter((s) => s.items.length)) {
    heading(s.title || "Additional");
    s.items.forEach((x) => bullet(x));
  }

  doc.setProperties({ title: `${b.name} – Resume`, subject: r.job.title || r.label, creator: "Elevé" });
  return doc.output("blob");
}

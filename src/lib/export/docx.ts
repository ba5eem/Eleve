import type { Resume } from "../types";
import { contactLine, dateRange } from "./text";

/** Word document using built-in heading and bullet styles (ATS friendly). */
export async function toDocxBlob(r: Resume): Promise<Blob> {
  const { Packer } = await import("docx");
  return Packer.toBlob(await buildDocx(r));
}

/** Base64 .docx, for environments without Blob downloads (React Native). */
export async function toDocxBase64(r: Resume): Promise<string> {
  const { Packer } = await import("docx");
  return Packer.toBase64String(await buildDocx(r));
}

export async function buildDocx(r: Resume) {
  const { Document, Paragraph, TextRun, HeadingLevel, BorderStyle } = await import("docx");
  const children: InstanceType<typeof Paragraph>[] = [];
  const b = r.basics;

  const heading = (title: string) =>
    new Paragraph({
      heading: HeadingLevel.HEADING_2,
      spacing: { before: 240, after: 80 },
      border: { bottom: { color: "999999", space: 2, style: BorderStyle.SINGLE, size: 6 } },
      children: [new TextRun({ text: title.toUpperCase(), bold: true, size: 22, color: "222222" })],
    });
  const bullet = (text: string) =>
    new Paragraph({ bullet: { level: 0 }, spacing: { after: 40 }, children: [new TextRun({ text, size: 21 })] });
  const line = (text: string, opts: { bold?: boolean; italics?: boolean; size?: number; color?: string } = {}) =>
    new Paragraph({ spacing: { after: 40 }, children: [new TextRun({ text, size: opts.size ?? 21, ...opts })] });

  children.push(
    new Paragraph({
      heading: HeadingLevel.TITLE,
      spacing: { after: 40 },
      children: [new TextRun({ text: b.name || "Your Name", bold: true, size: 40, color: "111111" })],
    }),
  );
  if (b.headline) children.push(line(b.headline, { size: 24, color: "444444" }));
  const contact = contactLine(r);
  if (contact) children.push(line(contact, { size: 19, color: "555555" }));

  if (b.summary) children.push(heading("Summary"), line(b.summary));
  if (r.experience.length) {
    children.push(heading("Experience"));
    for (const e of r.experience) {
      children.push(
        new Paragraph({
          spacing: { before: 140, after: 20 },
          children: [new TextRun({ text: [e.role, e.company].filter(Boolean).join(", "), bold: true, size: 22 })],
        }),
      );
      const meta = [dateRange(e.start, e.end), e.location].filter(Boolean).join(" | ");
      if (meta) children.push(line(meta, { italics: true, size: 19, color: "555555" }));
      e.bullets.filter((x) => x.trim()).forEach((x) => children.push(bullet(x.trim())));
    }
  }
  if (r.skills.some((g) => g.items.length)) {
    children.push(heading("Skills"));
    for (const g of r.skills.filter((g) => g.items.length)) {
      children.push(
        new Paragraph({
          spacing: { after: 40 },
          children: [
            ...(g.name ? [new TextRun({ text: `${g.name}: `, bold: true, size: 21 })] : []),
            new TextRun({ text: g.items.join(", "), size: 21 }),
          ],
        }),
      );
    }
  }
  if (r.education.length) {
    children.push(heading("Education"));
    r.education.forEach((e) => children.push(line([e.degree, e.school, e.year].filter(Boolean).join(", "))));
  }
  for (const s of r.sections.filter((s) => s.items.length)) {
    children.push(heading(s.title || "Additional"));
    s.items.forEach((x) => children.push(bullet(x)));
  }

  const doc = new Document({
    creator: "Elevé",
    title: `${b.name} – Resume`,
    styles: { default: { document: { run: { font: "Calibri" } } } },
    sections: [{ properties: { page: { margin: { top: 720, bottom: 720, left: 900, right: 900 } } }, children }],
  });
  return doc;
}

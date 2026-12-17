"use client";

import { draftToResume, type Application, type Draft } from "@/lib/engine/application";
import type { CareerLibrary } from "@/lib/engine/career";
import { fillPlaceholders, letterText, type Letter } from "@/lib/engine/generate";
import { blanksIn } from "@/lib/engine/scan";
import { downloadResume, saveBlob } from "@/lib/export";
import { letterDocxBlob, letterFileName, letterPdfBlob } from "@/lib/export/letter";
import { PdfNeedsPrintError } from "@/lib/export/pdf-plan";
import type { DownloadFormat } from "@/ui/scan";

/* Downloads for the new interface. A document with a blank still to fill is never written to a file. */

const fill = (t: string, app: Application) => fillPlaceholders(t, app.job);

/** The resume as it will be sent: {company} and {role} filled in. */
function finalDraft(d: Draft, app: Application): Draft {
  return {
    ...d,
    headline: fill(d.headline, app),
    summary: fill(d.summary, app),
    roles: d.roles.map((r) => ({ ...r, bullets: r.bullets.map((b) => ({ ...b, text: fill(b.text, app) })) })),
    projects: d.projects.map((p) => ({ ...p, bullets: p.bullets.map((b) => ({ ...b, text: fill(b.text, app) })) })),
  };
}

const blankMessage = (blanks: string[], what: string) => `Fill ${blanks.map((b) => `{${b}}`).join(", ")} in your ${what} first. Nothing was downloaded.`;
const LABEL: Record<DownloadFormat, string> = { pdf: "PDF", docx: "Word file", txt: "text file" };

export async function downloadResumeAs(format: DownloadFormat, draft: Draft, library: CareerLibrary, app: Application): Promise<string> {
  const d = finalDraft(draft, app);
  const included = [d.summary, d.headline, ...d.roles.filter((r) => r.include).flatMap((r) => r.bullets.map((b) => b.text)), ...d.projects.filter((p) => p.include).flatMap((p) => p.bullets.map((b) => b.text))];
  const blanks = blanksIn(included.join("\n"));
  if (blanks.length) return blankMessage(blanks, "resume");
  const { printed } = await downloadResume(draftToResume(d, library, app), format);
  return printed ?? `Resume downloaded as a ${LABEL[format]}.`;
}

export async function downloadLetterAs(format: DownloadFormat, letter: Letter, draft: Draft, library: CareerLibrary, app: Application): Promise<string> {
  const filled: Letter = { ...letter, name: library.profile.name || letter.name, blocks: letter.blocks.map((b) => ({ ...b, text: fill(b.text, app) })) };
  const text = letterText(filled);
  const blanks = blanksIn(text);
  if (blanks.length) return blankMessage(blanks, "cover letter");
  const resume = draftToResume(finalDraft(draft, app), library, app);
  try {
    const blob = format === "pdf" ? await letterPdfBlob(text, resume) : format === "docx" ? await letterDocxBlob(text, resume) : new Blob([text], { type: "text/plain;charset=utf-8" });
    saveBlob(blob, letterFileName(resume, format));
    return `Cover letter downloaded as a ${LABEL[format]}.`;
  } catch (e) {
    if (e instanceof PdfNeedsPrintError) return "Your letter has characters the PDF maker can't draw. Download it as a Word file instead.";
    throw e;
  }
}

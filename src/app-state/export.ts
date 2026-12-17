"use client";

import type { Application } from "@/lib/engine/application";
import type { CareerLibrary } from "@/lib/engine/career";
import type { Generated } from "@/lib/engine/generate";
import { downloadResume, saveBlob } from "@/lib/export";
import { exportDoc } from "@/app-state/documents";
import { letterDocxBlob, letterFileName, letterPdfBlob } from "@/lib/export/letter";
import { PdfNeedsPrintError } from "@/lib/export/pdf-plan";
import type { DownloadFormat } from "@/ui/scan";

/* Downloads for the new interface. A document with a blank still to fill is never written to a file. */

const LABEL: Record<DownloadFormat, string> = { pdf: "PDF", docx: "Word file", txt: "text file" };

export async function downloadResumeAs(format: DownloadFormat, app: Application, generated: Pick<Generated, "draft" | "letter">, library: CareerLibrary): Promise<string> {
  const out = exportDoc("resume", app, generated, library);
  if (!out.ok) return out.problem;
  const { printed } = await downloadResume(out.resume, format);
  return printed ?? `Resume downloaded as a ${LABEL[format]}.`;
}

export async function downloadLetterAs(format: DownloadFormat, app: Application, generated: Pick<Generated, "draft" | "letter">, library: CareerLibrary): Promise<string> {
  const out = exportDoc("letter", app, generated, library);
  if (!out.ok) return out.problem;
  try {
    const blob = format === "pdf" ? await letterPdfBlob(out.text, out.resume) : format === "docx" ? await letterDocxBlob(out.text, out.resume) : new Blob([out.text], { type: "text/plain;charset=utf-8" });
    saveBlob(blob, letterFileName(out.resume, format));
    return `Cover letter downloaded as a ${LABEL[format]}.`;
  } catch (e) {
    if (e instanceof PdfNeedsPrintError) return "Your letter has characters the PDF maker can't draw. Download it as a Word file instead.";
    throw e;
  }
}

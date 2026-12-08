import { version as fontVersion } from "dejavu-fonts-ttf/package.json";
import type { Resume } from "../types";
import { fileBaseName } from "../resume";
import { toMarkdown, toPlainText } from "./text";
import { planPdf, nonStandardChars } from "./pdf-plan";

const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH || "";

/** The PDF maker can't draw some characters: print to PDF from the browser instead. */
export class PdfNeedsPrintError extends Error {
  constructor(public chars: string[]) {
    super(`The PDF maker can't draw: ${chars.join(" ")}`);
  }
}

async function fetchJson<T>(path: string): Promise<T | null> {
  try {
    const res = await fetch(`${BASE_PATH}${path}`);
    return res.ok ? ((await res.json()) as T) : null;
  } catch {
    return null;
  }
}

async function fetchBase64(path: string): Promise<string> {
  const res = await fetch(`${BASE_PATH}${path}`);
  if (!res.ok) throw new Error(`Couldn't load ${path}`);
  const bytes = new Uint8Array(await res.arrayBuffer());
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

/** Make the PDF with the font that can draw every character, or say it can't. */
async function pdfBlob(r: Resume): Promise<Blob> {
  const { toPdfBlob } = await import("./pdf");
  const text = toPlainText(r);
  if (!nonStandardChars(text).length) return toPdfBlob(r);
  const coverage = await fetchJson<[number, number][]>(`/fonts/${fontVersion}/dejavu-coverage.json`);
  const plan = planPdf(text, coverage);
  if (plan.kind === "print") throw new PdfNeedsPrintError(plan.chars);
  if (plan.kind === "standard") return toPdfBlob(r);
  const [regular, bold] = await Promise.all([fetchBase64(`/fonts/${fontVersion}/DejaVuSans.ttf`), fetchBase64(`/fonts/${fontVersion}/DejaVuSans-Bold.ttf`)]);
  return toPdfBlob(r, { regular, bold });
}

/** Open the browser's print dialog on the resume's print layout (Save as PDF keeps every script). */
export async function printResume(r: Resume): Promise<void> {
  const { toHtml } = await import("./html");
  const frame = document.createElement("iframe");
  frame.setAttribute("aria-hidden", "true");
  frame.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden";
  frame.srcdoc = toHtml(r);
  document.body.appendChild(frame);
  await new Promise<void>((resolve) => (frame.onload = () => resolve()));
  frame.contentWindow?.focus();
  frame.contentWindow?.print();
  setTimeout(() => frame.remove(), 60_000);
}

/** What to tell someone after a PDF had to go through the print dialog. */
export function printedMessage(e: PdfNeedsPrintError): string {
  const sample = e.chars.slice(0, 4).join(" ");
  return `Your resume has characters the built-in PDF maker can't draw (${sample}). In the print dialog, choose “Save as PDF” to keep them exactly.`;
}

export type ExportFormat = "pdf" | "docx" | "md" | "txt" | "json";

export const FORMATS: { id: ExportFormat; label: string; hint: string }[] = [
  { id: "pdf", label: "PDF", hint: "Best for emailing and most portals" },
  { id: "docx", label: "Word (.docx)", hint: "Preferred by some ATS and recruiters" },
  { id: "txt", label: "Plain text", hint: "Paste into application forms" },
  { id: "md", label: "Markdown", hint: "GitHub, Notion, personal sites" },
  { id: "json", label: "JSON backup", hint: "Re-import into Elevé" },
];

export async function exportBlob(r: Resume, format: ExportFormat): Promise<Blob> {
  switch (format) {
    case "pdf":
      return pdfBlob(r);
    case "docx":
      return (await import("./docx")).toDocxBlob(r);
    case "md":
      return new Blob([toMarkdown(r)], { type: "text/markdown;charset=utf-8" });
    case "txt":
      return new Blob([toPlainText(r)], { type: "text/plain;charset=utf-8" });
    case "json":
      return new Blob([JSON.stringify(r, null, 2)], { type: "application/json" });
  }
}

export function fileName(r: Resume, format: ExportFormat): string {
  return `${fileBaseName(r)}.${format}`;
}

export function saveBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Download the resume. A PDF with characters the PDF maker can't draw opens
 * the print dialog instead; the result says which happened.
 */
export async function downloadResume(r: Resume, format: ExportFormat): Promise<{ printed: string | null }> {
  try {
    saveBlob(await exportBlob(r, format), fileName(r, format));
    return { printed: null };
  } catch (e) {
    if (!(e instanceof PdfNeedsPrintError)) throw e;
    await printResume(r);
    return { printed: printedMessage(e) };
  }
}

import type { Resume } from "../types";
import { fileBaseName } from "../resume";
import { toMarkdown, toPlainText } from "./text";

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
      return (await import("./pdf")).toPdfBlob(r);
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

export async function downloadResume(r: Resume, format: ExportFormat) {
  saveBlob(await exportBlob(r, format), fileName(r, format));
}

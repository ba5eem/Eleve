import type { Doc } from "./doc";

/** What a scan returns. The mockup fills it from simple rules; the app will fill it from the engine's ATS checks. */
export type CheckStatus = "pass" | "warn" | "fail";
export interface Check {
  label: string;
  status: CheckStatus;
  detail: string;
}
export interface ScanResult {
  score: number;
  /** Notes per flagged line, by line id, in document order. */
  flags: { id: string; notes: string[] }[];
  checks: Check[];
  /** The document as it was scanned, to tell when a line changed since. */
  snapshot: Doc;
}

export type DownloadFormat = "pdf" | "docx" | "txt";
export const FORMAT_LABEL: Record<DownloadFormat, string> = { pdf: "PDF", docx: "Word", txt: "plain text" };

export const gradeOf = (score: number) => (score >= 90 ? "Strong" : score >= 75 ? "Good" : "Needs work");

/** What a Claude review returns: a note per line it would change, with its suggested wording. */
export interface ReviewNote {
  id: string;
  note: string;
  suggestion?: string;
}

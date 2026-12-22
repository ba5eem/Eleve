"use client";

const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH || "";

/**
 * Limits for reading a resume file in the browser. Real resumes (even long
 * academic CVs) sit far below them; anything larger is almost certainly the
 * wrong file and would tie up the page.
 */
export const EXTRACT_LIMITS = {
  /** File size. */
  bytes: 15 * 1024 * 1024,
  /** PDF pages read. */
  pages: 40,
  /** Characters of extracted text. */
  chars: 200_000,
};

/** A file was too big to read, or reading was cancelled. The message is shown as is. */
export class ExtractError extends Error {
  constructor(
    message: string,
    public reason: "size" | "pages" | "text" | "cancelled" | "format",
  ) {
    super(message);
  }
}

/** What to say when a file couldn't be read. The PDF and Word readers' own errors mean nothing to the person who chose the file. */
export function readProblem(e: unknown): string {
  if (e instanceof ExtractError) return e.message;
  const name = e && typeof e === "object" && "name" in e ? String(e.name) : "";
  if (name === "PasswordException") return "The PDF has a password. Save a copy without one and try again.";
  if (name === "ChunkLoadError") return "Elevé was updated since you opened it. Reload the page and try again.";
  return "The file may be damaged, or not the kind its name says. Open it, save it again as a PDF or Word file, and try that copy.";
}

const mb = (n: number) => `${Math.round(n / (1024 * 1024))} MB`;

function checkCancelled(signal?: AbortSignal) {
  if (signal?.aborted) throw new ExtractError("Reading was cancelled.", "cancelled");
}

function checkText(text: string): string {
  if (text.length > EXTRACT_LIMITS.chars)
    throw new ExtractError(`That file has far more text than a resume (over ${EXTRACT_LIMITS.chars.toLocaleString("en-US")} characters). Check it's the right file, or paste just your resume.`, "text");
  return text;
}

/**
 * Extract plain text from a resume file entirely in the browser.
 * PDF via pdf.js, DOCX via mammoth, TXT/MD as-is. Nothing is uploaded.
 * Pass `signal` to stop early when a newer file replaces this one.
 */
export async function extractText(file: File, { signal }: { signal?: AbortSignal } = {}): Promise<string> {
  const name = file.name.toLowerCase();
  if (name.endsWith(".doc")) throw new ExtractError("Old .doc files can't be read in the browser. Save it as .docx or PDF and try again.", "format");
  if (file.size > EXTRACT_LIMITS.bytes)
    throw new ExtractError(`That file is ${mb(file.size)}; resumes are usually well under ${mb(EXTRACT_LIMITS.bytes)}. Check it's the right file, or save a smaller copy.`, "size");
  checkCancelled(signal);
  let text: string;
  if (name.endsWith(".pdf") || file.type === "application/pdf") text = await extractPdf(file, signal);
  else if (name.endsWith(".docx")) text = await extractDocx(file, signal);
  else text = await file.text();
  checkCancelled(signal);
  return checkText(text);
}

async function extractPdf(file: File, signal?: AbortSignal): Promise<string> {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = `${BASE_PATH}/pdf.worker.${pdfjs.version}.min.mjs`;
  const task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
  const stop = () => void task.destroy();
  signal?.addEventListener("abort", stop, { once: true });
  try {
    const doc = await task.promise;
    if (doc.numPages > EXTRACT_LIMITS.pages)
      throw new ExtractError(`That PDF has ${doc.numPages} pages; Elevé reads resumes up to ${EXTRACT_LIMITS.pages} pages. Check it's the right file, or save just your resume as a PDF.`, "pages");
    const pages: string[] = [];
    let total = 0;
    for (let i = 1; i <= doc.numPages; i++) {
      checkCancelled(signal);
      const page = await doc.getPage(i);
      const content = await page.getTextContent();
      let out = "";
      let lastY: number | null = null;
      for (const item of content.items) {
        if (!("str" in item)) continue;
        const y = item.transform[5];
        if (lastY !== null && Math.abs(y - lastY) > 2 && !out.endsWith("\n")) out += "\n";
        out += item.str;
        if (item.hasEOL) out += "\n";
        lastY = y;
      }
      page.cleanup();
      pages.push(out);
      total += out.length;
      if (total > EXTRACT_LIMITS.chars) checkText(pages.join("\n"));
    }
    return pages.join("\n");
  } catch (e) {
    if (signal?.aborted) throw new ExtractError("Reading was cancelled.", "cancelled");
    throw e;
  } finally {
    signal?.removeEventListener("abort", stop);
    // Always release the worker and the document, on success, error or cancel.
    await task.destroy().catch(() => {});
  }
}

async function extractDocx(file: File, signal?: AbortSignal): Promise<string> {
  const buffer = await file.arrayBuffer();
  checkCancelled(signal);
  const worker = new Worker(`${BASE_PATH}/docx-reader.js`);
  let cancel: () => void = () => {};
  try {
    return await new Promise<string>((resolve, reject) => {
      cancel = () => reject(new ExtractError("Reading was cancelled.", "cancelled"));
      signal?.addEventListener("abort", cancel, { once: true });
      worker.onmessage = ({ data }: MessageEvent<{ text: string } | { error: string }>) => {
        if ("error" in data) reject(new Error(data.error));
        else resolve(data.text);
      };
      worker.onerror = () => reject(new Error("That Word document couldn't be read."));
      worker.postMessage(buffer, [buffer]);
    });
  } finally {
    signal?.removeEventListener("abort", cancel);
    worker.terminate();
  }
}

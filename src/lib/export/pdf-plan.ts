/**
 * Which way to make a PDF so every character survives.
 *
 * - "standard": everything fits the standard PDF font's character set
 *   (Windows-1252: English and most Western European text). Smallest file.
 * - "unicode": some characters don't, but DejaVu Sans (bundled) draws them
 *   all: Polish, Czech, Turkish, Vietnamese, Greek, Cyrillic and more.
 * - "print": scripts the PDF maker can't lay out correctly (Chinese,
 *   Japanese, Korean, Arabic, Hebrew, Indic and others, or leftover combining
 *   marks). The browser's own print-to-PDF draws these with system fonts.
 */
/** The text needs scripts the PDF maker can't draw; use the print dialog or another format. */
export class PdfNeedsPrintError extends Error {
  chars: string[];
  constructor(chars: string[]) {
    super(`The PDF maker can't draw: ${chars.join(" ")}`);
    this.chars = chars;
  }
}

export type PdfPlan = { kind: "standard" } | { kind: "unicode" } | { kind: "print"; chars: string[] };

const CP1252_EXTRA = new Set([..."€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ"]);
/** Right-to-left scripts need shaping and reordering the PDF maker doesn't do. */
const COMPLEX = /[֐-ࣿיִ-﷿ﹰ-﻿ऀ-෿฀-࿿က-႟ក-៿]/u;
const INVISIBLE = /[\p{Cc}\p{Cf}]/gu;

/** Text as it will be drawn: composed (é not e + ´), without invisible format characters. */
export function pdfSafeText(s: string): string {
  return s.normalize("NFC").replace(INVISIBLE, (c) => (c === "\n" || c === "\t" ? c : ""));
}

export function inStandardFont(ch: string): boolean {
  const c = ch.codePointAt(0)!;
  return (c >= 0x20 && c <= 0x7e) || (c >= 0xa0 && c <= 0xff) || CP1252_EXTRA.has(ch) || ch === "\n" || ch === "\t";
}

function covers(ranges: [number, number][], c: number): boolean {
  let lo = 0;
  let hi = ranges.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (c < ranges[mid][0]) hi = mid - 1;
    else if (c > ranges[mid][1]) lo = mid + 1;
    else return true;
  }
  return false;
}

/** Characters (distinct, in order) that need more than the standard font. */
export function nonStandardChars(text: string): string[] {
  return [...new Set([...pdfSafeText(text)].filter((ch) => !inStandardFont(ch)))];
}

/**
 * Pick the plan for `text`. `coverage` lists the [start, end] code point
 * ranges the bundled Unicode font draws; null when it couldn't be loaded.
 */
export function planPdf(text: string, coverage: [number, number][] | null): PdfPlan {
  const extra = nonStandardChars(text);
  if (!extra.length) return { kind: "standard" };
  const unsupported = extra.filter((ch) => !coverage || COMPLEX.test(ch) || /\p{M}/u.test(ch) || !covers(coverage, ch.codePointAt(0)!));
  return unsupported.length ? { kind: "print", chars: unsupported } : { kind: "unicode" };
}

/**
 * The cover letter as a printable page, for the iPhone app's letter PDF.
 */
import { contactLine } from "../../src/lib/export/text.ts";
import type { Resume } from "../../src/lib/types.ts";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** The cover letter as a printable page, for the letter PDF. */
export function letterHTML(text: string, resume: Resume): string {
  const paragraphs = text
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => `<p>${esc(p).replace(/\n/g, "<br>")}</p>`)
    .join("");
  const contact = contactLine(resume);
  return `<!doctype html><html><head><meta charset="utf-8"><style>
body{font-family:Helvetica,Arial,sans-serif;color:#141414;font-size:11pt;line-height:1.45;margin:0}
h1{font-size:18pt;margin:0 0 2pt}.contact{color:#5a5a5a;font-size:10pt;margin:0 0 26pt}p{margin:0 0 10pt}
</style></head><body>${resume.basics.name ? `<h1>${esc(resume.basics.name)}</h1>` : ""}${contact ? `<p class="contact">${esc(contact)}</p>` : ""}${paragraphs}</body></html>`;
}

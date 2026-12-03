import type { Resume } from "../types.ts";
import { contactLine, dateRange } from "./text.ts";

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/**
 * Standalone, single-column HTML document for a resume. Used by the mobile
 * app to print a text-based PDF (expo-print) and usable anywhere HTML is.
 */
export function toHtml(r: Resume): string {
  const b = r.basics;
  const h2 = (t: string) => `<h2>${esc(t)}</h2>`;
  const ul = (items: string[]) =>
    items.filter((x) => x.trim()).length ? `<ul>${items.filter((x) => x.trim()).map((x) => `<li>${esc(x.trim())}</li>`).join("")}</ul>` : "";
  const parts: string[] = [];

  parts.push(`<h1>${esc(b.name || "Your Name")}</h1>`);
  if (b.headline) parts.push(`<p class="headline">${esc(b.headline)}</p>`);
  const contact = contactLine(r);
  if (contact) parts.push(`<p class="contact">${esc(contact)}</p>`);
  if (b.summary) parts.push(h2("Summary"), `<p>${esc(b.summary)}</p>`);
  if (r.experience.length) {
    parts.push(h2("Experience"));
    for (const e of r.experience) {
      const meta = [dateRange(e.start, e.end), e.location].filter(Boolean).join(" | ");
      parts.push(
        `<section><div class="row"><h3>${esc([e.role, e.company].filter(Boolean).join(", "))}</h3><span class="meta">${esc(meta)}</span></div>${ul(e.bullets)}</section>`,
      );
    }
  }
  const groups = r.skills.filter((g) => g.items.length);
  if (groups.length) {
    parts.push(h2("Skills"));
    for (const g of groups) parts.push(`<p class="tight">${g.name ? `<strong>${esc(g.name)}:</strong> ` : ""}${esc(g.items.join(", "))}</p>`);
  }
  if (r.education.length) {
    parts.push(h2("Education"));
    for (const e of r.education) parts.push(`<p class="tight">${esc([e.degree, e.school, e.year].filter(Boolean).join(", "))}</p>`);
  }
  for (const s of r.sections.filter((s) => s.items.length)) parts.push(h2(s.title || "Additional"), ul(s.items));

  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(b.name)} – Resume</title>
<style>
@page { size: letter; margin: 0.6in; }
body { font-family: Helvetica, Arial, sans-serif; font-size: 10.5pt; line-height: 1.35; color: #111; margin: 0; }
h1 { font-size: 20pt; margin: 0; }
.headline { font-size: 12pt; color: #444; margin: 2pt 0 0; }
.contact { font-size: 9.5pt; color: #555; margin: 3pt 0 0; }
h2 { font-size: 11pt; text-transform: uppercase; letter-spacing: 0.06em; border-bottom: 1px solid #aaa; padding-bottom: 2pt; margin: 14pt 0 6pt; }
h3 { font-size: 10.5pt; margin: 0; }
section { margin-bottom: 8pt; break-inside: avoid; }
.row { display: flex; justify-content: space-between; gap: 8pt; align-items: baseline; flex-wrap: wrap; }
.meta { font-size: 9.5pt; color: #555; font-style: italic; }
ul { margin: 3pt 0 0; padding-left: 14pt; }
li { margin-bottom: 1.5pt; }
p { margin: 0; }
p.tight { margin-bottom: 2pt; }
</style></head><body>${parts.join("\n")}</body></html>`;
}

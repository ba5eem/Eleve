import type { Resume } from "../types.ts";

export const dateRange = (start: string, end: string) => [start, end].filter(Boolean).join(" – ");

export function contactLine(r: Resume): string {
  return [r.basics.email, r.basics.phone, r.basics.location, ...r.basics.links].filter(Boolean).join(" | ");
}

/** Plain text: the safest format to paste into ATS application forms. */
export function toPlainText(r: Resume): string {
  const out: string[] = [];
  const b = r.basics;
  out.push(b.name.toUpperCase());
  if (b.headline) out.push(b.headline);
  const contact = contactLine(r);
  if (contact) out.push(contact);
  if (b.summary) out.push("", "SUMMARY", b.summary);
  if (r.experience.length) {
    out.push("", "EXPERIENCE");
    for (const e of r.experience) {
      out.push("", [e.role, e.company].filter(Boolean).join(", "));
      const meta = [dateRange(e.start, e.end), e.location].filter(Boolean).join(" | ");
      if (meta) out.push(meta);
      for (const bullet of e.bullets.filter((x) => x.trim())) out.push(`- ${bullet.trim()}`);
    }
  }
  if (r.skills.length) {
    out.push("", "SKILLS");
    for (const g of r.skills.filter((g) => g.items.length)) {
      out.push(g.name ? `${g.name}: ${g.items.join(", ")}` : g.items.join(", "));
    }
  }
  if (r.education.length) {
    out.push("", "EDUCATION");
    for (const e of r.education) out.push([e.degree, e.school, e.year].filter(Boolean).join(", "));
  }
  for (const s of r.sections.filter((s) => s.items.length)) {
    out.push("", s.title.toUpperCase());
    for (const item of s.items) out.push(`- ${item}`);
  }
  return out.join("\n").trim() + "\n";
}

export function toMarkdown(r: Resume): string {
  const out: string[] = [];
  const b = r.basics;
  out.push(`# ${b.name}`);
  if (b.headline) out.push(`**${b.headline}**`);
  const contact = contactLine(r);
  if (contact) out.push("", contact);
  if (b.summary) out.push("", "## Summary", "", b.summary);
  if (r.experience.length) {
    out.push("", "## Experience");
    for (const e of r.experience) {
      out.push("", `### ${[e.role, e.company].filter(Boolean).join(" · ")}`);
      const meta = [dateRange(e.start, e.end), e.location].filter(Boolean).join(" | ");
      if (meta) out.push(`*${meta}*`, "");
      for (const bullet of e.bullets.filter((x) => x.trim())) out.push(`- ${bullet.trim()}`);
    }
  }
  if (r.skills.length) {
    out.push("", "## Skills", "");
    for (const g of r.skills.filter((g) => g.items.length)) {
      out.push(g.name ? `- **${g.name}:** ${g.items.join(", ")}` : `- ${g.items.join(", ")}`);
    }
  }
  if (r.education.length) {
    out.push("", "## Education", "");
    for (const e of r.education) out.push(`- ${[e.degree, e.school, e.year].filter(Boolean).join(", ")}`);
  }
  for (const s of r.sections.filter((s) => s.items.length)) {
    out.push("", `## ${s.title}`, "");
    for (const item of s.items) out.push(`- ${item}`);
  }
  return out.join("\n").trim() + "\n";
}

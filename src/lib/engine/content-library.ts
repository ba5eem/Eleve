import {
  emptyLibrary,
  newAchievement,
  newCredential,
  newProject,
  newRole,
  newVariant,
  sortRoles,
  uniqueSkills,
  type Achievement,
  type CareerLibrary,
  type LetterPart,
  type Origin,
  type Role,
} from "./career.ts";
import { canonicalSkill, skillDef, skillsIn } from "./skills.ts";

/**
 * Career content library files: a JSON export of someone's career content
 * (`library_type: "eleve_career_content_library"`), usually written with an
 * assistant. It carries employment history, accomplishments with several
 * bullet wordings, projects, headlines, summaries, skills, credentials and
 * cover letter paragraphs, each with a status.
 *
 * Only records whose status the file marks as usable (`usage_rules.
 * default_include_statuses`, "ready" by default) are imported. Records marked
 * for review or planned are left out and counted, so nothing unconfirmed ends
 * up in a resume. Accomplishments without an employer stay unattached, and
 * extra bullet wordings become other wordings of the same line, never separate
 * achievements.
 */

export const CONTENT_LIBRARY_TYPE = "eleve_career_content_library";

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => !!v && typeof v === "object" && !Array.isArray(v);
const str = (v: unknown): string => (typeof v === "string" ? v.trim() : typeof v === "number" ? String(v) : "");
const objs = (v: unknown): Obj[] => (Array.isArray(v) ? v.filter(isObj) : []);
const strs = (v: unknown): string[] => (Array.isArray(v) ? v.map(str).filter(Boolean) : []);

/** True when parsed JSON looks like a career content library file. */
export function isContentLibrary(data: unknown): data is Obj {
  if (!isObj(data)) return false;
  if (data.library_type === CONTENT_LIBRARY_TYPE) return true;
  return Array.isArray(data.employment_history) && Array.isArray(data.accomplishments) && "schema_version" in data;
}

export interface ContentImport {
  library: CareerLibrary;
  /** Records left out because their status isn't one to use (review, planned…), by status. */
  excluded: Record<string, number>;
  /** Records that couldn't be used: no text, or placeholders Elevé can't fill. */
  skipped: number;
}

const URLISH = /^(https?:\/\/)?[\w-]+(\.[\w-]+)+(\/\S*)?$/i;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "2025-04" → "Apr 2025", "2019" → "2019"; anything else is kept as written. */
export function formatContentDate(v: unknown): string {
  const s = str(v);
  const m = s.match(/^(\d{4})-(\d{1,2})(?:-\d{1,2})?$/);
  if (m && Number(m[2]) >= 1 && Number(m[2]) <= 12) return `${MONTHS[Number(m[2]) - 1]} ${m[1]}`;
  return s;
}

/** "{{role}}" → "{role}". Returns null when the text has a placeholder Elevé can't fill. */
function letterText(text: string): string | null {
  const t = text.replace(/\{\{\s*(\w+)\s*\}\}/g, "{$1}");
  const unknown = [...t.matchAll(/\{(\w+)\}/g)].some((m) => !/^(company|role|title|position)$/i.test(m[1]));
  return unknown || /\[[A-Z][\w\s]*\]/.test(t) ? null : t;
}

export function libraryFromContentLibrary(data: unknown, origin: Origin = "import"): ContentImport {
  const lib = emptyLibrary();
  const excluded: Record<string, number> = {};
  let skipped = 0;
  if (!isContentLibrary(data)) return { library: lib, excluded, skipped };

  const rules = isObj(data.usage_rules) ? data.usage_rules : {};
  const include = new Set(strs(rules.default_include_statuses).map((s) => s.toLowerCase()));
  if (!include.size) include.add("ready");
  /** Records without a status are usable; others only when their status is. */
  const usable = (r: Obj): boolean => {
    const status = str(r.status).toLowerCase();
    if (!status || include.has(status)) return true;
    excluded[status] = (excluded[status] ?? 0) + 1;
    return false;
  };

  // Profile. Phone numbers and street addresses are not part of the format.
  const profile = isObj(data.profile) ? data.profile : {};
  const contact = isObj(profile.contact) ? profile.contact : {};
  const loc = profile.location;
  lib.profile = {
    name: str(profile.name),
    email: str(contact.email),
    phone: str(contact.phone),
    location: isObj(loc) ? [str(loc.city), str(loc.region), str(loc.country)].filter(Boolean).join(", ") : str(loc),
    links: uniqueSkills(Object.entries(contact).filter(([k]) => !/^(email|phone)$/.test(k)).map(([, v]) => str(v)).filter((v) => URLISH.test(v))),
  };

  const letter = (text: unknown, part: LetterPart, label: string) => {
    const raw = str(text);
    if (!raw) return;
    const t = letterText(raw);
    if (t == null) {
      skipped++;
      return;
    }
    lib.letterParagraphs.push({ ...newVariant(t, label), part, skills: skillsIn(t) });
  };

  /** One achievement from a list of wordings: the first is the line, the rest are its other wordings. */
  const achievement = (wordings: Obj[] | string[], keywords: string[]): Achievement | null => {
    const texts = wordings
      .map((w) => (typeof w === "string" ? { text: w } : w))
      .filter((w) => !("status" in w) || usable(w))
      .map((w) => str(w.text))
      .filter(Boolean);
    if (!texts.length) return null;
    const a = newAchievement(texts[0], origin, keywords.flatMap((k) => skillDef(k)?.name ?? []));
    const seen = new Set([a.text.toLowerCase()]);
    for (const t of texts.slice(1)) {
      if (seen.has(t.toLowerCase())) continue;
      seen.add(t.toLowerCase());
      a.variants.push({ text: t, appId: "", at: a.createdAt });
    }
    return a;
  };

  // Roles.
  const roleById = new Map<string, Role>();
  const roleOfAccomplishment = new Map<string, Role>();
  for (const e of objs(data.employment_history)) {
    if (!usable(e)) continue;
    const company = str(e.organization) || str(e.company);
    const title = str(e.title);
    if (!company && !title) {
      skipped++;
      continue;
    }
    const start = formatContentDate(e.start);
    const end = formatContentDate(e.end) || (start ? "Present" : "");
    const role = newRole({ company, title, location: str(e.location), start, end }, [], origin);
    lib.roles.push(role);
    if (str(e.id)) roleById.set(str(e.id), role);
    for (const id of strs(e.accomplishment_ids)) roleOfAccomplishment.set(id, role);
  }

  // Accomplishments: attached only to the employer the file names.
  for (const acc of objs(data.accomplishments)) {
    if (!usable(acc)) continue;
    const content = isObj(acc.content) ? acc.content : {};
    const a = achievement(objs(content.resume_bullets), strs(acc.keywords));
    if (!a) {
      skipped++;
      continue;
    }
    const empId = str(acc.employment_id);
    const role = empId ? roleById.get(empId) ?? roleOfAccomplishment.get(str(acc.id)) : undefined;
    (role ? role.achievements : lib.loose).push(a);
    for (const c of objs(content.cover_letter)) if (!("status" in c) || usable(c)) letter(c.text, "body", str(acc.title));
  }

  // Projects.
  for (const p of objs(data.projects)) {
    if (!usable(p)) continue;
    const name = str(p.title) || str(p.name);
    if (!name) {
      skipped++;
      continue;
    }
    const content = isObj(p.content) ? p.content : {};
    const project = newProject({ name, link: strs(p.links)[0] ?? str(p.link), description: str(p.description) }, [], origin);
    const a = achievement(objs(content.resume_bullets), strs(p.keywords));
    if (a) project.achievements.push(a);
    lib.projects.push(project);
    for (const c of objs(content.cover_letter)) if (!("status" in c) || usable(c)) letter(c.text, "body", name);
  }

  // Founded businesses: a resume line under the matching role when there is one.
  for (const e of objs(data.entrepreneurship)) {
    if (!usable(e)) continue;
    const content = isObj(e.content) ? e.content : {};
    const a = achievement([str(content.resume_bullet)].filter(Boolean), []);
    if (a) {
      const name = str(e.name).toLowerCase();
      const role = name ? lib.roles.find((r) => r.company.toLowerCase() === name) : undefined;
      (role ? role.achievements : lib.loose).push(a);
    }
    letter(content.cover_letter, "body", str(e.name));
  }

  // How the person works with AI tools: a headline, a line and a letter paragraph.
  for (const e of objs(data.ai_assisted_engineering)) {
    if (!usable(e)) continue;
    if (str(e.headline)) lib.headlines.push(newVariant(str(e.headline), "AI-assisted engineering"));
    const a = achievement([str(e.resume_bullet)].filter(Boolean), []);
    if (a) lib.loose.push(a);
    letter(e.cover_letter, "body", "AI-assisted engineering");
  }

  for (const h of objs(data.professional_headlines)) if (usable(h) && str(h.text)) lib.headlines.push(newVariant(str(h.text).replace(/\s+/g, " "), strs(h.relevant_roles).join(", ")));
  for (const s of objs(data.professional_summaries)) if (usable(s) && str(s.text)) lib.summaries.push(newVariant(str(s.text), strs(s.relevant_roles).join(", ")));

  for (const o of objs(data.cover_letter_openings)) if (usable(o)) letter(o.text, "opening", strs(o.relevant_roles).join(", "));
  for (const c of objs(data.cover_letter_closings)) if (usable(c)) letter(c.text, "closing", str(c.focus));

  // Skills the file allows as keywords.
  lib.skills = uniqueSkills(
    objs(data.technical_skills)
      .filter((s) => usable(s) && s.keyword_eligible !== false)
      .map((s) => canonicalSkill(str(s.name)))
      .filter(Boolean),
  );

  // Education and certifications. Studying for or interested in a certificate is not holding it.
  for (const c of objs(data.education_and_certifications)) {
    if (!usable(c)) continue;
    const type = str(c.type).toLowerCase();
    const name = str(c.name) || str(c.title);
    if (!name || /study|interest|planned|in_progress/.test(type)) {
      skipped++;
      continue;
    }
    const year = str(c.end) || str(c.year) || str(c.start);
    const org = str(c.organization) || str(c.issuer) || str(c.school);
    if (type === "award") lib.loose.push(newAchievement([name, org, year].filter(Boolean).join(", "), origin));
    else lib.credentials.push(newCredential(type === "education" ? "education" : "certification", name, org, year.slice(0, 4)));
  }

  lib.roles = sortRoles(lib.roles);
  lib.updatedAt = Date.now();
  return { library: lib, excluded, skipped };
}

/** "Left out 12 records marked review and 3 marked planned." or "" when nothing was. */
export function excludedMessage(excluded: Record<string, number>): string {
  const parts = Object.entries(excluded)
    .filter(([, n]) => n > 0)
    .map(([status, n]) => `${n} marked ${status}`);
  if (!parts.length) return "";
  const total = Object.values(excluded).reduce((a, b) => a + b, 0);
  return `Left out ${total} record${total === 1 ? "" : "s"} not marked ready (${parts.join(", ")}).`;
}

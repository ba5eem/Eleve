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
 * bullet wordings, projects, headlines, summaries, skills, credentials, cover
 * letter paragraphs and interview stories, each with a status.
 *
 * Everything with text is imported, whatever its status. The status and other
 * facts about a record (project stage, how a skill was used, the file's notes)
 * become informational tags, e.g. "status: review", shown next to the item so
 * the user decides what to keep, edit or delete. Nothing is dropped quietly:
 * the result lists every section that has no place in the library and every
 * record that had no text.
 */

export const CONTENT_LIBRARY_TYPE = "eleve_career_content_library";

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => !!v && typeof v === "object" && !Array.isArray(v);
const str = (v: unknown): string => (typeof v === "string" ? v.trim() : typeof v === "number" || typeof v === "boolean" ? String(v) : "");
const objs = (v: unknown): Obj[] => (Array.isArray(v) ? v.filter(isObj) : []);
const strs = (v: unknown): string[] => (Array.isArray(v) ? v.map(str).filter(Boolean) : []);

/** True when parsed JSON looks like a career content library file. */
export function isContentLibrary(data: unknown): data is Obj {
  if (!isObj(data)) return false;
  if (data.library_type === CONTENT_LIBRARY_TYPE) return true;
  return Array.isArray(data.employment_history) && Array.isArray(data.accomplishments) && "schema_version" in data;
}

/** Sections read into the library. Anything else in the file is listed in `notImported`. */
const IMPORTED = new Set([
  "profile",
  "employment_history",
  "accomplishments",
  "projects",
  "professional_headlines",
  "professional_summaries",
  "technical_skills",
  "domain_expertise",
  "professional_strengths",
  "career_positioning",
  "cover_letter_openings",
  "cover_letter_closings",
  "interview_stories",
  "education_and_certifications",
  "entrepreneurship",
  "ai_assisted_engineering",
]);
/** Describe the file itself rather than the person's career. */
const ABOUT_THE_FILE = new Set(["schema_version", "library_type", "created_at", "language", "purpose", "usage_rules", "statistics"]);

export interface ContentImport {
  library: CareerLibrary;
  /** How many imported records had each status, e.g. { ready: 40, review: 12 }. */
  statuses: Record<string, number>;
  /** Sections of the file with no place in the library, with how many records each holds. */
  notImported: { section: string; count: number }[];
  /** Records with no text or name, so there was nothing to import. */
  empty: number;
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

const words = (v: string) => v.replace(/_/g, " ");

export function libraryFromContentLibrary(data: unknown, origin: Origin = "import"): ContentImport {
  const lib = emptyLibrary();
  const statuses: Record<string, number> = {};
  let empty = 0;
  if (!isContentLibrary(data)) return { library: lib, statuses, notImported: [], empty };

  /** Tags for a record: its status, then any extras that have a value. */
  const tagsFor = (r: Obj, extra: [string, unknown][] = []): string[] => {
    const status = str(r.status).toLowerCase();
    if (status) statuses[status] = (statuses[status] ?? 0) + 1;
    const tags = [status && `status: ${status}`];
    for (const [k, v] of extra) {
      const val = Array.isArray(v) ? strs(v).join(", ") : str(v);
      if (val) tags.push(k ? `${k}: ${words(val)}` : val);
    }
    return uniqueSkills(tags.filter((t): t is string => !!t));
  };
  const tagged = <T extends object>(x: T, tags: string[]): T => (tags.length ? { ...x, tags } : x);

  // Profile.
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
  if (str(profile.positioning)) lib.summaries.push(tagged(newVariant(str(profile.positioning), "Positioning"), ["positioning"]));

  /** "{{role}}" → "{role}". Placeholders Elevé can't fill stay as written and are tagged. */
  const letter = (text: unknown, part: LetterPart, label: string, tags: string[]) => {
    const raw = str(text);
    if (!raw) return;
    const t = raw.replace(/\{\{\s*(\w+)\s*\}\}/g, "{$1}");
    const unknown = [...t.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).filter((k) => !/^(company|role|title|position)$/i.test(k));
    const all = unknown.length ? [...tags, `fill in: ${unknown.join(", ")}`] : tags;
    lib.letterParagraphs.push(tagged({ ...newVariant(t, label), part, skills: skillsIn(t) }, all));
  };

  /** One achievement from a list of wordings: the first is the line, the rest are its other wordings. */
  const achievement = (wordings: (Obj | string)[], keywords: string[], tags: string[]): Achievement | null => {
    const texts = wordings.map((w) => str(typeof w === "string" ? w : w.text)).filter(Boolean);
    if (!texts.length) return null;
    const a = newAchievement(texts[0], origin, keywords.flatMap((k) => skillDef(k)?.name ?? []));
    const seen = new Set([a.text.toLowerCase()]);
    for (const t of texts.slice(1)) {
      if (seen.has(t.toLowerCase())) continue;
      seen.add(t.toLowerCase());
      a.variants.push({ text: t, appId: "", at: a.createdAt });
    }
    return tagged(a, tags);
  };

  // Roles.
  const roleById = new Map<string, Role>();
  for (const e of objs(data.employment_history)) {
    const company = str(e.organization) || str(e.company);
    const title = str(e.title);
    const tags = tagsFor(e, [["summary", e.summary], ["note", e.notes]]);
    if (!company && !title) {
      empty++;
      continue;
    }
    const start = formatContentDate(e.start);
    const end = formatContentDate(e.end) || (start ? "Present" : "");
    const role = tagged(newRole({ company, title, location: str(e.location), start, end }, [], origin), tags);
    lib.roles.push(role);
    if (str(e.id)) roleById.set(str(e.id), role);
  }

  // Accomplishments: attached only to the employer the file names.
  for (const acc of objs(data.accomplishments)) {
    const content = isObj(acc.content) ? acc.content : {};
    const role = roleById.get(str(acc.employment_id));
    const tags = tagsFor(acc, [["", role ? "" : "no employer"], ["note", acc.notes]]);
    const a = achievement(objs(content.resume_bullets), strs(acc.keywords), tags);
    if (a) (role ? role.achievements : lib.loose).push(a);
    for (const c of objs(content.cover_letter)) letter(c.text, "body", str(acc.title), tags);
    if (!a && !objs(content.cover_letter).length) empty++;
  }

  // Projects.
  for (const p of objs(data.projects)) {
    const name = str(p.title) || str(p.name);
    const tags = tagsFor(p, [["stage", p.project_stage], ["note", p.notes]]);
    if (!name) {
      empty++;
      continue;
    }
    const content = isObj(p.content) ? p.content : {};
    const links = strs(p.links);
    const project = tagged(newProject({ name, link: links[0] ?? str(p.link), description: str(p.description) }, [], origin), links.length > 1 ? [...tags, `links: ${links.slice(1).join(", ")}`] : tags);
    const a = achievement(objs(content.resume_bullets), strs(p.keywords), []);
    if (a) project.achievements.push(a);
    lib.projects.push(project);
    for (const c of objs(content.cover_letter)) letter(c.text, "body", name, tags);
  }

  // Founded businesses: a resume line under the matching role when there is one.
  for (const e of objs(data.entrepreneurship)) {
    const content = isObj(e.content) ? e.content : {};
    const tags = tagsFor(e, [["", "entrepreneurship"]]);
    const a = achievement([str(content.resume_bullet)], [], tags);
    if (a) {
      const name = str(e.name).toLowerCase();
      const role = name ? lib.roles.find((r) => r.company.toLowerCase() === name) : undefined;
      (role ? role.achievements : lib.loose).push(a);
    }
    letter(content.cover_letter, "body", str(e.name), tags);
    if (!a && !str(content.cover_letter)) empty++;
  }

  // How the person works with AI tools: a headline, a line and a letter paragraph.
  for (const e of objs(data.ai_assisted_engineering)) {
    const tags = tagsFor(e, [["", "AI-assisted engineering"], ["note", e.notes]]);
    if (str(e.headline)) lib.headlines.push(tagged(newVariant(str(e.headline), "AI-assisted engineering"), tags));
    const a = achievement([str(e.resume_bullet)], [], tags);
    if (a) lib.loose.push(a);
    letter(e.cover_letter, "body", "AI-assisted engineering", tags);
  }

  for (const h of objs(data.professional_headlines)) {
    const tags = tagsFor(h, [["note", h.note]]);
    if (str(h.text)) lib.headlines.push(tagged(newVariant(str(h.text).replace(/\s+/g, " "), strs(h.relevant_roles).join(", ")), tags));
    else empty++;
  }
  for (const s of objs(data.professional_summaries)) {
    const tags = tagsFor(s);
    if (str(s.text)) lib.summaries.push(tagged(newVariant(str(s.text), strs(s.relevant_roles).join(", ")), tags));
    else empty++;
  }
  for (const s of objs(data.career_positioning)) {
    const tags = tagsFor(s, [["", "positioning"]]);
    if (str(s.text)) lib.summaries.push(tagged(newVariant(str(s.text), str(s.name)), tags));
    else empty++;
  }
  for (const s of objs(data.professional_strengths)) {
    const tags = tagsFor(s, [["", "strength"]]);
    if (str(s.text)) lib.summaries.push(tagged(newVariant(str(s.text), str(s.name)), tags));
    else empty++;
  }

  for (const o of objs(data.cover_letter_openings)) {
    const n = lib.letterParagraphs.length;
    letter(o.text, "opening", strs(o.relevant_roles).join(", "), tagsFor(o, [["note", o.usage_note]]));
    if (lib.letterParagraphs.length === n) empty++;
  }
  for (const c of objs(data.cover_letter_closings)) {
    const n = lib.letterParagraphs.length;
    letter(c.text, "closing", str(c.focus), tagsFor(c));
    if (lib.letterParagraphs.length === n) empty++;
  }
  // Interview stories become body paragraphs to reword. They read as notes until then
  // (situation, task, action and result run together), so they are marked for review
  // and stay out of generated letters until the user rewords one and marks it ready.
  for (const st of objs(data.interview_stories)) {
    const text = (["situation", "task", "action", "result"] as const).map((k) => str(st[k])).filter(Boolean).join(" ");
    const n = lib.letterParagraphs.length;
    const tags = tagsFor(st, [["", "interview story"], ["note", st.note]]).filter((t) => !t.startsWith("status: "));
    letter(text, "body", "Interview story", ["status: review", ...tags]);
    if (lib.letterParagraphs.length === n) empty++;
  }

  // Skills and domain expertise, with how each was used.
  const skillTags: Record<string, string[]> = {};
  const addSkill = (name: string, tags: string[]) => {
    if (!name) {
      empty++;
      return;
    }
    const key = name.toLowerCase();
    lib.skills.push(name);
    if (tags.length) skillTags[key] = uniqueSkills([...(skillTags[key] ?? []), ...tags]);
  };
  for (const s of objs(data.technical_skills)) {
    const tags = tagsFor(s, [
      ["", s.keyword_eligible === false ? "not keyword-eligible" : ""],
      ["experience", s.experience_type],
      ["years", s.years],
      ["level", s.proficiency],
      ["note", s.notes],
    ]);
    addSkill(canonicalSkill(str(s.name)), tags);
  }
  for (const d of objs(data.domain_expertise)) addSkill(str(d.name), tagsFor(d, [["", "domain expertise"], ["level", d.level]]));
  lib.skills = uniqueSkills(lib.skills);
  if (Object.keys(skillTags).length) lib.skillTags = skillTags;

  // Education and certifications, including ones being studied for, which the tags say.
  for (const c of objs(data.education_and_certifications)) {
    const type = str(c.type).toLowerCase();
    const name = str(c.name) || str(c.title);
    const tags = tagsFor(c, [["type", type && type !== "education" && type !== "certification" ? type : ""], ["", c.start && c.end ? `${str(c.start)}–${str(c.end)}` : ""], ["note", c.notes]]);
    if (!name) {
      empty++;
      continue;
    }
    const year = str(c.end) || str(c.year) || str(c.start);
    const org = str(c.organization) || str(c.issuer) || str(c.school);
    lib.credentials.push(tagged(newCredential(type === "education" ? "education" : "certification", name, org, year.slice(0, 4)), tags));
  }

  const notImported = Object.entries(data)
    .filter(([k]) => !IMPORTED.has(k) && !ABOUT_THE_FILE.has(k))
    .map(([section, v]) => ({ section, count: Array.isArray(v) ? v.length : isObj(v) ? Object.keys(v).length : 1 }))
    .filter((x) => x.count > 0);

  lib.roles = sortRoles(lib.roles);
  lib.updatedAt = Date.now();
  return { library: lib, statuses, notImported, empty };
}

/** Plain-language account of what an import holds and what it couldn't use. */
export function contentImportNote(r: Pick<ContentImport, "statuses" | "notImported" | "empty">): string[] {
  const out: string[] = [];
  const marked = Object.entries(r.statuses).filter(([s, n]) => n > 0 && s !== "ready");
  if (marked.length) out.push(`Imported everything, including ${marked.map(([s, n]) => `${n} marked ${s}`).join(" and ")}. Each item shows its status. Items not marked ready stay out of packets until you change their status to ready or done.`);
  if (r.notImported.length) out.push(`Not imported, because the library has no place for them: ${r.notImported.map((x) => `${words(x.section)} (${x.count})`).join(", ")}.`);
  if (r.empty) out.push(`${r.empty} record${r.empty === 1 ? " had" : "s had"} no text, so there was nothing to import.`);
  return out;
}

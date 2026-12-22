import type { Resume } from "../types.ts";
import {
  emptyLibrary,
  newAchievement,
  newCredential,
  newProject,
  newRole,
  newVariant,
  sortRoles,
  uniqueSkills,
  type CareerLibrary,
  type LetterParagraph,
  type Origin,
  type Project,
  type Role,
} from "./career.ts";
import { canonicalSkill, skillsIn } from "./skills.ts";

/**
 * Turning existing resumes into a career library.
 *
 * - `libraryFromResume` converts a structured resume (older Elevé versions,
 *   JSON backups).
 * - `parseResumeText` reads plain text extracted from a PDF, Word file or a
 *   paste. It is heuristic: section headings, date ranges and bullet markers
 *   carry most of the structure. The user reviews the result before saving.
 */

export function libraryFromResume(r: Resume, origin: Origin = "legacy"): CareerLibrary {
  const lib = emptyLibrary();
  lib.profile = { name: r.basics.name, email: r.basics.email, phone: r.basics.phone, location: r.basics.location, links: [...r.basics.links] };
  if (r.basics.headline.trim()) lib.headlines.push(newVariant(r.basics.headline, r.label));
  if (r.basics.summary.trim()) lib.summaries.push(newVariant(r.basics.summary, r.label));
  lib.roles = sortRoles(r.experience.map((e) => newRole({ company: e.company, title: e.role, location: e.location, start: e.start, end: e.end }, e.bullets, origin)));
  lib.skills = uniqueSkills(r.skills.flatMap((g) => g.items).map(canonicalSkill));
  lib.credentials = r.education.map((e) => newCredential("education", e.degree, e.school, e.year));
  for (const s of r.sections) {
    const title = s.title.toLowerCase();
    if (/cert|licen/.test(title)) for (const item of s.items) lib.credentials.push(certFromLine(item));
    else if (/project|portfolio/.test(title)) lib.projects.push(...s.items.map((item) => projectFromLine(item, origin)));
    else for (const item of s.items) lib.loose.push(newAchievement(item, origin));
  }
  lib.updatedAt = Date.now();
  return lib;
}

function certFromLine(line: string) {
  const year = line.match(/\b(19|20)\d{2}\b/)?.[0] ?? "";
  const title = line.replace(/\(?\b(19|20)\d{2}\b\)?/, "").replace(/[\s,–-]+$/, "").trim();
  const [name, org = ""] = title.split(/\s+[–|-]\s+|,\s+(?=[A-Z])/);
  return newCredential("certification", name, org, year);
}

function projectFromLine(line: string, origin: Origin): Project {
  const link = line.match(/\b(?:https?:\/\/)?[\w-]+(?:\.[\w-]+)+(?:\/\S*)?/)?.[0] ?? "";
  const [name, ...rest] = line.split(/\s*[:–—]\s+|\s+-\s+/);
  return newProject({ name: name.trim(), link: /\./.test(link) && !/\s/.test(link) ? link : "", description: rest.join(" – ").trim() }, [], origin);
}

// ---------------------------------------------------------------------------
// Plain-text parsing
// ---------------------------------------------------------------------------

type Section = "header" | "summary" | "experience" | "skills" | "education" | "certifications" | "projects" | "other";

const HEADINGS: [Section, RegExp][] = [
  ["summary", /^(professional\s+|career\s+)?(summary|profile|objective|about(\s+me)?)$/i],
  ["experience", /^(professional\s+|work\s+|relevant\s+)?(experience|employment(\s+history)?|work\s+history|career\s+history)$/i],
  ["skills", /^(technical\s+|core\s+|key\s+)?(skills|competencies|technologies|tech\s+stack|expertise|skills\s*(&|and)\s*\w+)$/i],
  ["education", /^(education|academic\s+background|education\s*(&|and)\s*training)$/i],
  ["certifications", /^(certifications?|licen[cs]es?(\s*(&|and)\s*certifications?)?|certifications?\s*(&|and)\s*licen[cs]es?)$/i],
  ["projects", /^(projects|personal\s+projects|side\s+projects|portfolio|selected\s+projects|open\s+source)$/i],
  ["other", /^(volunteer(ing)?|awards|publications|interests|languages|references|activities|honors)$/i],
];

const BULLET = /^\s*(?:[-*•·●▪◦‣➢►–]|\d+[.)])\s+/;
const MONTH = "(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\\.?";
const DATE = `(?:${MONTH}\\s+\\d{4}|\\d{1,2}\\/\\d{4}|\\d{4})`;
const RANGE = new RegExp(`(${DATE})\\s*(?:-|–|—|to|until)\\s*(${DATE}|present|current|now)`, "i");
const TITLE_WORDS = /\b(engineer|developer|manager|designer|analyst|specialist|lead|director|architect|consultant|scientist|coordinator|associate|administrator|officer|representative|assistant|technician|intern|head|vp|president|founder|owner|programmer|teacher|nurse|writer|editor|accountant|supervisor|agent|clerk|advisor|strategist|producer)\b/i;

function headingOf(line: string): Section | null {
  const l = line.replace(/[:|]+$/, "").trim();
  if (!l || l.length > 40) return null;
  for (const [sec, re] of HEADINGS) if (re.test(l)) return sec;
  return null;
}

/** Split "Senior Engineer, Northwind" / "Northwind — Senior Engineer" / "Engineer at Acme". */
export function splitTitleCompany(text: string): { title: string; company: string } {
  const t = text.replace(/\s+/g, " ").trim().replace(/[|,–—-]+$/, "").trim();
  const parts = t.split(/\s+at\s+|\s*[|–—]\s*|\s+-\s+|,\s+/).map((p) => p.trim()).filter(Boolean);
  if (parts.length < 2) return TITLE_WORDS.test(t) ? { title: t, company: "" } : { title: "", company: t };
  const titleIdx = parts.findIndex((p) => TITLE_WORDS.test(p));
  if (titleIdx === -1) return { title: parts[0], company: parts.slice(1).join(", ") };
  const title = parts[titleIdx];
  const company = parts.filter((_, i) => i !== titleIdx)[0] ?? "";
  return { title, company };
}

function cleanDate(s: string): string {
  const t = s.trim();
  if (/present|current|now/i.test(t)) return "Present";
  return t.replace(/\b([a-z])/i, (c) => c.toUpperCase()).replace(/^(\w{3})\w*\.?\s/, (_, m) => `${m} `);
}

const LOCATION_RE = /\b([Rr]emote|[Hh]ybrid|[A-Z][a-zA-Z .]+,\s*[A-Z]{2}\b|[A-Z][a-zA-Z .]+,\s*[A-Z][a-z]+)\b/;

export interface ParseResult {
  library: CareerLibrary;
  /** Lines we could not place, shown so nothing is silently lost. */
  unplaced: string[];
}

export function parseResumeText(raw: string, origin: Origin = "import"): ParseResult {
  const lib = emptyLibrary();
  const unplaced: string[] = [];
  const lines = raw
    .replace(/\r/g, "")
    .split("\n")
    .map((l) => l.replace(/\t/g, " ").replace(/\s+$/, ""))
    .filter((l) => l.trim());

  // Join wrapped bullet lines (common in PDF text): a line that starts in
  // lowercase continues the previous one.
  const joined: string[] = [];
  for (const l of lines) {
    const prev = joined[joined.length - 1];
    if (prev && /^\s*[a-z(]/.test(l) && !BULLET.test(l) && !headingOf(l) && !RANGE.test(l) && prev.length > 30) joined[joined.length - 1] = `${prev} ${l.trim()}`;
    else joined.push(l.trim());
  }

  let section: Section = "header";
  const header: string[] = [];
  const summary: string[] = [];
  let role: Role | null = null;
  let project: Project | null = null;
  let pendingTitle: string | null = null;

  const startRole = (titleLine: string, range?: RegExpMatchArray | null, rest = "") => {
    const { title, company } = splitTitleCompany(titleLine);
    role = newRole({ title, company }, [], origin);
    if (range) {
      role.start = cleanDate(range[1]);
      role.end = cleanDate(range[2]);
    }
    const loc = rest.match(LOCATION_RE)?.[0];
    if (loc) role.location = loc.trim();
    lib.roles.push(role);
  };

  for (const line of joined) {
    const h = headingOf(line);
    if (h) {
      section = h;
      role = null;
      project = null;
      pendingTitle = null;
      continue;
    }
    const isBullet = BULLET.test(line);
    const text = line.replace(BULLET, "").trim();

    switch (section) {
      case "header":
        header.push(line);
        break;
      case "summary":
        summary.push(text);
        break;
      case "skills": {
        const items = text.replace(/^[^:]{2,30}:\s*/, "").split(/\s*[,;|•·]\s*|\s{2,}/).map((s) => s.trim()).filter((s) => s && s.length <= 40);
        lib.skills.push(...items.map(canonicalSkill));
        break;
      }
      case "education": {
        const year = text.match(/\b(19|20)\d{2}\b(?!.*\b(19|20)\d{2}\b)/)?.[0] ?? "";
        const body = text.replace(RANGE, "").replace(/\(?\b(19|20)\d{2}\b\)?/g, "").replace(/[\s,|–-]+$/, "").trim();
        const parts = body.split(/\s*[|–—]\s*|,\s+(?=[A-Z])/).filter(Boolean);
        const degreeIdx = parts.findIndex((p) => /\b(b\.?s|b\.?a|m\.?s|m\.?a|mba|ph\.?d|bachelor|master|associate|diploma|degree|certificate)\b/i.test(p));
        let title = degreeIdx >= 0 ? parts.splice(degreeIdx, 1)[0] : parts.shift() ?? body;
        const SCHOOL = /universit|college|institute|school|academy|polytechnic/i;
        // "BS, Computer Science, State University": the subject belongs to the degree.
        if (parts.length > 1 && !SCHOOL.test(parts[0]) && parts.slice(1).some((p) => SCHOOL.test(p))) title = `${title}, ${parts.shift()}`;
        if (title) lib.credentials.push(newCredential("education", title, parts.join(", "), year));
        break;
      }
      case "certifications":
        lib.credentials.push(certFromLine(text));
        break;
      case "projects":
        if (isBullet && project) project.achievements.push(newAchievement(text, origin));
        else if (!isBullet && text.split(/\s+/).length <= 14) {
          project = projectFromLine(text, origin);
          lib.projects.push(project);
        } else if (project) project.achievements.push(newAchievement(text, origin));
        else unplaced.push(line);
        break;
      case "experience": {
        const range = text.match(RANGE);
        if (range) {
          const before = text.slice(0, range.index).replace(/[\s|,–—(\[-]+$/, "").trim();
          const after = text.slice((range.index ?? 0) + range[0].length);
          if (before && !(role && !(role as Role).start && !(role as Role).achievements.length && !pendingTitle)) {
            startRole(before, range, after);
          } else if (pendingTitle) {
            startRole(pendingTitle, range, `${before} ${after}`);
          } else if (role && !(role as Role).start) {
            (role as Role).start = cleanDate(range[1]);
            (role as Role).end = cleanDate(range[2]);
            const loc = `${before} ${after}`.match(LOCATION_RE)?.[0];
            if (loc && !(role as Role).location) (role as Role).location = loc.trim();
          } else {
            startRole(before || "Untitled role", range, after);
          }
          pendingTitle = null;
          break;
        }
        // A bullet, a long line, or a sentence (PDF and Word files often lose the bullet marks;
        // titles don't end in a full stop).
        if (isBullet || text.split(/\s+/).length > 12 || (/[.!]$/.test(text) && text.split(/\s+/).length >= 4)) {
          if (pendingTitle) {
            startRole(pendingTitle);
            pendingTitle = null;
          }
          if (role) (role as Role).achievements.push(newAchievement(text, origin));
          else lib.loose.push(newAchievement(text, origin));
          break;
        }
        // A short line without dates: a title/company line. If the current
        // role has no dates yet, it may be the company line of a two-line header.
        if (role && !(role as Role).achievements.length && (!(role as Role).company || !(role as Role).title) && !pendingTitle) {
          const r = role as Role;
          const extra = splitTitleCompany(text);
          if (!r.company) r.company = extra.company || extra.title;
          else if (!r.title) r.title = extra.title || extra.company;
          break;
        }
        if (pendingTitle) startRole(pendingTitle);
        pendingTitle = text;
        break;
      }
      default:
        unplaced.push(line);
    }
  }
  if (pendingTitle && section === "experience") startRole(pendingTitle);

  // Header: name, contact details, links, headline.
  const headerText = header.join(" \n ");
  lib.profile.email = headerText.match(/[^\s@|,]+@[^\s@|,]+\.[a-z]{2,}/i)?.[0] ?? "";
  lib.profile.phone = headerText.match(/\+?\(?\d[\d\s().-]{7,}\d/)?.[0]?.trim() ?? "";
  lib.profile.links = [...new Set(headerText.match(/\b(?:https?:\/\/)?(?:www\.)?(?:linkedin\.com|github\.com|gitlab\.com|behance\.net|dribbble\.com)\/[^\s|,]+|\bhttps?:\/\/[^\s|,]+/gi) ?? [])];
  const nameLine = header.find((l) => /^[A-Za-zÀ-ÿ'’.-]+(?:\s+[A-Za-zÀ-ÿ'’.-]+){1,3}$/.test(l.trim()) && !TITLE_WORDS.test(l));
  const name = nameLine?.trim() ?? "";
  lib.profile.name = name === name.toUpperCase() ? name.toLowerCase().replace(/(^|[\s'’-])(\p{L})/gu, (_, a, b) => a + b.toUpperCase()) : name;
  for (const l of header) {
    for (const piece of l.split(/\s*[|•·]\s*/)) {
      const p = piece.trim();
      if (!p || p.toLowerCase() === lib.profile.name.toLowerCase() || p.includes("@") || /\d{3}/.test(p) || /\.(com|net|io|dev|org)\b/i.test(p)) continue;
      if (!lib.profile.location && (/^remote$/i.test(p) || /^[A-Z][a-zA-Z .]+,\s*[A-Z]{2,}[a-zA-Z]*$/.test(p))) lib.profile.location = p;
      else if (!lib.headlines.length && TITLE_WORDS.test(p) && p.length < 70) lib.headlines.push(newVariant(p, "Imported resume"));
    }
  }
  if (summary.length) lib.summaries.push(newVariant(summary.join(" "), "Imported resume"));
  lib.skills = uniqueSkills(lib.skills);
  lib.roles = sortRoles(lib.roles.filter((r) => r.title || r.company || r.achievements.length));
  lib.updatedAt = Date.now();
  return { library: lib, unplaced };
}

const LETTER_GREETING = /^(dear|hello|hi|greetings|to whom it may concern|to the)\b.{0,80}$/i;
const LETTER_SIGNOFF = /^(sincerely|(best|kind|warm|kindest|warmest) (regards|wishes)|regards|best|yours (truly|sincerely|faithfully)|sincerely yours|respectfully|cordially|many thanks|thanks|thank you)( yours)?[,.!]?$/i;
const RESUME_SECTION = /^((professional|work|relevant) )?(experience|employment( history)?|work history|education)\s*:?$/i;

/**
 * The paragraphs of a cover letter's text, or null when it isn't a letter: a
 * greeting line, with no resume sections. The address, greeting, sign-off and
 * name are left out. A PDF gives wrapped lines without gaps, so there a
 * paragraph ends at a line that stops short after a full stop.
 */
export function parseLetterText(raw: string): LetterParagraph[] | null {
  const lines = raw.replace(/\r\n?/g, "\n").split("\n").map((l) => l.replace(/\s+/g, " ").trim());
  if (lines.some((l) => RESUME_SECTION.test(l))) return null;
  const start = lines.findIndex((l) => LETTER_GREETING.test(l) && l.split(" ").length <= 10 && !/[.?]$/.test(l));
  if (start < 0) return null;
  const end = lines.findIndex((l, i) => i > start && LETTER_SIGNOFF.test(l));
  const body = lines.slice(start + 1, end < 0 ? undefined : end);
  while (body.length && !body[0]) body.shift();
  while (body.length && !body[body.length - 1]) body.pop();
  const gaps = body.includes("");
  const full = Math.max(0, ...body.map((l) => l.length));
  const texts: string[] = [];
  let open = "";
  for (const l of body) {
    if (l) open = open ? `${open} ${l}` : l;
    if (open && (gaps ? !l : /[.!?]["”’)]?$/.test(l) && l.length < full * 0.85)) {
      texts.push(open);
      open = "";
    }
  }
  if (open) texts.push(open);
  // The employer it was written to gives way to the next one's name.
  const to = lines[start].match(/^dear (?:the )?(.+?)(?:['’]s)? (?:hiring|recruiting|recruitment|talent|people|team)\b/i)?.[1] ?? "";
  const company = /^(hiring|recruit|talent|mr|ms|mrs|dr|sir|madam|team)/i.test(to) ? "" : to;
  const named = company && new RegExp(`(?<![\\p{L}\\p{N}])${company.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\p{L}\\p{N}])`, "gu");
  const kept = texts.filter((x) => x.split(" ").length >= 5).map((x) => (named ? x.replace(named, "{company}") : x));
  if (!kept.length) return null;
  return kept.map((text, i) => {
    const part = kept.length === 1 ? "body" : i === 0 ? "opening" : i === kept.length - 1 ? "closing" : "body";
    return { ...newVariant(text), part, skills: skillsIn(text) };
  });
}

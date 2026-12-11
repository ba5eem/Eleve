import { extractKeywords, isKnownHeadingName, tagPostingLines, type Keyword } from "../keywords.ts";
import { hash, tokenSet } from "./text.ts";
import { skillsIn, skillKind } from "./skills.ts";

/**
 * Job posting analysis: turns a pasted job description into a structured
 * profile of the role, with each requirement tagged by importance and by the
 * kind of evidence that would support it.
 */

export type RequirementKind = "required" | "preferred" | "responsibility";
export type RequirementCategory = "skill" | "experience" | "education" | "certification" | "soft";

export interface Requirement {
  /** Stable id derived from the text, so decisions survive re-analysis. */
  id: string;
  text: string;
  kind: RequirementKind;
  category: RequirementCategory;
  /** Canonical skills the requirement names. */
  skills: string[];
  /** Minimum years, when the line states one ("5+ years"). */
  years?: number;
}

export interface JobProfile {
  title: string;
  company: string;
  requirements: Requirement[];
  keywords: Keyword[];
  /** Required skills first, then preferred. */
  requiredSkills: string[];
  preferredSkills: string[];
  yearsRequired?: number;
  education: string[];
  certifications: string[];
}

export const KIND_WEIGHT: Record<RequirementKind, number> = { required: 3, responsibility: 1.5, preferred: 1 };

const BULLET = /^[-*•·●▪◦‣–]\s*|^\d+[.)]\s+/;
const EDU = /\b(bachelor'?s?|master'?s?|ph\.?d|degree|b\.?s\.?c?|m\.?s\.?c?|mba|diploma|university|college|computer science|engineering degree)\b/i;
const CERT = /\b(certifi(ed|cation|cate)s?|licen[cs]e[ds]?|pmp|cpa|cissp|aws certified|azure certified|security\+|comptia|(?:teaching|state|nursing|professional|valid)\s+credential|credentialed|clearance)\b/i;
const SOFT = /\b(communicat|collaborat|team player|interpersonal|stakeholder|ownership|self-starter|detail-oriented|organized|problem[- ]solving|adaptab|curious|empath|presentation)/i;

function cleanLine(line: string): string {
  return line.replace(BULLET, "").replace(/\s+/g, " ").trim();
}

/** Guess the job title: the first short line that reads like a title. */
export function guessTitle(posting: string): string {
  const lines = posting.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const labelled = posting.match(/^(?:job\s+)?title\s*[:-]\s*(.+)$/im) ?? posting.match(/^(?:position|role)\s*[:-]\s*(.+)$/im);
  if (labelled) return tidyTitle(labelled[1]);
  for (const l of lines.slice(0, 5)) {
    if (l.length > 80 || /[.!?]$/.test(l) || BULLET.test(l)) continue;
    if (/^(about|who we are|overview|description|the role|job description|company|location|salary)\b/i.test(l)) continue;
    if (/\b(engineer|developer|manager|designer|analyst|specialist|lead|director|architect|consultant|scientist|coordinator|associate|administrator|officer|representative|assistant|technician|writer|marketer|recruiter|accountant|nurse|teacher|head of|vp|intern)\b/i.test(l)) {
      return tidyTitle(l.split(/\s+[-–|@]\s+|\s+at\s+/i)[0]);
    }
  }
  const sentence = posting.match(/(?:looking for|hiring|seeking)\s+(?:an?\s+)?([A-Z][\w+#./ -]{3,60}?)(?:\s+to\b|\s+who\b|[.,]|\s+\()/);
  return sentence ? tidyTitle(sentence[1]) : "";
}

function tidyTitle(t: string): string {
  return t.replace(/\s*\((remote|hybrid|on-?site|full[- ]time|contract)[^)]*\)\s*/gi, " ").replace(/\s+/g, " ").trim().slice(0, 80);
}

/** Where a job is: "Portland, OR", "Remote, US", "London (Hybrid)", "On-site". */
const LOCATION = /^(?:remote|hybrid|on-?site|in[- ]office)\b|^[A-Z][\w.' -]+,\s*[A-Z][\w.' ]*(?:\s*\([^)]*\))?$|^[A-Z][\w.' -]+\s*\((?:remote|hybrid|on-?site)[^)]*\)$/i;

/** Guess the company from common phrasings. Returns "" when unsure. */
export function guessCompany(posting: string): string {
  const patterns = [
    /^company\s*[:-]\s*(.+)$/im,
    /^[^\n]{3,60}?[ \t]+(?:at|@|\|)[ \t]+([A-Z][\w&.'-]*(?:[ \t]+[A-Z][\w&.'-]*){0,2})[ \t]*$/m,
    /^(?:about|why)\s+([A-Z][\w&.'-]*(?:[ \t]+[A-Z][\w&.'-]*){0,3})\s*:?\s*$/m,
    /\b(?:at|join)\s+([A-Z][\w&.'-]*(?:[ \t]+[A-Z][\w&.'-]*){0,2}),?\s+(?:we|you|our|is|the)\b/,
    /\b([A-Z][\w&.'-]*(?:[ \t]+[A-Z][\w&.'-]*){0,2})\s+is\s+(?:hiring|looking|seeking|a\s+(?:leading|fast|global|growing))/,
    /[-–|@]\s+([A-Z][\w&.'-]*(?:[ \t]+[A-Z][\w&.'-]*){0,2})\s*$/m,
  ];
  const bad = /^(the|we|our|you|this|about|us|team|role|company|job|remote|hybrid|requirements|responsibilities)$/i;
  // "Registered Nurse\nRiverside General Hospital": a short name line right under the title.
  const lines = posting.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  // "Acme Outdoor Co. — Portland, OR (Hybrid)": the name, then where.
  const nameLine = lines[1]?.replace(/\s+[-–—|·•]\s+(.+)$/, (all, where: string) => (LOCATION.test(where) ? "" : all)).replace(/\s*\((remote|hybrid|on-?site)[^)]*\)$/i, "");
  if (nameLine && /^[A-Z][\w&.'-]*(?:[ \t]+[A-Z&][\w&.'-]*){0,4}$/.test(nameLine) && !looksLikeSectionName(nameLine)) return nameLine;
  patterns.push(/^[^\n]{3,60}?[ \t]+(?:-|–|—)[ \t]+([A-Z][\w&.'-]*(?:[ \t]+[A-Z][\w&.'-]*){0,2})[ \t]*$/m);
  for (const re of patterns) {
    const m = posting.match(re);
    const name = m?.[1]?.trim().replace(/[.,:]$/, "");
    if (name && !bad.test(name) && name.length <= 40) return name;
  }
  return "";
}

/**
 * Team and audience names aren't skills: "work with design, engineering and
 * marketing", "collaborate with product managers", "present insights to
 * leadership". Drop those skills when the line only names them as people.
 */
const TEAM_SKILLS = new Set(["Marketing", "Product Management", "Leadership", "Sales", "Project Management", "UX Design", "Customer Service"]);
export function withoutAudience(line: string, skills: string[]): string[] {
  const collab = /\b(work(?:ing)?|partner(?:ing)?|collaborat\w*|liais\w*|coordinat\w*)\s+(?:closely\s+|cross-functionally\s+)?(?:with|across|alongside)\b/i.test(line);
  const toLeaders = /\b(?:to|with|for)\s+(?:the\s+|our\s+)?(?:senior\s+|executive\s+)?leadership\b/i.test(line);
  return skills.filter((s) => !(collab && TEAM_SKILLS.has(s)) && !(toLeaders && s === "Leadership"));
}

function looksLikeSectionName(line: string): boolean {
  return /^(about|overview|responsibilities|requirements|qualifications|benefits|what|who|the role|job description|summary|description|location|remote|hybrid|full[- ]time|part[- ]time|contract)\b/i.test(line);
}

/**
 * Minimum years a line asks for: "5+ years", "3-5 years" (3), "2.5 years"
 * (2.5), "1½ years". The number must start at a word boundary, so the "5"
 * in "2.5" is never read on its own.
 */
export function yearsIn(text: string): number | undefined {
  const m = text
    .replace(/(\d)\s*½/g, "$1.5")
    .match(/(?<![\d.,])(\d{1,2}(?:\.\d{1,2})?)\s*\+?\s*(?:(?:-|–|to)\s*\d{1,2}(?:\.\d{1,2})?\s*\+?\s*)?(?:years?|yrs?)\b/i);
  if (!m) return undefined;
  const n = Number(m[1]);
  return n > 0 && n <= 50 ? n : undefined;
}

/** Degree level a line names: 4 doctorate, 3 master's, 2 bachelor's, 1 associate or diploma, 0 none. */
export function degreeLevel(text: string, pick: "highest" | "lowest" = "highest"): number {
  const t = text.toLowerCase();
  const levels = [
    /ph\.?d|doctor/.test(t) && 4,
    /master|\bm\.?s\.?c?\b|\bmba\b|\bm\.?a\.?\b|\bmeng\b/.test(t) && 3,
    /bachelor|\bb\.?s\.?c?\b|\bb\.?a\.?\b|\bbeng\b|undergraduate/.test(t) && 2,
    /associate|diploma|certificate/.test(t) && 1,
  ].filter((x): x is number => typeof x === "number");
  if (!levels.length) return 0;
  // A posting's "Bachelor's or Master's" asks for the lower one; a person's
  // "BSc, MSc" holds the higher.
  return pick === "lowest" ? Math.min(...levels) : Math.max(...levels);
}

function categorize(text: string, skills: string[]): RequirementCategory {
  if (CERT.test(text)) return "certification";
  if (EDU.test(text) && !skills.some((s) => skillKind(s) === "tech")) return "education";
  const tech = skills.filter((s) => skillKind(s) !== "soft");
  if (tech.length) return "skill";
  if (SOFT.test(text) || skills.length) return "soft";
  return "experience";
}

/**
 * Analyze a job posting. Requirements come from bullet points (and short
 * sentences) under requirement, responsibility and nice-to-have headings.
 * Benefits and company boilerplate are ignored.
 */
export function parseJob(posting: string, ignored: string[] = []): JobProfile {
  const keywords = extractKeywords(posting, ignored);
  const ignoredSet = new Set(ignored.map((i) => i.toLowerCase()));
  const tagged = tagPostingLines(posting);
  const requirements: Requirement[] = [];
  const seen = new Set<string>();
  let sawSection = false;
  let inAbout = false;

  tagged.forEach(({ text, mode, heading }) => {
    const raw = text;
    if (!raw || heading) {
      if (heading) {
        // The title and company lines read like headings but start no section.
        if (sawSection || /:$/.test(raw) || isKnownHeadingName(raw)) sawSection = true;
        // "About the role", "About us", "Who we are": context, not requirements.
        inAbout = /^(about\b|who we are|overview|our (company|team|mission|story)|company\b|the company)/i.test(cleanLine(raw));
      }
      return;
    }
    if (mode === "ignore" || inAbout) return;
    const isBullet = BULLET.test(raw);
    const line = cleanLine(raw);
    if (line.length > 400) return;
    // Outside any section, only take bullets or lines that name skills or years.
    const skills = withoutAudience(line, skillsIn(line)).filter((s) => !ignoredSet.has(s.toLowerCase()));
    // Short lines are usually noise, but "MBA", "CPA" or "SQL" on their own are asks.
    if (line.length < 8 && !(skills.length || EDU.test(line) || CERT.test(line))) return;
    const years = yearsIn(line);
    if (!isBullet && mode === "mentioned" && !skills.length && !years) return;
    if (!isBullet && !sawSection && !years) return; // title and intro paragraph
    // Long paragraphs are split into sentences so each can be matched.
    const parts = line.length > 220 ? line.split(/(?<=[.;])\s+/).filter((p) => p.length >= 8) : [line];
    for (const part of parts) {
      const partSkills = parts.length > 1 ? withoutAudience(part, skillsIn(part)).filter((s) => !ignoredSet.has(s.toLowerCase())) : skills;
      if (parts.length > 1 && !partSkills.length && !yearsIn(part) && mode === "mentioned") continue;
      if (!tokenSet(part).size) continue;
      const id = `r${hash(part.toLowerCase())}`;
      if (seen.has(id)) continue;
      seen.add(id);
      const kind: RequirementKind = mode === "preferred" ? "preferred" : mode === "responsibility" ? "responsibility" : "required";
      requirements.push({ id, text: part, kind, category: categorize(part, partSkills), skills: partSkills, years: yearsIn(part) });
    }
  });

  // The company's own name is not a skill to match.
  const company = guessCompany(posting).toLowerCase();
  const filteredKeywords = company ? keywords.filter((k) => k.source !== "extracted" || !company.split(/\s+/).includes(k.term.toLowerCase())) : keywords;
  const pick = (k: RequirementKind[]) => [...new Set(requirements.filter((r) => k.includes(r.kind)).flatMap((r) => r.skills))];
  const requiredSkills = pick(["required", "responsibility"]);
  const preferredSkills = pick(["preferred"]).filter((s) => !requiredSkills.includes(s));
  const yearsList = requirements.filter((r) => r.kind === "required" && r.years).map((r) => r.years!);
  return {
    title: guessTitle(posting),
    company: guessCompany(posting),
    requirements,
    keywords: filteredKeywords,
    requiredSkills,
    preferredSkills,
    yearsRequired: yearsList.length ? Math.max(...yearsList) : undefined,
    education: requirements.filter((r) => r.category === "education").map((r) => r.text),
    certifications: requirements.filter((r) => r.category === "certification").map((r) => r.text),
  };
}

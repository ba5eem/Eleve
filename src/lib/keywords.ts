import type { Resume } from "./types.ts";
import { AMBIGUOUS_ALIASES, SKILLS, type SkillDef } from "./skills-dictionary.ts";

export type Importance = "required" | "responsibility" | "preferred" | "mentioned";

export interface Keyword {
  term: string;
  aliases: string[];
  importance: Importance;
  count: number;
  weight: number;
  source: "dictionary" | "extracted";
}

export type Location = "headline" | "summary" | "experience" | "skills" | "other";

export interface KeywordMatch extends Keyword {
  matched: boolean;
  where: Location[];
}

export interface MatchResult {
  keywords: KeywordMatch[];
  matched: KeywordMatch[];
  missing: KeywordMatch[];
  /** 0-100, weighted by importance. */
  score: number;
}

const IMPORTANCE_WEIGHT: Record<Importance, number> = {
  required: 3,
  responsibility: 2,
  mentioned: 1.5,
  preferred: 1,
};
const IMPORTANCE_RANK: Record<Importance, number> = {
  required: 3,
  responsibility: 2,
  mentioned: 1,
  preferred: 0,
};

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");
const regexCache = new Map<string, RegExp>();

/**
 * Word-boundary regex for an alias that also tolerates simple suffixes
 * ("mentor" matches "mentored", "API" matches "APIs"). Symbols such as
 * "." "+" and "#" count as part of a word so "C" never matches "C++".
 */
export function aliasRegex(alias: string): RegExp {
  let re = regexCache.get(alias);
  if (!re) {
    const suffix = /[a-z]$/.test(alias) ? "(?:s|es|ed|ing|ship)?" : "";
    re = new RegExp(`(?<![a-z0-9+#])${escape(alias)}${suffix}(?![a-z0-9+#]|\\.[a-z0-9])`, "gi");
    regexCache.set(alias, re);
  }
  re.lastIndex = 0;
  return re;
}

export function countAlias(textLower: string, alias: string): number {
  return textLower.match(aliasRegex(alias))?.length ?? 0;
}

export function containsAny(textLower: string, aliases: string[]): boolean {
  return aliases.some((a) => aliasRegex(a).test(textLower));
}

// ---------------------------------------------------------------------------
// Posting analysis
// ---------------------------------------------------------------------------

const PREFERRED_HEADING = /(nice[\s-]to[\s-]have|preferred|bonus|good to have|desirable|a plus|extra credit)/i;
const REQUIRED_HEADING = /(requirements|looking for|qualifications|must[\s-]have|what you(?:'ll)? (?:need|bring)|you (?:have|bring)|about you|who you are|required|skills)/i;
const RESPONSIBILITY_HEADING = /(responsibilit|duties|accountabilities|what you(?:'ll)? (?:do|work on|be doing)|the role|day[\s-]to[\s-]day|your impact|in this role)/i;
const OTHER_HEADING = /(benefits|perks|compensation|salary|about us|who we are|our company|equal opportunity|why join|what we offer|we offer|our offer|why you'?ll love|life at|our culture|our values|rewards|the package|diversity|inclusion)/i;

type Mode = Importance | "ignore";

/**
 * A line that states a detail of the job rather than something asked of the
 * candidate: "Salary: $65,000 - $75,000", "Location: Denver", "Job type: Full-time".
 */
const DETAIL_LINE = /^(?:[-*•·●▪◦‣–]\s*)?(?:salary|base salary|pay|pay range|base pay|rate of pay|hourly (?:rate|pay)|wage|compensation|total compensation|benefits|perks|bonus|equity|location|work location|job type|employment type|start date|reports to|department|closing date|deadline)\b[^:]{0,20}:/i;
/** A pay figure: "$65,000 - $75,000 per year", "£18/hour", "$120k–$140k annually". */
const PAY_LINE = /[$€£]\s?\d[\d,.]*\s*k?(?:\s*(?:-|–|to)\s*[$€£]?\s?\d[\d,.]*\s*k?)?\s*(?:\/|per|an?|a)?\s*(?:year|yr|annum|annually|hour|hr|hourly|month)\b/i;

/** True when a posting line is a job detail or a pay figure, never a requirement. */
export function isJobDetailLine(line: string): boolean {
  return DETAIL_LINE.test(line.trim()) || PAY_LINE.test(line);
}

/** Other common section names, so a short line like "Location" inside a section still reads as a heading. */
const GENERIC_HEADING = /^(about\b|overview|summary|description|job description|location|tech(nology)? stack|the stack|our stack|stack|team|the team|compensation|how to apply|to apply|next steps|interview process|our process|company|who we are)/i;
const HEADING_SHAPE = /^[A-Za-z][A-Za-z0-9 &'’/()+,-]{0,58}:?$/;
const YEARS_TEXT = /\d\s*\+?\s*(?:-\s*\d+\s*)?(?:years?|yrs?)\b/i;

/** True when the line is (or starts with) a section name we recognize. */
export function isKnownHeadingName(line: string): boolean {
  const l = line.trim().replace(/:$/, "");
  // The name must lead the line ("Preferred qualifications", "Minimum
  // requirements"), not trail it ("Bachelor's degree required").
  const firstWord = l.search(/\s/) < 0 ? l.length : l.search(/\s/);
  return [PREFERRED_HEADING, REQUIRED_HEADING, RESPONSIBILITY_HEADING, OTHER_HEADING, GENERIC_HEADING].some((re) => {
    const m = l.match(re);
    return m != null && ((m.index ?? 0) <= firstWord + 1 || /^(what|who|why|how|where|here's)\b/i.test(l));
  });
}

/** Does the line name a skill we know? A line that does is content, not a heading. */
function namesSkill(line: string): boolean {
  const lower = line.toLowerCase();
  return SKILLS.some((def) => def.aliases.some((a) => !AMBIGUOUS_ALIASES.has(a) && aliasRegex(a).test(lower)));
}

/**
 * Is this posting line a section heading? Short lines ending in a colon are.
 * Before any section, a short title-shaped line is too. Inside a section,
 * a short line is only a heading when it is a recognized section name and
 * names no skill or duration: "AWS experience required" is a requirement.
 */
export function isPostingHeading(line: string, inSection: boolean): boolean {
  const l = line.trim();
  if (!l || l.length > 70) return false;
  if (/^[-*•·●▪◦‣–]/.test(l) || /^\d+[.)]\s+/.test(l)) return false;
  if (/:$/.test(l)) return l.length < 60;
  if (/[.!?;]$/.test(l) || !HEADING_SHAPE.test(l) || l.split(/\s+/).length > 6) return false;
  if (YEARS_TEXT.test(l) || namesSkill(l)) return false;
  // "BENEFITS" in capitals reads as a heading too; "Experience with Airflow" doesn't.
  return inSection ? isKnownHeadingName(l) || (/[A-Z]{3}/.test(l) && l === l.toUpperCase()) : true;
}

/** Split a posting into lines tagged with how important their content is. */
export function tagPostingLines(posting: string): { text: string; mode: Mode; heading: boolean }[] {
  let mode: Mode = "mentioned";
  let inSection = false;
  return posting.split(/\r?\n/).map((raw) => {
    const text = raw.trim();
    const heading = isPostingHeading(text, inSection);
    if (heading) {
      inSection = true;
      if (PREFERRED_HEADING.test(text)) mode = "preferred";
      else if (RESPONSIBILITY_HEADING.test(text)) mode = "responsibility";
      else if (REQUIRED_HEADING.test(text)) mode = "required";
      else if (OTHER_HEADING.test(text)) mode = "ignore";
    }
    let lineMode = mode;
    if (!heading && isJobDetailLine(text)) return { text, mode: "ignore", heading };
    const outsideParens = text.replace(/\([^)]*\)/g, "");
    if (lineMode !== "ignore" && PREFERRED_HEADING.test(outsideParens) && !heading) lineMode = "preferred";
    else if (lineMode === "mentioned" && /\b(required|must|strong experience|proficien|expert)/i.test(text)) lineMode = "required";
    return { text, mode: lineMode, heading };
  });
}

const STOPWORDS = new Set(
  `a about above after again all also an and any are as at be because been before being below between both but by can could did do does doing down during each few for from further had has have having he her here hers him his how i if in into is it its just me more most my no nor not now of off on once only or other our ours out over own same she should so some such than that the their them then there these they this those through to too under until up very was we were what when where which while who whom why will with would you your yours
  we're you'll you're we'll it's our team join role job position company apply applicants candidate candidates experience years year work working ability strong excellent great good new including etc please must plus preferred required requirements responsibilities qualifications benefits salary equal opportunity employer
  january february march april may june july august september october november december monday tuesday wednesday thursday friday
  senior junior lead staff principal engineer engineers engineering developer developers software full stack full-stack fullstack remote hybrid onsite office us usa europe global worldwide time part contract hiring hire
  what who how why where when looking build building help helping make own owning bring across within based using use like well high-quality quality product products customers customer users platform platforms`
    .split(/\s+/)
    .filter(Boolean),
);

/** Capitalized or acronym tokens that look like tools we don't know about. */
function extractUnknownTerms(posting: string, known: Set<string>): Map<string, number> {
  const counts = new Map<string, number>();
  for (const line of posting.split(/\r?\n/)) {
    // Drop the first word of each sentence/bullet so ordinary capitalized
    // words ("Experience with ...") are not mistaken for proper nouns.
    const sentences = line.split(/(?<=[.!?:;])\s+|^[-*•·●▪◦]\s*/);
    for (const sentence of sentences) {
      const tokens = sentence.match(/[A-Za-z][A-Za-z0-9]*(?:[.+#\-/][A-Za-z0-9+#]+)*\+*/g) ?? [];
      tokens.slice(1).forEach((tok) => {
        const lower = tok.toLowerCase();
        if (tok.length < 2 || STOPWORDS.has(lower) || known.has(lower)) return;
        const looksTechy =
          /^[A-Z]{2,6}\d*$/.test(tok) || // acronym: SOC2, HIPAA
          /[a-z][A-Z]/.test(tok) || // camelCase: PagerDuty
          /[.#+\d]/.test(tok) || // symbols/digits: Vue3, ASP.NET
          /^[A-Z][a-z]+$/.test(tok); // Capitalized mid-sentence: Sentry
        if (looksTechy) counts.set(tok, (counts.get(tok) ?? 0) + 1);
      });
    }
  }
  return counts;
}

/**
 * Pull weighted keywords out of a job posting: known skills (with aliases)
 * plus unknown tool-like proper nouns.
 */
export function extractKeywords(posting: string, ignored: string[] = []): Keyword[] {
  if (!posting.trim()) return [];
  const ignoredSet = new Set(ignored.map((i) => i.toLowerCase()));
  const lines = tagPostingLines(posting);
  const found = new Map<string, Keyword>();

  const credit = (def: SkillDef | null, term: string, aliases: string[], mode: Importance, n: number) => {
    const prev = found.get(term);
    const kindFactor = def && def.kind !== "tech" ? 0.6 : 1;
    if (!prev) {
      found.set(term, {
        term,
        aliases,
        importance: mode,
        count: n,
        weight: IMPORTANCE_WEIGHT[mode] * kindFactor * (def ? 1 : 0.7),
        source: def ? "dictionary" : "extracted",
      });
    } else {
      prev.count += n;
      if (IMPORTANCE_RANK[mode] > IMPORTANCE_RANK[prev.importance]) {
        prev.importance = mode;
        prev.weight = IMPORTANCE_WEIGHT[mode] * kindFactor * (def ? 1 : 0.7);
      }
    }
  };

  // Longest aliases first, masking each match, so "GitHub Actions" is not
  // also counted as "Git" and "React Native" not also as "React".
  const aliasList = SKILLS.flatMap((def) =>
    def.aliases.filter((a) => !AMBIGUOUS_ALIASES.has(a)).map((alias) => ({ def, alias })),
  ).sort((a, b) => b.alias.length - a.alias.length);

  const masked: { text: string; mode: Mode }[] = [];
  for (const { text, mode } of lines) {
    if (mode === "ignore" || !text) continue;
    let lower = text.toLowerCase();
    let original = text;
    const hits = new Map<SkillDef, number>();
    for (const { def, alias } of aliasList) {
      if (ignoredSet.has(def.name.toLowerCase())) continue;
      const re = aliasRegex(alias);
      let m: RegExpExecArray | null;
      while ((m = re.exec(lower))) {
        hits.set(def, (hits.get(def) ?? 0) + 1);
        const blank = " ".repeat(m[0].length);
        lower = lower.slice(0, m.index) + blank + lower.slice(m.index + m[0].length);
        original = original.slice(0, m.index) + blank + original.slice(m.index + m[0].length);
        re.lastIndex = m.index + m[0].length;
      }
    }
    for (const [def, n] of hits) credit(def, def.name, def.aliases, mode, n);
    masked.push({ text: original, mode });
  }

  const known = new Set(SKILLS.flatMap((d) => d.aliases));
  const unknown = extractUnknownTerms(masked.map((l) => l.text).join("\n"), known);
  [...unknown.entries()]
    .filter(([term]) => !ignoredSet.has(term.toLowerCase()))
    .sort((a, b) => b[1] - a[1])
    .slice(0, 12)
    .forEach(([term, n]) => {
      const mode = masked.find((l) => l.text.includes(term))?.mode;
      credit(null, term, [term.toLowerCase()], mode && mode !== "ignore" ? mode : "mentioned", n);
    });

  // Repeated mentions matter a bit more (capped).
  for (const k of found.values()) k.weight += Math.min(k.count - 1, 3) * 0.25;

  return [...found.values()].sort(
    (a, b) => b.weight - a.weight || a.term.localeCompare(b.term),
  );
}

// ---------------------------------------------------------------------------
// Resume matching
// ---------------------------------------------------------------------------

export function resumeSections(r: Resume): Record<Location, string> {
  return {
    headline: r.basics.headline.toLowerCase(),
    summary: r.basics.summary.toLowerCase(),
    experience: r.experience
      .map((e) => [e.role, e.company, ...e.bullets].join("\n"))
      .join("\n")
      .toLowerCase(),
    skills: r.skills.map((g) => [g.name, ...g.items].join("\n")).join("\n").toLowerCase(),
    other: [
      ...r.education.map((e) => `${e.degree} ${e.school}`),
      ...r.sections.map((s) => [s.title, ...s.items].join("\n")),
    ]
      .join("\n")
      .toLowerCase(),
  };
}

export function resumeText(r: Resume): string {
  return Object.values(resumeSections(r)).join("\n");
}

export function matchResume(r: Resume, keywords: Keyword[]): MatchResult {
  const sections = resumeSections(r);
  const results: KeywordMatch[] = keywords.map((k) => {
    const where = (Object.keys(sections) as Location[]).filter((loc) =>
      containsAny(sections[loc], k.aliases),
    );
    return { ...k, matched: where.length > 0, where };
  });
  const total = results.reduce((s, k) => s + k.weight, 0);
  const got = results.filter((k) => k.matched).reduce((s, k) => s + k.weight, 0);
  return {
    keywords: results,
    matched: results.filter((k) => k.matched),
    missing: results.filter((k) => !k.matched),
    score: total ? Math.round((got / total) * 100) : 0,
  };
}

/** How many of the given keywords a piece of text mentions. */
export function keywordHits(text: string, keywords: Keyword[]): number {
  const lower = text.toLowerCase();
  return keywords.reduce((n, k) => n + (containsAny(lower, k.aliases) ? k.weight : 0), 0);
}

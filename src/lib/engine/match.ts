import {
  allAchievements,
  parseYear,
  roleLabel,
  yearsOfExperience,
  type CareerLibrary,
  type Credential,
  type LocatedAchievement,
  type Role,
  type Project,
} from "./career.ts";
import { degreeLevel, KIND_WEIGHT, yearsIn, type JobProfile, type Requirement } from "./job.ts";
import { canonicalSkill, familiesFor, mentions, sharedFamily, skillKind } from "./skills.ts";
import { hasNumber, overlap, sharedTokens, stem, tokenSet, words } from "./text.ts";

/**
 * Evidence-backed matching: connects each job requirement to concrete items
 * in the career library, and says why.
 *
 * Strength levels, from strongest to weakest:
 * - exact:   the item names the skill (through any alias) or the user confirmed it
 * - similar: the item describes the same kind of work (shared meaningful words)
 * - related: the item uses a skill from the same family (Jenkins for GitHub Actions)
 * - listed:  the skill is only in the skills list, with no example behind it
 */

export type Strength = "exact" | "similar" | "related" | "listed";
export type EvidenceKind = "achievement" | "role" | "project" | "skill" | "credential" | "years";
export type Coverage = "strong" | "partial" | "gap";

export interface Evidence {
  /** Library id of the item (achievement, role, project or credential id; "skill:<name>"; "years"). */
  id: string;
  kind: EvidenceKind;
  text: string;
  /** Where it lives, e.g. "Senior Engineer, Northwind". */
  where: string;
  strength: Strength;
  /** Plain-language explanation shown to the user. */
  reason: string;
  score: number;
  /** The requirement skill this evidence supports, if any. */
  skill?: string;
}

export interface RequirementMatch {
  requirement: Requirement;
  coverage: Coverage;
  evidence: Evidence[];
  /** Requirement skills with exact evidence. */
  coveredSkills: string[];
  /** Requirement skills with no exact evidence. */
  missingSkills: string[];
  /** Short explanation of the coverage level. */
  summary: string;
  /** True when the user confirmed evidence for this requirement. */
  confirmed: boolean;
}

export interface RankedAchievement {
  located: LocatedAchievement;
  score: number;
  requirementIds: string[];
  reasons: string[];
}

export interface MatchReport {
  requirements: RequirementMatch[];
  /** Job skills the library demonstrates or lists. */
  matchingSkills: string[];
  /** Job skills only supported by related skills, with the bridge. */
  relatedSkills: { skill: string; via: string; family: string }[];
  /** Job skills with no support at all. */
  missingSkills: string[];
  experiences: { role: Role; requirementIds: string[]; score: number }[];
  projects: { project: Project; requirementIds: string[]; score: number }[];
  achievements: RankedAchievement[];
  transferable: string[];
  gaps: RequirementMatch[];
  /** Requirements where the user could add an example. */
  clarify: RequirementMatch[];
  years: number;
}

export interface MatchOptions {
  /** Evidence ids the user said do not apply. */
  rejected?: string[];
  /** Requirement id → evidence ids the user confirmed or added. */
  confirmed?: Record<string, string[]>;
  now?: Date;
}

const STRENGTH_SCORE: Record<Strength, number> = { exact: 1, similar: 0.6, related: 0.45, listed: 0.3 };

function recency(role: Role | undefined, now: Date): number {
  if (!role) return 0.9;
  const end = parseYear(role.end || "present", now);
  if (end == null) return 0.85;
  const ago = Math.max(0, now.getFullYear() + now.getMonth() / 12 - end);
  return Math.max(0.6, 1 - ago * 0.06);
}

/** Original words in `text` whose stems are in `stems`, for readable reasons. */
function originalWords(text: string, stems: string[]): string[] {
  const out: string[] = [];
  for (const w of words(text)) {
    const s = stem(w);
    if (stems.includes(s) && !out.some((o) => stem(o) === s)) out.push(w);
  }
  return out;
}

const quote = (ws: string[]) => ws.slice(0, 3).map((w) => `“${w}”`).join(", ");

const DEGREE_WORDS = new Set(
  ["bachelor", "master", "degree", "scienc", "science", "art", "arts", "b.s", "bs", "ba", "b.a", "ms", "m.s", "ma", "mba", "phd", "ph.d", "bsc", "msc", "equival", "equivalent", "field", "relat", "related", "prefer", "preferred", "requir", "or", "in", "of", "similar", "technical", "any", "higher", "minimum", "plu"].map((w) => w),
);

function evidenceForSkill(skill: string, items: LocatedAchievement[], lib: CareerLibrary, now: Date): Evidence[] {
  const out: Evidence[] = [];
  for (const { achievement: a, owner, where } of items) {
    const role = owner.kind === "role" ? owner.role : undefined;
    const base = recency(role, now) * (hasNumber(a.text) ? 1.1 : 1);
    if (a.skills.includes(skill) || mentions(a.text, skill)) {
      out.push({ id: a.id, kind: "achievement", text: a.text, where, strength: "exact", reason: `Mentions ${skill}`, score: STRENGTH_SCORE.exact * base, skill });
      continue;
    }
    const bridge = [...new Set([...a.skills])].map((s) => ({ s, f: sharedFamily(s, skill) })).find((x) => x.f && x.s !== skill);
    if (bridge?.f) {
      out.push({
        id: a.id,
        kind: "achievement",
        text: a.text,
        where,
        strength: "related",
        reason: `Uses ${bridge.s}, which is related (${bridge.f})`,
        score: STRENGTH_SCORE.related * base,
        skill,
      });
    }
  }
  for (const role of lib.roles) {
    if (mentions(role.title, skill)) {
      out.push({ id: role.id, kind: "role", text: roleLabel(role), where: [role.start, role.end].filter(Boolean).join(" – "), strength: "exact", reason: `Your job title mentions ${skill}`, score: STRENGTH_SCORE.exact * recency(role, now), skill });
    }
  }
  for (const p of lib.projects) {
    if (mentions(`${p.name} ${p.description}`, skill)) {
      out.push({ id: p.id, kind: "project", text: p.name, where: "Project", strength: "exact", reason: `Project uses ${skill}`, score: STRENGTH_SCORE.exact * 0.9, skill });
    }
  }
  for (const c of lib.credentials) {
    if (mentions(`${c.title} ${c.org}`, skill)) {
      out.push({ id: c.id, kind: "credential", text: [c.title, c.org, c.year].filter(Boolean).join(", "), where: c.kind === "education" ? "Education" : "Certification", strength: "exact", reason: `Your ${c.kind} mentions ${skill}`, score: STRENGTH_SCORE.exact * 0.9, skill });
    }
  }
  if (!out.some((e) => e.strength === "exact")) {
    const listed = lib.skills.find((s) => canonicalSkill(s) === skill || mentions(s, skill));
    if (listed) out.push({ id: `skill:${skill}`, kind: "skill", text: listed, where: "Skills list", strength: "listed", reason: "In your skills list, but no example yet", score: STRENGTH_SCORE.listed, skill });
    else {
      const rel = lib.skills.map((s) => ({ s: canonicalSkill(s), f: sharedFamily(s, skill) })).find((x) => x.f);
      if (rel?.f && !out.length) {
        out.push({ id: `skill:${rel.s}`, kind: "skill", text: rel.s, where: "Skills list", strength: "related", reason: `You list ${rel.s}, which is related (${rel.f})`, score: STRENGTH_SCORE.related * 0.6, skill });
      }
    }
  }
  return out;
}

function evidenceByWording(req: Requirement, items: LocatedAchievement[], now: Date): Evidence[] {
  const reqTokens = tokenSet(req.text);
  if (reqTokens.size < 2) return [];
  const out: Evidence[] = [];
  for (const { achievement: a, owner, where } of items) {
    const at = tokenSet(a.text);
    const shared = sharedTokens(reqTokens, at);
    if (shared.length < 2) continue;
    const ov = overlap(reqTokens, at);
    if (ov < 0.3) continue;
    const role = owner.kind === "role" ? owner.role : undefined;
    out.push({
      id: a.id,
      kind: "achievement",
      text: a.text,
      where,
      strength: "similar",
      reason: `Describes similar work: ${quote(originalWords(a.text, shared))}`,
      score: (STRENGTH_SCORE.similar + ov * 0.3) * recency(role, now),
    });
  }
  return out;
}

const LEVEL_NAME: Record<number, string> = { 4: "a doctorate", 3: "a master's degree", 2: "a bachelor's degree", 1: "an associate degree or diploma", 0: "no degree level" };
const QUANT_SUBJECTS = /econom|math|statistic|computer|physics|engineer|financ|data|accounting|actuar|operations research|chemistr|science/i;
const TITLE_NOISE = new Set(["senior", "junior", "lead", "principal", "staff", "head", "role", "experience", "year", "years", "level", "associate", "assistant"]);

/** Roles whose job title matches what the line asks for ("3+ years in a data or analytics role" ↔ "Operations Analyst"). */
function rolesByTitle(req: Requirement, lib: CareerLibrary): Role[] {
  if (req.years == null && !/\b(role|position|background|experience as|worked as)\b/i.test(req.text)) return [];
  const want = new Set([...tokenSet(req.text)].filter((t) => !TITLE_NOISE.has(t)));
  return lib.roles.filter((r) => [...tokenSet(r.title)].some((t) => !TITLE_NOISE.has(t) && want.has(t)));
}

export function credentialEvidence(req: Requirement, credentials: Credential[], years: number): Evidence[] {
  const out: Evidence[] = [];
  if (req.category === "education") {
    const want = degreeLevel(req.text, "lowest");
    for (const c of credentials.filter((c) => c.kind === "education")) {
      const have = degreeLevel(c.title);
      const subjectWords = [...tokenSet(req.text)].filter((t) => !DEGREE_WORDS.has(t));
      const credTokens = tokenSet(c.title);
      // "A quantitative field" is satisfied by any quantitative subject.
      const quant = /quantitative|\bstem\b|analytical field|numerate/i.test(req.text) && QUANT_SUBJECTS.test(`${c.title}`);
      const subject = quant || subjectWords.some((t) => credTokens.has(t));
      const flexible = /equivalent|related field|or similar|technical field|any field/i.test(req.text);
      const levelOk = want === 0 || have >= want;
      // A named subject that doesn't match (e.g. Nursing vs Computer Science)
      // is only related, and so is the right subject at a lower level
      // (Bachelor of Economics for "PhD in Economics").
      const ok = levelOk && (want > 0 || subject) && (subject || flexible || subjectWords.length === 0);
      const reason = ok
        ? "Your degree meets the stated level"
        : subject && !levelOk
          ? `Same subject, but the posting asks for ${LEVEL_NAME[want]}; yours is ${LEVEL_NAME[have] ?? "a different level"}`
          : subject
            ? "Your education is in a related subject"
            : !levelOk
              ? `The posting asks for ${LEVEL_NAME[want]}, in a subject that may differ from yours`
              : "Education on file, but the subject may differ";
      out.push({
        id: c.id,
        kind: "credential",
        text: [c.title, c.org, c.year].filter(Boolean).join(", "),
        where: "Education",
        strength: ok ? "exact" : "related",
        reason,
        score: ok ? 1 : 0.5,
      });
    }
    if (!out.some((e) => e.strength === "exact") && /equivalent|or similar|or related experience/i.test(req.text) && years >= 4) {
      out.push({ id: "years", kind: "years", text: `${years} years of experience`, where: "Your roles", strength: "related", reason: "The posting accepts equivalent experience", score: 0.5 });
    }
  }
  if (req.category === "certification") {
    for (const c of credentials.filter((c) => c.kind === "certification")) {
      const ov = overlap(tokenSet(req.text), tokenSet(c.title));
      const sameSkill = req.skills.some((s) => mentions(c.title, s));
      if (ov >= 0.6) out.push({ id: c.id, kind: "credential", text: c.title, where: "Certification", strength: "exact", reason: "Matching certification", score: 1 });
      else if (sameSkill) out.push({ id: c.id, kind: "credential", text: c.title, where: "Certification", strength: "related", reason: "A certification in the same area, not the one named", score: 0.5 });
    }
  }
  return out;
}

function bestPerItem(list: Evidence[]): Evidence[] {
  const best = new Map<string, Evidence>();
  for (const e of list) {
    const k = `${e.id}|${e.skill ?? ""}`;
    const prev = best.get(k);
    if (!prev || e.score > prev.score) best.set(k, e);
  }
  // One entry per item, keeping its strongest reason.
  const byItem = new Map<string, Evidence>();
  for (const e of [...best.values()].sort((a, b) => b.score - a.score)) {
    const prev = byItem.get(e.id);
    if (!prev) byItem.set(e.id, e);
    else if (e.skill && prev.skill && e.skill !== prev.skill && e.strength === "exact" && prev.strength === "exact" && !prev.reason.includes(e.skill)) {
      byItem.set(e.id, { ...prev, reason: `${prev.reason}, ${e.skill}`, score: prev.score + 0.1 });
    }
  }
  return [...byItem.values()].sort((a, b) => b.score - a.score);
}

/** Explicit tenure is stronger evidence than the span of a role naming a skill. */
export function skillTenure(
  req: Requirement,
  roles: { start: string; end: string; title: string; examples: { text: string; skills?: string[] }[] }[],
  otherExamples: { text: string; skills?: string[] }[],
  now?: Date,
): number {
  const totals = req.skills.map((skill) => {
    const shows = ({ text, skills }: { text: string; skills?: string[] }) => skills?.includes(skill) || mentions(text, skill);
    const examples = [...roles.flatMap((role) => role.examples), ...otherExamples];
    const durations = examples.filter(shows).map(({ text }) => yearsIn(text)).filter((years) => years !== undefined);
    if (durations.length) return Math.max(...durations);
    return yearsOfExperience(roles.filter((r) => shows({ text: r.title }) || r.examples.some(shows)), now);
  });
  if (!totals.length) return 0;
  return /\bor\b|\beither\b|\//i.test(req.text) ? Math.max(...totals) : Math.min(...totals);
}

function relevantYears(req: Requirement, lib: CareerLibrary, rejected: Set<string>, now: Date): number {
  const roles = lib.roles.filter((r) => !rejected.has(r.id)).map((r) => ({
    ...r, examples: r.achievements.filter((a) => !rejected.has(a.id)),
  }));
  const otherExamples = allAchievements(lib)
    .filter((x) => x.owner.kind !== "role" && !rejected.has(x.achievement.id))
    .map((x) => x.achievement);
  return skillTenure(req, roles, otherExamples, now);
}

export function matchRequirement(req: Requirement, lib: CareerLibrary, opts: MatchOptions = {}): RequirementMatch {
  const now = opts.now ?? new Date();
  const rejected = new Set(opts.rejected ?? []);
  const items = allAchievements(lib).filter((x) => !rejected.has(x.achievement.id));
  const years = yearsOfExperience(lib.roles, now);
  const confirmedIds = opts.confirmed?.[req.id] ?? [];
  let evidence: Evidence[] = [];

  for (const skill of req.skills) evidence.push(...evidenceForSkill(skill, items, lib, now));
  evidence.push(...evidenceByWording(req, items, now));
  evidence.push(...credentialEvidence(req, lib.credentials, years));
  const titled = rolesByTitle(req, lib);
  for (const r of titled) {
    evidence.push({ id: r.id, kind: "role", text: roleLabel(r), where: [r.start, r.end].filter(Boolean).join(" – "), strength: "similar", reason: `Your role as ${r.title}`, score: STRENGTH_SCORE.similar * recency(r, now) });
  }
  const titledYears = titled.length ? yearsOfExperience(titled, now) : 0;
  evidence = evidence.filter((e) => !rejected.has(e.id));

  // User-confirmed evidence counts as exact: they told us it supports this.
  for (const id of confirmedIds) {
    const hit = items.find((x) => x.achievement.id === id);
    if (!hit) continue;
    evidence = evidence.filter((e) => e.id !== id);
    evidence.push({ id, kind: "achievement", text: hit.achievement.text, where: hit.where, strength: "exact", reason: "You confirmed this example", score: 1.5 });
  }
  evidence = bestPerItem(evidence);

  const exactSkills = new Set(evidence.filter((e) => e.strength === "exact" && e.skill).map((e) => e.skill!));
  const confirmed = evidence.some((e) => e.reason === "You confirmed this example");
  const coveredSkills = req.skills.filter((s) => exactSkills.has(s) || confirmed);
  const missingSkills = req.skills.filter((s) => !coveredSkills.includes(s));
  const hasExact = evidence.some((e) => e.strength === "exact");
  const hasSimilar = evidence.some((e) => e.strength === "similar");
  const hasWeak = evidence.length > 0;

  let coverage: Coverage;
  let summary: string;
  // Years count only where they're relevant: "5 years of Kubernetes" is met
  // by the roles that show Kubernetes (or a stated "N years of Kubernetes"),
  // not by unrelated employment.
  const skillYears = req.years != null && req.skills.length ? relevantYears(req, lib, rejected, now) : null;
  const haveYears = skillYears ?? years;
  const yearsShort = req.years != null && haveYears < req.years;
  if (req.skills.length) {
    const frac = coveredSkills.length / req.skills.length;
    if (confirmed || frac >= 0.5) {
      coverage = "strong";
      summary = missingSkills.length ? `Backed by examples for ${coveredSkills.join(", ")}. Not shown yet: ${missingSkills.join(", ")}.` : "Backed by examples from your experience.";
    } else if (hasExact || hasWeak) {
      coverage = "partial";
      summary = evidence.some((e) => e.strength === "listed")
        ? "You list this skill, but there's no example of how you used it yet."
        : coveredSkills.length
          ? `Shown for ${coveredSkills.join(", ")}. Not shown yet: ${missingSkills.join(", ")}.`
          : "Related experience found, but not an exact match.";
    } else {
      coverage = "gap";
      summary = "Nothing in your career library covers this yet.";
    }
  } else if (req.category === "education" || req.category === "certification") {
    coverage = confirmed || hasExact ? "strong" : hasWeak ? "partial" : "gap";
    summary = coverage === "strong" ? "Covered by your education and certifications." : coverage === "partial" ? "Something close is on file. Check that it fits." : "Not in your library yet.";
  } else {
    coverage = confirmed || hasExact || evidence.some((e) => e.strength === "similar" && e.score >= 0.75) ? "strong" : hasSimilar || hasWeak ? "partial" : "gap";
    summary = coverage === "strong" ? "You have examples of similar work." : coverage === "partial" ? "Possibly related experience. Worth confirming." : "No similar example yet.";
  }
  // Years spent in roles with a matching title answer "N+ years in a … role" directly.
  if (req.years != null && titled.length && titledYears >= req.years && coverage !== "strong") {
    coverage = "strong";
    summary = `Your roles as ${titled.map((r) => r.title).slice(0, 2).join(" and ")} add up to about ${Math.round(titledYears)} years.`;
  }
  if (req.years != null && coverage !== "gap") {
    const what = skillYears != null ? `with ${req.skills.join(" or ")}` : "of experience";
    evidence.push({ id: "years", kind: "years", text: `About ${haveYears} years ${what}`, where: "Your roles", strength: yearsShort ? "related" : "exact", reason: yearsShort ? `The posting asks for ${req.years}+ years` : `Meets the ${req.years}+ years asked for`, score: yearsShort ? 0.3 : 0.8 });
    if (yearsShort && coverage === "strong") {
      coverage = "partial";
      summary =
        skillYears != null
          ? haveYears > 0
            ? `Your roles that show ${req.skills.join(" or ")} add up to about ${haveYears} years; the posting asks for ${req.years}+.`
            : `The posting asks for ${req.years}+ years ${what}; your library doesn't show how long you've used it.`
          : `Your roles add up to about ${years} years; the posting asks for ${req.years}+.`;
    }
  }
  if (req.category === "education" && coverage === "strong" && !confirmed &&
      !evidence.some((e) => e.kind === "credential" && e.strength === "exact")) {
    coverage = "partial";
    summary = "Education is on file, but it doesn't show the required subject and level together.";
  }
  return { requirement: req, coverage, evidence, coveredSkills, missingSkills, summary, confirmed };
}

/** Match a job against the whole career library. */
export function matchCareer(job: JobProfile, lib: CareerLibrary, opts: MatchOptions = {}): MatchReport {
  const now = opts.now ?? new Date();
  const requirements = job.requirements.map((r) => matchRequirement(r, lib, { ...opts, now }));
  const jobSkills = [...job.requiredSkills, ...job.preferredSkills];

  const matchingSkills = jobSkills.filter((s) => requirements.some((m) => m.evidence.some((e) => e.skill === s && (e.strength === "exact" || e.strength === "listed"))));
  const relatedSkills: MatchReport["relatedSkills"] = [];
  for (const s of jobSkills.filter((x) => !matchingSkills.includes(x))) {
    const ev = requirements.flatMap((m) => m.evidence).find((e) => e.skill === s && e.strength === "related");
    const via = ev?.reason.match(/(?:Uses|You list) (.+?), which/)?.[1];
    if (ev && via) relatedSkills.push({ skill: s, via, family: sharedFamily(via, s) ?? familiesFor(s)[0] ?? "" });
  }
  const missingSkills = jobSkills.filter((s) => !matchingSkills.includes(s) && !relatedSkills.some((r) => r.skill === s));

  const achScores = new Map<string, RankedAchievement>();
  const located = new Map(allAchievements(lib).map((l) => [l.achievement.id, l]));
  for (const m of requirements) {
    for (const e of m.evidence) {
      if (e.kind !== "achievement") continue;
      const l = located.get(e.id);
      if (!l) continue;
      const cur = achScores.get(e.id) ?? { located: l, score: 0, requirementIds: [], reasons: [] };
      cur.score += e.score * KIND_WEIGHT[m.requirement.kind];
      if (!cur.requirementIds.includes(m.requirement.id)) cur.requirementIds.push(m.requirement.id);
      if (!cur.reasons.includes(e.reason)) cur.reasons.push(e.reason);
      achScores.set(e.id, cur);
    }
  }
  const achievements = [...achScores.values()].sort((a, b) => b.score - a.score);

  const experiences = lib.roles
    .map((role) => {
      const ids = new Set(role.achievements.map((a) => a.id));
      const hits = achievements.filter((a) => ids.has(a.located.achievement.id));
      const titleHits = requirements.filter((m) => m.evidence.some((e) => e.id === role.id)).map((m) => m.requirement.id);
      return { role, requirementIds: [...new Set([...hits.flatMap((h) => h.requirementIds), ...titleHits])], score: hits.reduce((s, h) => s + h.score, 0) + titleHits.length };
    })
    .filter((x) => x.requirementIds.length);
  const projects = lib.projects
    .map((project) => {
      const ids = new Set(project.achievements.map((a) => a.id));
      const hits = achievements.filter((a) => ids.has(a.located.achievement.id));
      const direct = requirements.filter((m) => m.evidence.some((e) => e.id === project.id)).map((m) => m.requirement.id);
      return { project, requirementIds: [...new Set([...hits.flatMap((h) => h.requirementIds), ...direct])], score: hits.reduce((s, h) => s + h.score, 0) + direct.length };
    })
    .filter((x) => x.requirementIds.length);

  const transferable = [
    ...relatedSkills.map((r) => `${r.via} (related to ${r.skill})`),
    ...matchingSkills.filter((s) => skillKind(s) === "soft"),
  ];

  return {
    requirements,
    matchingSkills,
    relatedSkills,
    missingSkills,
    experiences: experiences.sort((a, b) => b.score - a.score),
    projects: projects.sort((a, b) => b.score - a.score),
    achievements,
    transferable: [...new Set(transferable)],
    gaps: requirements.filter((m) => m.coverage === "gap"),
    clarify: requirements.filter((m) => m.coverage === "partial"),
    years: yearsOfExperience(lib.roles, now),
  };
}

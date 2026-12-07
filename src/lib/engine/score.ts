import type { Resume } from "../types.ts";
import { analyzeResume, type AtsCheck } from "../ats.ts";
import { aliasRegex, extractKeywords } from "../keywords.ts";
import { degreeLevel, KIND_WEIGHT, yearsIn, type JobProfile, type RequirementKind } from "./job.ts";
import { yearsOfExperience } from "./career.ts";
import { mentions, sharedFamily, skillsIn } from "./skills.ts";
import { overlap, sharedTokens, tokenSet } from "./text.ts";

/**
 * Transparent scoring. Four separate measures, each 0-100:
 *
 * - coverage:  how many job requirements the resume backs with content
 * - keywords:  how many posting keywords appear, counting a keyword fully
 *              only when it appears in real content (not just the skills list)
 * - format:    contact details, standard sections, dates, plain characters
 * - quality:   summary length, measurable results, action verbs, no filler
 *
 * Two headline numbers are derived from them:
 *   alignment = 65% coverage + 35% keywords   ("how well does this fit the job?")
 *   readiness = 50% format + 50% quality      ("is the resume itself in good shape?")
 *
 * These are estimates of fit and polish computed by fixed rules. They are not
 * a prediction of how any employer or applicant tracking system will rank a
 * resume.
 */

export type RequirementStatus = "shown" | "listed" | "related" | "missing";

export interface RequirementScore {
  id: string;
  text: string;
  kind: RequirementKind;
  credit: number;
  status: RequirementStatus;
  /** Why this credit, in plain language. */
  why: string;
}

export interface KeywordScore {
  term: string;
  weight: number;
  where: "content" | "skills" | "none";
  count: number;
}

export interface ScoreBreakdown {
  alignment: number;
  readiness: number;
  coverage: number;
  keywords: number;
  format: number;
  quality: number;
  requirements: RequirementScore[];
  keywordHits: KeywordScore[];
  checks: AtsCheck[];
  warnings: string[];
}

/** More mentions than this in one resume reads as keyword stuffing. */
export const STUFFING_THRESHOLD = 8;

export const WEIGHTS = { coverage: 0.65, keywords: 0.35, format: 0.5, quality: 0.5 } as const;

function contentText(r: Resume): string {
  return [
    r.basics.headline,
    r.basics.summary,
    ...r.experience.flatMap((e) => [e.role, ...e.bullets]),
    ...r.education.map((e) => `${e.degree} ${e.school}`),
    ...r.sections.flatMap((s) => [s.title, ...s.items]),
  ]
    .join("\n")
    .toLowerCase();
}

function skillsText(r: Resume): string {
  return r.skills.flatMap((g) => g.items).join("\n").toLowerCase();
}

function contentLines(r: Resume): string[] {
  return [r.basics.summary, ...r.experience.flatMap((e) => e.bullets), ...r.sections.flatMap((s) => s.items), ...r.education.map((e) => `${e.degree} ${e.school}`)].filter((x) => x.trim());
}

/**
 * Years the resume shows for some skills: the span of jobs whose title or
 * bullets name one, or the longest duration a bullet states for it. With no
 * skills, total experience.
 */
function resumeYears(r: Resume, skills: string[]): number {
  if (!skills.length) return yearsOfExperience(r.experience);
  const shows = (t: string) => skills.some((s) => mentions(t.toLowerCase(), s));
  const jobs = r.experience.filter((e) => shows(e.role) || e.bullets.some(shows));
  const stated = contentLines(r).filter(shows).map((l) => yearsIn(l) ?? 0);
  return Math.max(yearsOfExperience(jobs), ...stated, 0);
}

const pct = (got: number, max: number) => (max ? Math.round((got / max) * 100) : 0);

export function scoreResume(r: Resume, job: JobProfile): ScoreBreakdown {
  const content = contentText(r);
  const skills = skillsText(r);
  const lines = contentLines(r);
  const contentSkills = skillsIn(content);
  const warnings: string[] = [];

  // --- Requirement coverage -------------------------------------------
  const requirements: RequirementScore[] = job.requirements.map((req) => {
    if (req.skills.length) {
      const per = req.skills.map((s) => {
        if (mentions(content, s)) return { s, c: 1, st: "shown" as const };
        if (mentions(skills, s)) return { s, c: 0.6, st: "listed" as const };
        const rel = contentSkills.find((cs) => sharedFamily(cs, s));
        if (rel) return { s, c: 0.4, st: "related" as const, via: rel };
        return { s, c: 0, st: "missing" as const };
      });
      // "AWS or Azure": any one is enough. Otherwise, average across skills.
      const anyOf = /\bor\b|\/|either/i.test(req.text) && req.skills.length > 1;
      const credit = anyOf ? Math.max(...per.map((p) => p.c)) : per.reduce((s, p) => s + p.c, 0) / per.length;
      const best = per.reduce((a, b) => (b.c > a.c ? b : a));
      const status: RequirementStatus = credit >= 0.8 ? "shown" : best.st === "listed" ? "listed" : credit > 0 ? "related" : "missing";
      const shown = per.filter((p) => p.st === "shown").map((p) => p.s);
      const notShown = per.filter((p) => p.st !== "shown").map((p) => p.s);
      const why =
        status === "shown"
          ? `${shown.join(", ")} appear${shown.length === 1 ? "s" : ""} in your experience or summary`
          : shown.length
            ? `Shows ${shown.join(", ")}; not yet ${notShown.join(", ")}`
            : status === "listed"
            ? `${per.filter((p) => p.st === "listed").map((p) => p.s).join(", ")} only in your skills list`
            : status === "related"
              ? `Related experience only${"via" in best && best.via ? ` (${best.via})` : ""}`
              : "Not mentioned";
      return { id: req.id, text: req.text, kind: req.kind, credit, status, why };
    }
    const rt = tokenSet(req.text);
    let bestOv = 0;
    let bestShared: string[] = [];
    for (const l of lines) {
      const lt = tokenSet(l);
      const sh = sharedTokens(rt, lt);
      if (sh.length < 2) continue;
      const ov = overlap(rt, lt);
      if (ov > bestOv) {
        bestOv = ov;
        bestShared = sh;
      }
    }
    const credit = bestOv >= 0.5 ? 1 : bestOv >= 0.3 ? 0.5 : 0;
    return {
      id: req.id,
      text: req.text,
      kind: req.kind,
      credit,
      status: credit >= 0.8 ? "shown" : credit > 0 ? "related" : "missing",
      why: credit ? `Similar wording in your resume (${bestShared.slice(0, 3).join(", ")})` : "No similar wording",
    };
  });
  // Naming a skill isn't meeting "5+ years of it", and the right subject at a
  // lower level isn't the degree asked for: cap those at partial credit.
  const topDegree = Math.max(0, ...r.education.map((e) => degreeLevel(e.degree)));
  job.requirements.forEach((req, i) => {
    const got = requirements[i];
    if (got.credit === 0) return;
    if (req.years != null) {
      const have = resumeYears(r, req.skills);
      if (have < req.years) {
        const what = req.skills.length ? ` with ${req.skills.join(" or ")}` : "";
        requirements[i] = {
          ...got,
          credit: Math.min(got.credit, 0.5),
          status: "related",
          why: have > 0 ? `About ${have} years${what} shown; the posting asks for ${req.years}+` : `Asks for ${req.years}+ years${what}; your resume doesn't show how long`,
        };
        return;
      }
    }
    if (req.category === "education") {
      const want = degreeLevel(req.text, "lowest");
      if (want > 0 && topDegree < want) requirements[i] = { ...got, credit: Math.min(got.credit, 0.5), status: "related", why: "Your degree is below the level the posting asks for" };
    }
  });
  const reqMax = requirements.reduce((s, r) => s + KIND_WEIGHT[r.kind], 0);
  const reqGot = requirements.reduce((s, r) => s + KIND_WEIGHT[r.kind] * r.credit, 0);
  const coverage = pct(reqGot, reqMax);

  // --- Evidence-backed keywords ----------------------------------------
  const keywords = job.keywords.length ? job.keywords : extractKeywords("");
  const all = `${content}\n${skills}`;
  const keywordHits: KeywordScore[] = keywords.map((k) => {
    const inContent = k.aliases.some((a) => aliasRegex(a).test(content));
    const inSkills = !inContent && k.aliases.some((a) => aliasRegex(a).test(skills));
    const count = k.aliases.reduce((n, a) => n + (all.match(aliasRegex(a))?.length ?? 0), 0);
    return { term: k.term, weight: k.weight, where: inContent ? "content" : inSkills ? "skills" : "none", count };
  });
  const kwMax = keywordHits.reduce((s, k) => s + k.weight, 0);
  const kwGot = keywordHits.reduce((s, k) => s + (k.where === "content" ? k.weight : k.where === "skills" ? k.weight * 0.5 : 0), 0);
  const keywordScore = pct(kwGot, kwMax);
  const stuffed = keywordHits.filter((k) => k.count > STUFFING_THRESHOLD);
  if (stuffed.length) warnings.push(`${stuffed.map((k) => `${k.term} (${k.count}×)`).join(", ")} ${stuffed.length === 1 ? "appears" : "appear"} many times. Repeating a keyword doesn't raise this score and can read as stuffing.`);
  const skillCount = r.skills.reduce((n, g) => n + g.items.length, 0);
  if (skillCount > 30) warnings.push(`Your skills list has ${skillCount} items. A focused list of 10–20 is easier to read.`);

  // --- Format and quality (reusing the ATS-style checks) ----------------
  const ats = analyzeResume({ ...r, job: { ...r.job, posting: "" } });
  const formatChecks = ats.checks.filter((c) => c.category === "Contact" || c.category === "Structure" || c.category === "Formatting");
  const qualityChecks = ats.checks.filter((c) => c.category === "Content");
  const sum = (cs: AtsCheck[], k: "points" | "max") => cs.reduce((s, c) => s + c[k], 0);
  const format = pct(sum(formatChecks, "points"), sum(formatChecks, "max"));
  const quality = pct(sum(qualityChecks, "points"), sum(qualityChecks, "max"));

  return {
    alignment: job.requirements.length || keywords.length ? Math.round(WEIGHTS.coverage * coverage + WEIGHTS.keywords * keywordScore) : 0,
    readiness: Math.round(WEIGHTS.format * format + WEIGHTS.quality * quality),
    coverage,
    keywords: keywordScore,
    format,
    quality,
    requirements,
    keywordHits,
    checks: [...formatChecks, ...qualityChecks],
    warnings,
  };
}

export interface ScoreChange {
  alignment: number;
  readiness: number;
  reasons: { text: string; direction: "up" | "down" }[];
}

const short = (t: string) => (t.length > 60 ? `${t.slice(0, 57).trimEnd()}…` : t);

/** Explain, in plain language, why the score moved between two breakdowns. */
export function explainChange(prev: ScoreBreakdown, next: ScoreBreakdown): ScoreChange {
  const reasons: ScoreChange["reasons"] = [];
  const prevReq = new Map(prev.requirements.map((r) => [r.id, r]));
  for (const r of next.requirements) {
    const p = prevReq.get(r.id);
    if (!p || Math.abs(p.credit - r.credit) < 0.05) continue;
    reasons.push(r.credit > p.credit ? { text: `Now supports “${short(r.text)}”`, direction: "up" } : { text: `Less support for “${short(r.text)}”`, direction: "down" });
  }
  const prevKw = new Map(prev.keywordHits.map((k) => [k.term, k]));
  for (const k of next.keywordHits) {
    const p = prevKw.get(k.term);
    if (!p || p.where === k.where) continue;
    const rank = { none: 0, skills: 1, content: 2 } as const;
    if (rank[k.where] > rank[p.where]) reasons.push({ text: k.where === "content" ? `${k.term} now appears in your experience or summary` : `${k.term} added to your skills`, direction: "up" });
    else reasons.push({ text: k.where === "none" ? `${k.term} no longer appears` : `${k.term} now only in your skills list`, direction: "down" });
  }
  const prevChecks = new Map(prev.checks.map((c) => [c.id, c]));
  for (const c of next.checks) {
    const p = prevChecks.get(c.id);
    if (!p || Math.abs(p.points - c.points) < 0.5) continue;
    reasons.push({ text: `${c.label}: ${c.points > p.points ? "improved" : "got worse"}`, direction: c.points > p.points ? "up" : "down" });
  }
  return { alignment: next.alignment - prev.alignment, readiness: next.readiness - prev.readiness, reasons: reasons.slice(0, 8) };
}

// ---------------------------------------------------------------------------
// Where the biggest remaining gains are
// ---------------------------------------------------------------------------

export type GainAction = "add-example" | "show-in-experience" | "name-it";

export interface Gain {
  requirementId: string;
  text: string;
  kind: RequirementKind;
  status: RequirementStatus;
  /** Alignment points this requirement could add if fully shown (coverage part only, so a floor). */
  points: number;
  action: GainAction;
  advice: string;
}

/**
 * The requirements whose full support would raise alignment the most, with
 * what to do about each. Points are computed from the same weights as the
 * score, counting only requirement coverage, so they never overstate the gain.
 * The advice always assumes the person really has the experience.
 */
export function biggestGains(score: ScoreBreakdown, limit = 3): Gain[] {
  const max = score.requirements.reduce((s, r) => s + KIND_WEIGHT[r.kind], 0);
  if (!max) return [];
  return score.requirements
    .filter((r) => r.credit < 0.8)
    .map((r): Gain => {
      const points = Math.round(((WEIGHTS.coverage * KIND_WEIGHT[r.kind] * (1 - r.credit)) / max) * 100);
      const action: GainAction = r.status === "missing" ? "add-example" : r.status === "listed" ? "show-in-experience" : "name-it";
      const advice =
        action === "add-example"
          ? "If you've done this, add a real example."
          : action === "show-in-experience"
            ? "It's in your skills list. Show where you used it in an experience bullet."
            : "You have related experience. If you've used this directly, name it in a bullet.";
      return { requirementId: r.id, text: r.text, kind: r.kind, status: r.status, points, action, advice };
    })
    .filter((g) => g.points >= 1)
    .sort((a, b) => b.points - a.points || KIND_WEIGHT[b.kind] - KIND_WEIGHT[a.kind])
    .slice(0, limit);
}

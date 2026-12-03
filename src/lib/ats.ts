import type { Resume } from "./types.ts";
import { containsAny, extractKeywords, matchResume, type MatchResult } from "./keywords.ts";

export type CheckStatus = "pass" | "warn" | "fail";

export interface AtsCheck {
  id: string;
  category: "Keywords" | "Contact" | "Content" | "Structure" | "Formatting";
  label: string;
  status: CheckStatus;
  points: number;
  max: number;
  detail: string;
  tip?: string;
}

export interface AtsReport {
  score: number;
  grade: "Excellent" | "Good" | "Fair" | "Needs work";
  checks: AtsCheck[];
  match: MatchResult | null;
  stats: { words: number; bullets: number; quantified: number; actionVerbs: number };
}

export const ACTION_VERBS = new Set(
  `accelerated achieved administered advanced analyzed architected automated boosted built championed coached collaborated consolidated contributed converted coordinated created cut debugged decreased defined delivered deployed designed developed devised directed doubled drove eliminated enabled engineered enhanced established evaluated executed expanded facilitated founded generated grew guided halved identified implemented improved increased influenced initiated innovated instituted integrated introduced launched led maintained managed mentored migrated modernized monitored negotiated optimized orchestrated organized overhauled owned partnered pioneered planned produced programmed prototyped provisioned published rebuilt redesigned reduced refactored replaced resolved restructured revamped saved scaled secured shipped simplified spearheaded standardized streamlined strengthened supervised supported taught tested trained transformed tripled troubleshot unified upgraded wrote authored served enabled`.split(
    /\s+/,
  ),
);

const WEAK_PHRASES = [
  "responsible for",
  "duties included",
  "duties include",
  "worked on",
  "helped with",
  "assisted with",
  "involved in",
  "tasked with",
  "in charge of",
  "various",
  "etc",
];

const words = (s: string) => s.split(/\s+/).filter(Boolean);
const pct = (n: number, d: number) => (d ? Math.round((n / d) * 100) : 0);

function check(
  partial: Omit<AtsCheck, "status" | "points"> & { ratio: number; warnAt?: number },
): AtsCheck {
  const ratio = Math.max(0, Math.min(1, partial.ratio));
  const status: CheckStatus = ratio >= 0.999 ? "pass" : ratio >= (partial.warnAt ?? 0.5) ? "warn" : "fail";
  const { ratio: _r, warnAt: _w, ...rest } = partial;
  return { ...rest, status, points: Math.round(ratio * partial.max * 10) / 10 };
}

/**
 * Offline ATS-style audit. It approximates what applicant tracking systems
 * and recruiters screen for: keyword coverage of the posting, parseable
 * contact info, standard sections, and strong, quantified bullets.
 */
export function analyzeResume(r: Resume): AtsReport {
  const checks: AtsCheck[] = [];
  const bullets = r.experience.flatMap((e) => e.bullets.map((b) => b.trim()).filter(Boolean));
  const allText = [
    r.basics.name,
    r.basics.headline,
    r.basics.summary,
    ...r.experience.flatMap((e) => [e.role, e.company, ...e.bullets]),
    ...r.skills.flatMap((g) => g.items),
    ...r.education.map((e) => `${e.degree} ${e.school}`),
    ...r.sections.flatMap((s) => s.items),
  ].join(" ");
  const wordCount = words(allText).length;

  // --- Keywords --------------------------------------------------------
  let match: MatchResult | null = null;
  if (r.job.posting.trim()) {
    const kws = extractKeywords(r.job.posting, r.job.ignored);
    match = matchResume(r, kws);
    const required = match.keywords.filter((k) => k.importance === "required");
    const missingRequired = required.filter((k) => !k.matched);
    checks.push(
      check({
        id: "keyword-coverage",
        category: "Keywords",
        label: "Keyword match with the job posting",
        max: 35,
        ratio: match.score / 85, // 85%+ weighted coverage earns full marks
        warnAt: 0.6,
        detail: `${match.matched.length} of ${match.keywords.length} keywords found (weighted ${match.score}%).`,
        tip: missingRequired.length
          ? `Missing required: ${missingRequired.slice(0, 6).map((k) => k.term).join(", ")}. Add the ones you genuinely have.`
          : undefined,
      }),
    );
    const skillsOnly = match.matched.filter(
      (k) => k.where.length === 1 && k.where[0] === "skills" && k.importance !== "preferred",
    );
    checks.push(
      check({
        id: "keyword-context",
        category: "Keywords",
        label: "Important keywords backed by experience",
        max: 5,
        ratio: match.matched.length ? 1 - skillsOnly.length / match.matched.length : 0,
        detail: skillsOnly.length
          ? `${skillsOnly.length} keyword(s) appear only in the skills list.`
          : "Matched keywords also appear in your summary or experience.",
        tip: skillsOnly.length
          ? `Mention ${skillsOnly.slice(0, 4).map((k) => k.term).join(", ")} in a bullet that shows how you used it.`
          : undefined,
      }),
    );
    if (r.job.title.trim()) {
      const titleWords = words(r.job.title.toLowerCase().replace(/[^\w\s.+#-]/g, " ")).filter(
        (w) => w.length > 2 && !["remote", "the", "and"].includes(w),
      );
      const header = `${r.basics.headline} ${r.basics.summary}`.toLowerCase();
      const hit = titleWords.filter((w) => containsAny(header, [w])).length;
      checks.push(
        check({
          id: "job-title",
          category: "Keywords",
          label: "Headline reflects the target job title",
          max: 5,
          ratio: titleWords.length ? hit / titleWords.length : 1,
          detail: `${hit} of ${titleWords.length} words from "${r.job.title}" appear in your headline or summary.`,
          tip: hit < titleWords.length ? `Recruiters search by title. Consider a headline like "${r.job.title}".` : undefined,
        }),
      );
    }
  }

  // --- Contact ---------------------------------------------------------
  const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(r.basics.email.trim());
  const phoneOk = r.basics.phone.replace(/\D/g, "").length >= 7;
  const linkedIn = r.basics.links.some((l) => /linkedin\.com/i.test(l));
  const contactParts = [!!r.basics.name.trim(), emailOk, phoneOk, !!r.basics.location.trim(), linkedIn];
  const missingContact = ["name", "valid email", "phone", "location", "LinkedIn URL"].filter(
    (_, i) => !contactParts[i],
  );
  checks.push(
    check({
      id: "contact",
      category: "Contact",
      label: "Complete contact information",
      max: 10,
      ratio: contactParts.filter(Boolean).length / contactParts.length,
      warnAt: 0.6,
      detail: missingContact.length ? `Missing: ${missingContact.join(", ")}.` : "Name, email, phone, location and LinkedIn present.",
    }),
  );

  // --- Content ---------------------------------------------------------
  const summaryWords = words(r.basics.summary).length;
  checks.push(
    check({
      id: "summary",
      category: "Content",
      label: "Professional summary (30-90 words)",
      max: 5,
      ratio: summaryWords === 0 ? 0 : summaryWords < 30 ? summaryWords / 30 : summaryWords > 90 ? 0.6 : 1,
      detail: summaryWords ? `${summaryWords} words.` : "No summary.",
      tip: summaryWords > 90 ? "Trim it: recruiters skim the first 2-3 lines." : summaryWords < 30 ? "Add a 2-3 sentence summary with your title, years of experience and core stack." : undefined,
    }),
  );

  const quantified = bullets.filter((b) => /\d|%|\$/.test(b)).length;
  checks.push(
    check({
      id: "quantified",
      category: "Content",
      label: "Bullets with measurable results",
      max: 10,
      ratio: bullets.length ? pct(quantified, bullets.length) / 40 : 0,
      detail: `${quantified} of ${bullets.length} bullets include a number (${pct(quantified, bullets.length)}%). Aim for 40%+.`,
      tip: quantified / Math.max(bullets.length, 1) < 0.4 ? "Add numbers: users, %, time saved, team size, requests/day, cost." : undefined,
    }),
  );

  const firstWord = (b: string) => b.replace(/^[^A-Za-z]+/, "").split(/\s+/)[0]?.toLowerCase() ?? "";
  const verbBullets = bullets.filter((b) => ACTION_VERBS.has(firstWord(b))).length;
  checks.push(
    check({
      id: "action-verbs",
      category: "Content",
      label: "Bullets start with strong action verbs",
      max: 5,
      ratio: bullets.length ? pct(verbBullets, bullets.length) / 75 : 0,
      detail: `${verbBullets} of ${bullets.length} bullets start with an action verb.`,
      tip: verbBullets < bullets.length ? 'Start bullets with verbs like "Built", "Led", "Reduced", "Automated".' : undefined,
    }),
  );

  const weak = bullets.filter((b) => WEAK_PHRASES.some((p) => new RegExp(`\\b${p}\\b`, "i").test(b)));
  checks.push(
    check({
      id: "weak-phrases",
      category: "Content",
      label: "No weak or passive phrases",
      max: 5,
      ratio: bullets.length ? 1 - weak.length / Math.max(3, bullets.length * 0.3) : 1,
      detail: weak.length ? `${weak.length} bullet(s) use phrases like "responsible for" or "worked on".` : "No weak phrases found.",
      tip: weak[0] ? `Rewrite: "${weak[0].slice(0, 80)}${weak[0].length > 80 ? "…" : ""}"` : undefined,
    }),
  );

  const badLength = bullets.filter((b) => {
    const n = words(b).length;
    return n < 6 || n > 35;
  });
  checks.push(
    check({
      id: "bullet-length",
      category: "Content",
      label: "Bullets are 6-35 words",
      max: 5,
      ratio: bullets.length ? 1 - badLength.length / bullets.length : 0,
      detail: `${badLength.length} bullet(s) are too short or too long.`,
    }),
  );

  // --- Structure -------------------------------------------------------
  const skillCount = r.skills.reduce((n, g) => n + g.items.length, 0);
  const sections = [
    { ok: r.experience.length > 0, name: "Experience" },
    { ok: skillCount >= 6, name: "Skills (6+)" },
    { ok: r.education.length > 0, name: "Education" },
  ];
  checks.push(
    check({
      id: "sections",
      category: "Structure",
      label: "Standard sections present",
      max: 5,
      ratio: sections.filter((s) => s.ok).length / sections.length,
      detail: sections.every((s) => s.ok)
        ? "Experience, Skills and Education present."
        : `Missing or thin: ${sections.filter((s) => !s.ok).map((s) => s.name).join(", ")}.`,
    }),
  );

  const datesOk = r.experience.filter((e) => e.start.trim() && e.end.trim() && e.role.trim() && e.company.trim());
  checks.push(
    check({
      id: "job-fields",
      category: "Structure",
      label: "Every job has title, company and dates",
      max: 5,
      ratio: r.experience.length ? datesOk.length / r.experience.length : 0,
      detail: `${datesOk.length} of ${r.experience.length} positions are complete.`,
    }),
  );

  checks.push(
    check({
      id: "length",
      category: "Structure",
      label: "Length fits 1-2 pages (350-950 words)",
      max: 5,
      ratio: wordCount < 350 ? wordCount / 350 : wordCount > 950 ? Math.max(0, 1 - (wordCount - 950) / 600) : 1,
      detail: `${wordCount} words.`,
      tip: wordCount > 950 ? "Cut older or less relevant roles down to 1-2 bullets." : wordCount < 350 ? "Add more detail on recent roles." : undefined,
    }),
  );

  // --- Formatting ------------------------------------------------------
  // eslint-disable-next-line no-control-regex
  const oddChars = allText.match(/[^\x00-\x7FÀ-ɏ–—‘’“”•]/gu) ?? [];
  checks.push(
    check({
      id: "characters",
      category: "Formatting",
      label: "No emoji or unusual symbols",
      max: 5,
      ratio: oddChars.length === 0 ? 1 : oddChars.length < 3 ? 0.5 : 0,
      detail: oddChars.length ? `Found: ${[...new Set(oddChars)].slice(0, 8).join(" ")}` : "Plain characters only. Exports use a single-column, text-based layout.",
      tip: oddChars.length ? "Some ATS parsers garble emoji and icon glyphs. Replace them with text." : undefined,
    }),
  );

  const dateFormats = new Set(
    r.experience.flatMap((e) => [e.start, e.end]).filter((d) => d && !/present|current/i.test(d)).map((d) =>
      /^\d{4}$/.test(d) ? "YYYY" : /^[A-Za-z]{3,9}\.? \d{4}$/.test(d) ? "Mon YYYY" : /^\d{1,2}\/\d{4}$/.test(d) ? "MM/YYYY" : "other",
    ),
  );
  checks.push(
    check({
      id: "date-format",
      category: "Formatting",
      label: "Consistent, parseable dates",
      max: 5,
      ratio: dateFormats.has("other") ? 0.3 : dateFormats.size <= 1 ? 1 : 0.7,
      detail: dateFormats.size ? `Formats used: ${[...dateFormats].join(", ")}.` : "No dates.",
      tip: dateFormats.size > 1 || dateFormats.has("other") ? 'Use one format everywhere, e.g. "Mar 2022 – Present".' : undefined,
    }),
  );

  const max = checks.reduce((s, c) => s + c.max, 0);
  const got = checks.reduce((s, c) => s + c.points, 0);
  const score = max ? Math.round((got / max) * 100) : 0;
  return {
    score,
    grade: score >= 85 ? "Excellent" : score >= 70 ? "Good" : score >= 55 ? "Fair" : "Needs work",
    checks,
    match,
    stats: { words: wordCount, bullets: bullets.length, quantified, actionVerbs: verbBullets },
  };
}

import { containsAny, extractKeywords, type Keyword } from "./keywords.ts";
import { ACTION_VERBS, type AtsCheck, type CheckStatus } from "./ats.ts";

/**
 * ATS-style audit of an uploaded resume, working from its extracted plain
 * text (no structured data). Mirrors what a parser sees: if the text can't
 * be read, a real ATS can't read it either.
 */

export interface TextKeyword extends Keyword {
  matched: boolean;
}

export interface TextAtsReport {
  score: number;
  grade: "Excellent" | "Good" | "Fair" | "Needs work";
  checks: AtsCheck[];
  keywords: TextKeyword[] | null;
  keywordScore: number | null;
  stats: { words: number; bullets: number; quantified: number; sections: string[] };
}

const SECTION_PATTERNS: Record<string, RegExp> = {
  Summary: /^(professional\s+)?(summary|profile|objective|about( me)?)\b/i,
  Experience: /^(professional\s+|work\s+|relevant\s+)?(experience|employment( history)?|work history|career history)\b/i,
  Skills: /^(technical\s+|core\s+|key\s+)?(skills|competencies|technologies|tech stack|expertise)\b/i,
  Education: /^(education|academic|qualifications|certifications?( & education)?)\b/i,
};

const WEAK = ["responsible for", "duties included", "duties include", "worked on", "helped with", "assisted with", "involved in", "tasked with"];

const words = (s: string) => s.split(/\s+/).filter(Boolean);

function mk(c: Omit<AtsCheck, "status" | "points"> & { ratio: number; warnAt?: number }): AtsCheck {
  const ratio = Math.max(0, Math.min(1, c.ratio));
  const status: CheckStatus = ratio >= 0.999 ? "pass" : ratio >= (c.warnAt ?? 0.5) ? "warn" : "fail";
  const { ratio: _r, warnAt: _w, ...rest } = c;
  return { ...rest, status, points: Math.round(ratio * c.max * 10) / 10 };
}

export function analyzeText(raw: string, posting = "", jobTitle = ""): TextAtsReport {
  const text = raw.replace(/\r/g, "").replace(/[ \t]+/g, " ");
  const lines = text.split("\n").map((l) => l.trim()).filter(Boolean);
  const lower = text.toLowerCase();
  const wordCount = words(text).length;
  const checks: AtsCheck[] = [];

  // --- Parseability -----------------------------------------------------
  checks.push(
    mk({
      id: "readable",
      category: "Formatting",
      label: "Text can be extracted",
      max: 10,
      ratio: wordCount >= 150 ? 1 : wordCount / 150,
      detail: wordCount < 40 ? "Almost no text found. This looks like a scanned image or a design export." : `${wordCount} words extracted.`,
      tip: wordCount < 150 ? "ATS parsers need real text. Export from Word or Google Docs instead of an image or a design tool." : undefined,
    }),
  );

  // --- Keywords ---------------------------------------------------------
  let keywords: TextKeyword[] | null = null;
  let keywordScore: number | null = null;
  if (posting.trim()) {
    keywords = extractKeywords(posting).map((k) => ({ ...k, matched: containsAny(lower, k.aliases) }));
    const total = keywords.reduce((s, k) => s + k.weight, 0);
    const got = keywords.filter((k) => k.matched).reduce((s, k) => s + k.weight, 0);
    keywordScore = total ? Math.round((got / total) * 100) : 0;
    const missingReq = keywords.filter((k) => !k.matched && k.importance === "required");
    checks.push(
      mk({
        id: "keywords",
        category: "Keywords",
        label: "Keyword match with the job posting",
        max: 35,
        ratio: keywordScore / 85,
        warnAt: 0.6,
        detail: `${keywords.filter((k) => k.matched).length} of ${keywords.length} keywords found (weighted ${keywordScore}%).`,
        tip: missingReq.length ? `Missing required: ${missingReq.slice(0, 8).map((k) => k.term).join(", ")}.` : undefined,
      }),
    );
    if (jobTitle.trim()) {
      const tw = words(jobTitle.toLowerCase().replace(/[^\w\s.+#-]/g, " ")).filter((w) => w.length > 2 && w !== "remote");
      const top = lines.slice(0, 6).join(" ").toLowerCase();
      const hit = tw.filter((w) => containsAny(top, [w])).length;
      checks.push(
        mk({
          id: "title",
          category: "Keywords",
          label: "Job title near the top",
          max: 5,
          ratio: tw.length ? hit / tw.length : 1,
          detail: `${hit} of ${tw.length} title words appear in your header.`,
          tip: hit < tw.length ? `Add a headline like “${jobTitle}” under your name.` : undefined,
        }),
      );
    }
  }

  // --- Contact ----------------------------------------------------------
  const email = /[^\s@]+@[^\s@]+\.[a-z]{2,}/i.test(text);
  const phone = /(\+?\d[\d\s().-]{7,}\d)/.test(text);
  const linkedin = /linkedin\.com\/in\//i.test(text);
  const contact = [email, phone, linkedin];
  checks.push(
    mk({
      id: "contact",
      category: "Contact",
      label: "Contact details are readable",
      max: 10,
      ratio: contact.filter(Boolean).length / contact.length,
      warnAt: 0.6,
      detail: [email ? "email ✓" : "no email found", phone ? "phone ✓" : "no phone found", linkedin ? "LinkedIn ✓" : "no LinkedIn URL"].join(" · "),
      tip: !email || !phone ? "Put contact details in the body as plain text, not in a header/footer or an image." : undefined,
    }),
  );

  // --- Structure --------------------------------------------------------
  const found = Object.entries(SECTION_PATTERNS)
    .filter(([, re]) => lines.some((l) => l.length < 50 && re.test(l.replace(/[^\w\s&]/g, "").trim())))
    .map(([name]) => name);
  const core = ["Experience", "Skills", "Education"];
  checks.push(
    mk({
      id: "sections",
      category: "Structure",
      label: "Standard section headings",
      max: 10,
      ratio: core.filter((c) => found.includes(c)).length / core.length,
      detail: found.length ? `Found: ${found.join(", ")}.` : "No standard headings detected.",
      tip: core.some((c) => !found.includes(c)) ? `Use plain headings ATS look for: ${core.filter((c) => !found.includes(c)).join(", ")}.` : undefined,
    }),
  );

  const dateHits = text.match(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?\s+\d{4}|\b\d{1,2}\/\d{4}\b|\b(19|20)\d{2}\b/gi) ?? [];
  checks.push(
    mk({
      id: "dates",
      category: "Structure",
      label: "Employment dates present",
      max: 5,
      ratio: dateHits.length >= 4 ? 1 : dateHits.length / 4,
      detail: `${dateHits.length} dates found.`,
      tip: dateHits.length < 4 ? "Give each role a start and end date, e.g. “Mar 2022 – Present”." : undefined,
    }),
  );

  checks.push(
    mk({
      id: "length",
      category: "Structure",
      label: "Length fits 1-2 pages (350-950 words)",
      max: 5,
      ratio: wordCount < 350 ? wordCount / 350 : wordCount > 950 ? Math.max(0, 1 - (wordCount - 950) / 600) : 1,
      detail: `${wordCount} words.`,
    }),
  );

  // --- Content ----------------------------------------------------------
  const bulletRe = /^([•●▪◦·*\-–]|\d+\.)\s*/;
  let bullets = lines.filter((l) => bulletRe.test(l)).map((l) => l.replace(bulletRe, ""));
  // Some PDFs lose bullet glyphs; fall back to sentence-like lines.
  if (bullets.length < 3) bullets = lines.filter((l) => words(l).length >= 7 && /^[A-Z]/.test(l));
  const quantified = bullets.filter((b) => /\d|%|\$/.test(b)).length;
  checks.push(
    mk({
      id: "quantified",
      category: "Content",
      label: "Achievements with numbers",
      max: 10,
      ratio: bullets.length ? quantified / bullets.length / 0.4 : 0,
      detail: `${quantified} of ${bullets.length} bullet lines include a number. Aim for 40%+.`,
      tip: quantified / Math.max(1, bullets.length) < 0.4 ? "Add results: %, time saved, users, revenue, team size." : undefined,
    }),
  );
  const verbs = bullets.filter((b) => ACTION_VERBS.has(b.split(/\s+/)[0]?.toLowerCase().replace(/[^a-z]/g, "") ?? "")).length;
  checks.push(
    mk({
      id: "verbs",
      category: "Content",
      label: "Bullets start with action verbs",
      max: 5,
      ratio: bullets.length ? verbs / bullets.length / 0.75 : 0,
      detail: `${verbs} of ${bullets.length} bullet lines start with a strong verb.`,
    }),
  );
  const weak = WEAK.filter((p) => lower.includes(p));
  checks.push(
    mk({
      id: "weak",
      category: "Content",
      label: "No weak phrases",
      max: 5,
      ratio: weak.length === 0 ? 1 : weak.length === 1 ? 0.5 : 0,
      detail: weak.length ? `Found: “${weak.join("”, “")}”.` : "None found.",
      tip: weak.length ? "Swap “responsible for” style phrases for what you achieved." : undefined,
    }),
  );

  // eslint-disable-next-line no-control-regex
  const odd = text.match(/[^\x00-\x7FÀ-ɏ–—‘’“”•●▪◦·]/gu) ?? [];
  checks.push(
    mk({
      id: "chars",
      category: "Formatting",
      label: "No icons or unusual symbols",
      max: 5,
      ratio: odd.length === 0 ? 1 : odd.length < 4 ? 0.5 : 0,
      detail: odd.length ? `Found: ${[...new Set(odd)].slice(0, 8).join(" ")}` : "Clean text.",
      tip: odd.length ? "Icon fonts and emoji often turn into garbage in ATS. Use plain words." : undefined,
    }),
  );

  const max = checks.reduce((s, c) => s + c.max, 0);
  const got = checks.reduce((s, c) => s + c.points, 0);
  const score = max ? Math.round((got / max) * 100) : 0;
  return {
    score,
    grade: score >= 85 ? "Excellent" : score >= 70 ? "Good" : score >= 55 ? "Fair" : "Needs work",
    checks,
    keywords,
    keywordScore,
    stats: { words: wordCount, bullets: bullets.length, quantified, sections: found },
  };
}

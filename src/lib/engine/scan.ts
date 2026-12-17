import type { Draft } from "./application.ts";
import type { Letter } from "./generate.ts";
import type { JobProfile } from "./job.ts";

/**
 * Line-level scan notes: which lines on a resume or letter are worth another
 * look, and why. They complement the whole-document ATS checks in ats-text.ts,
 * which score the text as a whole. Pure functions, no browser APIs.
 */

export interface LineFlag {
  /** The line: a draft bullet id, "summary", "skills", or a letter block id. */
  id: string;
  notes: string[];
}

export interface LetterCheck {
  id: string;
  label: string;
  status: "pass" | "warn" | "fail";
  detail: string;
}

const WEAK_VERB = /^(helped|worked|responsible|assisted|participated|involved|tasked|duties|contributed to|served as)\b/i;
const FIRST_PERSON = /\b(I|I'm|I've|I'd|me|my)\b/;
const hasNumber = (t: string) => /\d/.test(t);

const has = (text: string, term: string) => text.toLowerCase().includes(term.toLowerCase());

/** Notes for the lines of a resume draft against a posting, in page order. */
export function resumeLineFlags(d: Draft, job: Pick<JobProfile, "requiredSkills" | "preferredSkills">): LineFlag[] {
  const flags: LineFlag[] = [];
  const add = (id: string, note: string) => {
    const f = flags.find((x) => x.id === id);
    if (f) f.notes.push(note);
    else flags.push({ id, notes: [note] });
  };
  if (FIRST_PERSON.test(d.summary)) add("summary", "Uses the first person. Resumes usually leave it out: start with what you do.");
  const owners = [...d.roles.filter((r) => r.include), ...d.projects.filter((p) => p.include)];
  for (const o of owners) {
    for (const b of o.bullets) {
      const verb = b.text.trim().match(WEAK_VERB);
      if (verb) add(b.id, `Starts with “${verb[0]}”. Lead with what you did.`);
      // Lines without numbers are counted once for the whole page by the ATS checks, not marked one by one.
      if (/\{[a-z_]+\}/i.test(b.text)) add(b.id, "Has a blank to fill, like {company}. Fill it before you send.");
    }
  }
  const text = [d.headline, d.summary, ...owners.flatMap((o) => o.bullets.map((b) => b.text)), d.skills.join(", ")].join("\n");
  for (const s of job.requiredSkills.filter((s) => !has(text, s))) add("skills", `${s} is required in the posting and isn't on the page. Add it only where it's true.`);
  for (const s of job.preferredSkills.filter((s) => !has(text, s))) add("skills", `The posting lists ${s} as a plus. Add it only if you've used it.`);
  return flags;
}

const STOCK_OPENING = /^(i am writing|i'm writing|to whom it may concern|i would like to apply|please accept|i am applying|i'm applying)/i;
const ASKS = /\b(talk|discuss|conversation|walk through|chat|meet|call|interview)\b/i;

/** A cover letter's checks and line notes against a posting. */
export function scanLetter(letter: Letter, job: Pick<JobProfile, "company" | "requiredSkills">): { score: number; checks: LetterCheck[]; flags: LineFlag[] } {
  const blocks = letter.blocks;
  const flags: LineFlag[] = [];
  const add = (id: string, note: string) => {
    const f = flags.find((x) => x.id === id);
    if (f) f.notes.push(note);
    else flags.push({ id, notes: [note] });
  };
  let score = 100;
  const first = blocks[0];
  const last = blocks[blocks.length - 1];
  const stock = !!first && STOCK_OPENING.test(first.text.trim());
  if (stock) {
    add(first.id, `A stock opening. Start with why this team${job.company ? `, and name ${job.company}` : ""}.`);
    score -= 8;
  }
  const asks = !!last && ASKS.test(last.text);
  if (last && !asks) {
    add(last.id, "Ends without asking for a next step. Offer to talk.");
    score -= 4;
  }
  const blanks = blocks.filter((b) => /\{[a-z_]+\}/i.test(b.text));
  for (const b of blanks) add(b.id, "Has a blank to fill, like {company}. Fill it before you send.");
  if (blanks.length) score -= 10;
  for (const b of blocks) {
    const n = b.text.split(/\s+/).filter(Boolean).length;
    if (n > 110) {
      add(b.id, `${n} words. Split it, or keep the strongest point.`);
      score -= 3;
    }
  }
  const all = blocks.map((b) => b.text).join("\n");
  const named = !job.company || has(all, job.company);
  if (!named) score -= 6;
  const numbered = hasNumber(all);
  if (!numbered) score -= 4;
  const words = all.split(/\s+/).filter(Boolean).length;
  const lengthOk = words >= 150 && words <= 400;
  if (!lengthOk) score -= 3;
  const terms = job.requiredSkills.filter((s) => has(all, s));
  const checks: LetterCheck[] = [
    { id: "opening", label: "Opening", status: stock ? "warn" : "pass", detail: stock ? "Opens with a stock line." : "Opens with this job, not a formula." },
    { id: "company", label: "Company named", status: named ? "pass" : "fail", detail: named ? `${job.company || "The company"} is named in the letter.` : `${job.company} isn't named outside the greeting.` },
    { id: "number", label: "A result with a number", status: numbered ? "pass" : "warn", detail: numbered ? "At least one claim is backed by a number." : "No numbers back up your claims." },
    { id: "terms", label: "Posting terms", status: !job.requiredSkills.length || terms.length >= 2 ? "pass" : "warn", detail: job.requiredSkills.length ? `${terms.length} of ${job.requiredSkills.length} required skills: ${terms.join(", ") || "none"}.` : "The posting lists no required skills." },
    { id: "length", label: "Length", status: lengthOk ? "pass" : "warn", detail: `${words} words. Most letters land between 150 and 400.` },
    { id: "closing", label: "Closing", status: asks ? "pass" : "warn", detail: asks ? "Ends by asking for a conversation." : "Ends without a next step." },
    { id: "blanks", label: "Blanks filled", status: blanks.length ? "fail" : "pass", detail: blanks.length ? `${blanks.length} paragraph${blanks.length === 1 ? " has" : "s have"} a blank to fill.` : "No blanks left to fill." },
  ];
  return { score: Math.max(0, score), checks, flags };
}

/** Blanks still to fill in a text, like "{manager_name}". {company} and {role} don't count: they're filled for each job. */
export function blanksIn(text: string): string[] {
  return [...new Set([...text.matchAll(/\{([a-z_]+)\}/gi)].map((m) => m[1]).filter((k) => !/^(company|role|title|position)$/i.test(k)))];
}

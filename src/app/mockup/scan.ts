import { OPPORTUNITY, SCAN_TERMS } from "./data";
import type { Doc } from "@/ui/doc";
import type { Check, ScanResult } from "@/ui/scan";

/* The simulated ATS scan for the mockup: deterministic rules on the current
   text. The real scan comes from the engine in Milestone 4. */

export type Kind = "resume" | "letter";

const WEAK_VERB = /^(helped|worked|responsible|assisted|participated|involved)\b/i;
const hasTerm = (text: string, term: string) => text.toLowerCase().includes(term.toLowerCase());

export function scanDoc(kind: Kind, doc: Doc): ScanResult {
  const flags = new Map<string, string[]>();
  let score = 100;
  const flag = (id: string, note: string, cost: number) => {
    flags.set(id, [...(flags.get(id) ?? []), note]);
    score -= cost;
  };
  const checks: Check[] = [];
  const lines = doc.groups.flatMap((g) => g.bullets);
  const all = [...Object.values(doc.singles), ...lines.map((b) => b.text)].join(" ");

  if (kind === "resume") {
    const summary = doc.singles.summary;
    if (/\bI('ve|'m|'d)?\b/.test(summary)) flag("summary", "Uses “I”. Resumes usually leave it out: start with what you do.", 4);
    let weak = 0;
    let numbered = 0;
    for (const b of lines) {
      const verb = b.text.match(WEAK_VERB);
      if (verb) {
        weak++;
        flag(b.id, `Starts with “${verb[0]}”. Lead with what you did.`, 4);
      }
      if (/\d/.test(b.text)) numbered++;
      else flag(b.id, "No result shown. Say what changed, with a number if you have one.", 4);
    }
    const missing = SCAN_TERMS.required.filter((t) => !hasTerm(all, t));
    for (const t of missing) flag("skills", `${t} is required in the posting and isn't on the page. Add it where it's true.`, 6);
    const missingPlus = SCAN_TERMS.preferred.filter((t) => !hasTerm(all, t));
    for (const t of missingPlus) flag("skills", `The posting lists ${t} as a plus. Add it only if you've used it.`, 3);
    const foundPlus = SCAN_TERMS.preferred.filter((t) => hasTerm(all, t));

    checks.push(
      missing.length
        ? { label: "Required terms", status: "fail", detail: `Missing ${missing.join(", ")}.` }
        : { label: "Required terms", status: "pass", detail: `All ${SCAN_TERMS.required.length} found: ${SCAN_TERMS.required.join(", ")}.` },
      missingPlus.length
        ? { label: "Nice-to-have terms", status: "warn", detail: `${foundPlus.length ? `${foundPlus.join(", ")} found. ` : ""}${missingPlus.join(", ")} missing.` }
        : { label: "Nice-to-have terms", status: "pass", detail: `${SCAN_TERMS.preferred.join(", ")} found.` },
      { label: "Results with numbers", status: numbered === lines.length ? "pass" : "warn", detail: `${numbered} of ${lines.length} experience lines show a number.` },
      {
        label: "Strong opening verbs",
        status: weak ? "warn" : "pass",
        detail: weak ? `${weak} ${weak === 1 ? "line starts" : "lines start"} with a weak verb.` : "Every line starts with what you did.",
      },
      { label: "Summary voice", status: flags.has("summary") ? "warn" : "pass", detail: flags.has("summary") ? "Written in the first person." : "No first person." },
      { label: "Contact details", status: "pass", detail: "Name, email and phone are plain text at the top." },
      { label: "Section headings", status: "pass", detail: "Summary, Experience, Projects, Skills and Education, which every ATS knows." },
      { label: "Layout", status: "pass", detail: "One column, no tables or images, so the text reads in order." },
    );
  } else {
    const first = lines[0];
    const last = lines[lines.length - 1];
    const stock = !!first && /^(i am writing|i'm writing|to whom|i would like to apply|please accept)/i.test(first.text);
    if (stock) flag(first.id, `A stock opening. Start with why this team, and name ${OPPORTUNITY.company}.`, 8);
    const asks = !!last && /\b(talk|discuss|conversation|walk through|chat|meet)\b/i.test(last.text);
    if (last && !asks) flag(last.id, "The letter ends without asking for a next step. Offer to talk.", 4);
    for (const b of lines) {
      const words = b.text.split(/\s+/).length;
      if (words > 90) flag(b.id, `${words} words. Split it, or cut it to the strongest point.`, 3);
    }
    const named = lines.some((b) => hasTerm(b.text, OPPORTUNITY.company));
    if (!named) score -= 6;
    const numbered = lines.some((b) => /\d/.test(b.text));
    if (!numbered) score -= 4;
    const words = lines.reduce((n, b) => n + b.text.split(/\s+/).length, 0);
    const lengthOk = words >= 150 && words <= 400;
    if (!lengthOk) score -= 3;
    const terms = SCAN_TERMS.required.filter((t) => hasTerm(all, t));
    checks.push(
      { label: "Opening", status: stock ? "warn" : "pass", detail: stock ? "Opens with a stock line." : "Opens with this job, not a formula." },
      { label: "Company named", status: named ? "pass" : "fail", detail: named ? `${OPPORTUNITY.company} is named in the letter.` : `${OPPORTUNITY.company} isn't named outside the greeting.` },
      { label: "A result with a number", status: numbered ? "pass" : "warn", detail: numbered ? "At least one claim is backed by a number." : "No numbers back up your claims." },
      { label: "Posting terms", status: terms.length >= 2 ? "pass" : "warn", detail: `${terms.length} of ${SCAN_TERMS.required.length} required terms: ${terms.join(", ") || "none"}.` },
      { label: "Length", status: lengthOk ? "pass" : "warn", detail: `${words} words. Most letters land between 150 and 400.` },
      { label: "Closing", status: asks ? "pass" : "warn", detail: asks ? "Ends by asking for a conversation." : "Ends without a next step." },
    );
  }
  // Order flags as they appear on the page.
  const order = [...(kind === "resume" ? ["summary"] : []), ...lines.map((b) => b.id), ...(kind === "resume" ? ["skills"] : [])];
  return {
    score: Math.max(0, score),
    flags: order.filter((id) => flags.has(id)).map((id) => ({ id, notes: flags.get(id)! })),
    checks,
    snapshot: doc,
  };
}

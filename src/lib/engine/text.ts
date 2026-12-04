/**
 * Small, dependency-free text utilities used by the matching engine:
 * tokenizing, a light suffix stemmer, and similarity measures.
 *
 * Everything here is deterministic. The same input always gives the same
 * output, which keeps matching explainable and easy to test.
 */

const STOP = new Set(
  `a about above after again against all also am an and any are as at be because been before being below between both but by can could did do does doing down during each few for from further had has have having here how i if in into is it its itself just me more most my no nor not now of off on once only or other our out over own same should so some such than that the their them then there these they this those through to too under until up very was we were what when where which while who whom why will with would you your
  one two three four five six seven eight nine ten eleven twelve fifteen twenty fifty hundred thousand million
  etc per via within across using use used able ability strong excellent good great new including include includes plus well across experience experienced years year work worked working role team teams company candidate ideal looking seeking must nice preferred required requirement requirements responsibilities responsible qualifications skills skill knowledge understanding familiarity proven demonstrated solid deep hands-on track record`
    .split(/\s+/)
    .filter(Boolean),
);

/**
 * Light English stemmer: strips common suffixes so "deploying",
 * "deployed" and "deployments" all become "deploy". Deliberately simple
 * (no dictionary), which is enough for comparing resume bullets with
 * job requirements.
 */
/** Irregular past tenses common in resumes, so "led" matches "lead" and "built" matches "build". */
const IRREGULAR: Record<string, string> = {
  led: "lead", ran: "run", built: "build", wrote: "write", grew: "grow", drove: "drive", made: "make", taught: "teach",
  brought: "bring", began: "begin", spoke: "speak", won: "win", sold: "sell", kept: "keep", met: "meet", oversaw: "oversee",
  undertook: "undertake", shipped: "ship", planned: "plan", managed: "manage",
};

export function stem(word: string): string {
  let w = word.toLowerCase();
  if (IRREGULAR[w]) w = IRREGULAR[w];
  // analyst, analysis, analytics, analyze, analysed: one family of words.
  if (/^analy[sz]|^analyt/.test(w)) return "analy";
  if (w.length <= 3) return w;
  const rules: [RegExp, string][] = [
    [/ies$/, "y"],
    [/(ss)es$/, "$1"],
    [/([^s])s$/, "$1"],
  ];
  for (const [re, rep] of rules) if (re.test(w)) { w = w.replace(re, rep); break; }
  const suffixes = ["ational", "ization", "isation", "fulness", "ments", "ment", "ation", "ions", "ion", "ing", "ers", "er", "ed", "ly", "ity", "ive", "able", "al"];
  for (const suf of suffixes) {
    if (w.endsWith(suf) && w.length - suf.length >= 4) {
      w = w.slice(0, -suf.length);
      break;
    }
  }
  // "automat" / "automate" / "automation" all end up as "automat".
  if (w.endsWith("e") && w.length > 4) w = w.slice(0, -1);
  if (w.endsWith("at") && w.length >= 6) w = w.slice(0, -2);
  return w;
}

/** Lowercase word tokens, keeping tech-ish symbols such as c++, c#, node.js, ci/cd. */
export function words(text: string): string[] {
  return (text.toLowerCase().match(/[a-z0-9][a-z0-9+#]*(?:[./-][a-z0-9+#]+)*/g) ?? []).filter(Boolean);
}

/** Content tokens: stemmed, stopwords and pure numbers removed. */
export function tokens(text: string): string[] {
  return words(text)
    .filter((w) => !STOP.has(w) && !/^\d+$/.test(w) && w.length > 1)
    .map(stem);
}

export function tokenSet(text: string): Set<string> {
  return new Set(tokens(text));
}

/** Jaccard overlap of two token sets (0-1). */
export function jaccard(a: Set<string>, b: Set<string>): number {
  if (!a.size || !b.size) return 0;
  let inter = 0;
  for (const t of a) if (b.has(t)) inter++;
  return inter / (a.size + b.size - inter);
}

/**
 * Overlap coefficient: shared tokens divided by the smaller set. Better than
 * Jaccard when comparing a short requirement with a longer bullet.
 */
export function overlap(a: Set<string>, b: Set<string>): number {
  if (!a.size || !b.size) return 0;
  let inter = 0;
  for (const t of a) if (b.has(t)) inter++;
  return inter / Math.min(a.size, b.size);
}

export function sharedTokens(a: Set<string>, b: Set<string>): string[] {
  return [...a].filter((t) => b.has(t));
}

/** Normalized text for exact-duplicate checks. */
export function normalizeText(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9+#%$]+/g, " ").trim();
}

/**
 * Similarity used for duplicate detection: 1 for identical text, high for
 * light rewording ("Led a team of 4" vs "Led a team of four engineers").
 */
export function similarity(a: string, b: string): number {
  if (normalizeText(a) === normalizeText(b)) return 1;
  return jaccard(tokenSet(a), tokenSet(b));
}

export const DUPLICATE_THRESHOLD = 0.72;

/** Stable short hash (FNV-1a), used for requirement ids. */
export function hash(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(36);
}

export const hasNumber = (s: string) => /\d|%|\$/.test(s);

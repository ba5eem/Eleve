import { analyze, appLabel, type Application } from "../lib/engine/application.ts";
import { greetingFor, type Generated } from "../lib/engine/generate.ts";
import type { RequirementScore } from "../lib/engine/score.ts";
import type { Field } from "../ui/FormDialog.tsx";

/*
 * What the Opportunities and Opportunity screens show, worked out from the
 * saved application and the engine's pick. Shared by the web screens and the
 * iPhone app (bundled into its engine.js), so both say the same thing.
 */

/** Shortest text taken as a posting. */
export const MIN_POSTING = 40;

/** Why a pasted text can't be read yet, or null when it can. */
export function pasteProblem(text: string): string | null {
  const posting = text.trim();
  if (posting.length >= MIN_POSTING) return null;
  return posting ? "That's too short to be a posting. Paste the whole thing." : "Paste a posting first.";
}

/** A saved opportunity with the same link or the same text, to open instead of adding it twice. */
export function sameOpportunity(apps: Application[], posting: string, url = ""): Application | undefined {
  return apps.find((a) => (url && a.job.url === url) || a.job.posting.trim() === posting.trim());
}

/** Where the posting came from: the link's site, or "Pasted". */
export function sourceOf(a: Pick<Application, "job">): string {
  const host = /^[a-z][a-z0-9+.-]*:\/\/([^/?#:@]+)/i.exec(a.job.url ?? "")?.[1];
  return host ? host.toLowerCase().replace(/^www\./, "") : "Pasted";
}

/** One row of the saved list. */
export interface SavedItem {
  id: string;
  title: string;
  company: string;
  source: string;
  createdAt: number;
  updatedAt: number;
  resume: number | null;
  letter: number | null;
}

/** The saved list, most recently changed first. */
export function savedList(apps: Application[]): SavedItem[] {
  return [...apps]
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .map((a) => ({
      id: a.id,
      title: a.job.title || appLabel(a),
      company: a.job.company,
      source: sourceOf(a),
      createdAt: a.createdAt,
      updatedAt: a.updatedAt,
      resume: a.scans?.resume ?? null,
      letter: a.scans?.letter ?? null,
    }));
}

/** Text in pieces, with the posting's skills marked. */
export interface Segment {
  text: string;
  term: boolean;
}

const escape = (t: string) => t.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");

export function highlight(text: string, terms: string[]): Segment[] {
  if (!terms.length) return [{ text, term: false }];
  // Longest first, so "React Native" isn't marked as "React". A skill counts only as a whole word: the letters
  // and digits around it end it, whatever the script, and so do the marks that make another skill (C, C++, C#).
  const words = [...new Set(terms)].sort((a, b) => b.length - a.length).map(escape);
  const re = new RegExp(`(?<![\\p{L}\\p{N}\\p{M}_])(?:${words.join("|")})(?![\\p{L}\\p{N}\\p{M}_+#])`, "giu");
  const out: Segment[] = [];
  let at = 0;
  for (const m of text.matchAll(re)) {
    if (!m[0]) continue;
    if (m.index > at) out.push({ text: text.slice(at, m.index), term: false });
    out.push({ text: m[0], term: true });
    at = m.index + m[0].length;
  }
  if (at < text.length) out.push({ text: text.slice(at), term: false });
  return out;
}

/** The form that corrects what was read from a posting: its title, company and link. */
export function detailsForm(app: Application): { title: string; lead: string; submit: string; fields: Field[] } {
  const job = analyze(app);
  return {
    title: "Edit the details",
    lead: "The title and company go at the top of your cover letter. Lines you've already changed stay as they are.",
    submit: "Save",
    fields: [
      { key: "title", label: "Job title", value: job.title, required: true },
      { key: "company", label: "Company", value: job.company },
      { key: "url", label: "Link to the posting", value: app.job.url, hint: "For your reference. Elevé never opens it." },
    ],
  };
}

/** Save the details form, or say what's wrong with it. */
export function saveDetails(app: Application, values: Record<string, string>): { ok: true; app: Application; message: string } | { ok: false; problem: string } {
  const v = (k: string) => (values[k] ?? "").replace(/\s+/g, " ").trim();
  if (!v("title")) return { ok: false, problem: "Job title is needed." };
  const url = v("url");
  if (url && !/^https?:\/\/[^\s/]+/i.test(url)) return { ok: false, problem: "The link needs to start with https:// or http://." };
  // A letter that's been changed is kept, but its greeting can't be edited on the page, so it follows the company.
  const letter = app.letter && { ...app.letter, greeting: greetingFor(v("company")) };
  return { ok: true, app: { ...app, letter, job: { ...app.job, title: v("title"), company: v("company"), url }, updatedAt: Date.now() }, message: "Details saved." };
}

export type Coverage = "covered" | "partly" | "gap";
export const COVERAGE_LABEL: Record<Coverage, string> = { covered: "In your library", partly: "Partly", gap: "Not in your library" };
export const coverageOf = (r: Pick<RequirementScore, "status">): Coverage => (r.status === "shown" ? "covered" : r.status === "missing" ? "gap" : "partly");

export interface Ask {
  id: string;
  text: Segment[];
  coverage: Coverage;
}

export interface OpportunityView {
  title: string;
  company: string;
  url: string;
  posting: string;
  /** What you'll do. */
  doing: { id: string; text: Segment[] }[];
  required: Ask[];
  preferred: Ask[];
  /** Null until the engine has picked lines for this posting. */
  ready: {
    asks: number;
    covered: number;
    partly: number;
    gap: number;
    /** Lines chosen from the library. */
    lines: number;
    /** The posting had no list of requirements. */
    noRequirements: boolean;
  } | null;
}

export function opportunityView(app: Application, generated: Pick<Generated, "score" | "draft"> | null): OpportunityView {
  const job = analyze(app);
  const terms = [...job.requiredSkills, ...job.preferredSkills];
  const reqs = generated?.score.requirements ?? [];
  const asks = reqs.filter((r) => r.kind !== "responsibility");
  const ask = (r: RequirementScore): Ask => ({ id: r.id, text: highlight(r.text, terms), coverage: coverageOf(r) });
  const n = (c: Coverage) => asks.filter((r) => coverageOf(r) === c).length;
  return {
    title: job.title || "Untitled posting",
    company: job.company,
    url: app.job.url,
    posting: app.job.posting,
    doing: reqs.filter((r) => r.kind === "responsibility").map((r) => ({ id: r.id, text: highlight(r.text, terms) })),
    required: asks.filter((r) => r.kind === "required").map(ask),
    preferred: asks.filter((r) => r.kind === "preferred").map(ask),
    ready: generated
      ? {
          asks: asks.length,
          covered: n("covered"),
          partly: n("partly"),
          gap: n("gap"),
          lines: [...generated.draft.roles, ...generated.draft.projects].filter((o) => o.include).reduce((k, o) => k + o.bullets.length, 0),
          noRequirements: !reqs.length,
        }
      : null,
  };
}

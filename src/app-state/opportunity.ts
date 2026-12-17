import { analyze, appLabel, type Application } from "../lib/engine/application.ts";
import type { Generated } from "../lib/engine/generate.ts";
import type { RequirementScore } from "../lib/engine/score.ts";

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
  const re = new RegExp(`(${terms.map(escape).join("|")})`, "gi");
  const lower = new Set(terms.map((t) => t.toLowerCase()));
  return text
    .split(re)
    .filter((p) => p !== "")
    .map((p) => ({ text: p, term: lower.has(p.toLowerCase()) }));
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

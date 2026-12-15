import { followUpHint, STATUSES, type AppStatus, type Application } from "./application.ts";

/**
 * The applications history: which column each application sits in, what
 * happened to it and when, and plain-text search. Pure functions; the
 * screens only arrange what these return.
 */

/** Columns of the board, in the order an application moves through them. */
export const ACTIVE: AppStatus[] = ["saved", "applied", "interviewing", "offer"];
/** Finished applications, shown together below the board. */
export const CLOSED: AppStatus[] = ["rejected", "withdrawn"];

export const statusLabel = (s: AppStatus) => STATUSES.find((x) => x.id === s)?.label ?? s;

const VIA_LABEL: Record<string, string> = {
  copy: "copied",
  pdf: "downloaded as PDF",
  docx: "downloaded as Word",
  email: "emailed",
  share: "shared",
};

/** How a packet left the app, in words: "downloaded as PDF". */
export const viaLabel = (via: string) => VIA_LABEL[via] ?? via;

/** True when every word of the query appears in the title, company, notes or posting. */
export function matchesQuery(app: Application, query: string): boolean {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const hay = [app.job.title, app.job.company, app.notes ?? "", app.job.posting].join("\n").toLowerCase();
  return words.every((w) => hay.includes(w));
}

export interface Column {
  status: AppStatus;
  label: string;
  apps: Application[];
}

/**
 * Applications grouped by status, newest change first in each group. Every
 * status gets a group, empty or not, so the board keeps its shape.
 */
export function groupByStatus(apps: Application[], query = ""): Column[] {
  const hits = apps.filter((a) => matchesQuery(a, query)).sort((a, b) => b.updatedAt - a.updatedAt);
  return STATUSES.map((s) => ({ status: s.id, label: s.label, apps: hits.filter((a) => a.status === s.id) }));
}

/** Applications whose status has waited long enough for a follow-up, longest wait first. */
export function needsFollowUp(apps: Application[], now = Date.now()): { app: Application; hint: string }[] {
  return apps
    .map((app) => ({ app, hint: followUpHint(app, now) }))
    .filter((x): x is { app: Application; hint: string } => x.hint != null)
    .sort((a, b) => (a.app.statusLog?.at(-1)?.at ?? 0) - (b.app.statusLog?.at(-1)?.at ?? 0));
}

export interface TimelineEvent {
  at: number;
  kind: "created" | "status" | "sent";
  label: string;
  status?: AppStatus;
}

/**
 * What happened to an application, oldest first: when it was started, each
 * status change, and when the packet was sent. A status log entry for Saved
 * at the moment of creation is folded into "Started".
 */
export function timeline(app: Application): TimelineEvent[] {
  const events: TimelineEvent[] = [{ at: app.createdAt, kind: "created", label: "Started" }];
  for (const e of app.statusLog ?? []) {
    if (e.status === "saved" && Math.abs(e.at - app.createdAt) < 1000) continue;
    events.push({ at: e.at, kind: "status", label: `Marked ${statusLabel(e.status)}`, status: e.status });
  }
  if (app.sent) events.push({ at: app.sent.at, kind: "sent", label: `Packet ${viaLabel(app.sent.via)}` });
  // Sending and marking it applied usually happen together: the send reads first.
  const rank = { created: 0, sent: 1, status: 2 };
  return events.map((e, i) => ({ e, i })).sort((a, b) => a.e.at - b.e.at || rank[a.e.kind] - rank[b.e.kind] || a.i - b.i).map((x) => x.e);
}

/** A short count for the header: "3 active · 1 closed". */
export function summary(apps: Application[]): { active: number; closed: number } {
  const closed = apps.filter((a) => CLOSED.includes(a.status)).length;
  return { active: apps.length - closed, closed };
}

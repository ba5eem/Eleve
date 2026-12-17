import { textOf, type Alts, type Doc } from "../ui/doc.ts";
import type { ReviewNote } from "../ui/scan.ts";

/*
 * Review with Claude, without the network: what is sent, how the reply is
 * read, what each failure says, and how the notes show on the document.
 * Shared by the web and the iPhone app (bundled into its engine.js); each app
 * only makes the request.
 */

export type ReviewKind = "resume" | "letter";

/** The lines Claude sees: the id and text of each, as they are on screen. */
export function reviewLines(doc: Doc): { id: string; where: string; text: string }[] {
  const out: { id: string; where: string; text: string }[] = [];
  for (const [id, text] of Object.entries(doc.singles)) if (text.trim()) out.push({ id, where: id === "skills" ? "Skills" : id === "summary" ? "Summary" : id, text });
  for (const g of doc.groups)
    for (const b of g.bullets)
      if (b.text.trim()) out.push({ id: b.id, where: g.kind === "letter" ? "Paragraph" : [g.title, g.org].filter(Boolean).join(", "), text: b.text });
  return out;
}

export const REVIEW_SYSTEM = `You review a job seeker's resume or cover letter against one job posting, line by line, as an experienced recruiter would.

Mark only the lines worth changing for this posting: vague or weak wording, a missing result, a mismatch with what the posting asks for, or a line in the wrong voice. Leave good lines alone. A short list is better than a long one.

For each line you mark, write a note of one or two plain sentences saying what to change and why. Add a suggested rewrite when you can write a better line. A rewrite must keep to the facts already in that line and the rest of the document: never invent employers, numbers, dates, tools or results. Where a fact is missing, say so in the note instead of making one up.

Reply with JSON only, no other text, in exactly this shape:
{"notes":[{"id":"<line id>","note":"<what to change and why>","suggestion":"<rewritten line, or omit>"}]}
Use only the line ids given. If nothing needs changing, reply {"notes":[]}.`;

export function reviewPrompt(kind: ReviewKind, posting: string, doc: Doc): string {
  const lines = reviewLines(doc)
    .map((l) => `[${l.id}] (${l.where}) ${l.text}`)
    .join("\n");
  return `<posting>\n${posting.trim()}\n</posting>\n\n<${kind === "resume" ? "resume" : "cover_letter"}>\n${lines}\n</${kind === "resume" ? "resume" : "cover_letter"}>\n\nReview this ${kind === "resume" ? "resume" : "cover letter"} for the posting above.`;
}

export class UnreadableReply extends Error {
  constructor() {
    super("Claude's reply couldn't be read. Try again.");
  }
}

/** Read Claude's reply. Keeps notes on known lines only, one per line, trimmed. */
export function parseReview(text: string, ids: Iterable<string>): ReviewNote[] {
  const known = new Set(ids);
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end < start) throw new UnreadableReply();
  let data: unknown;
  try {
    data = JSON.parse(text.slice(start, end + 1));
  } catch {
    throw new UnreadableReply();
  }
  const notes = (data as { notes?: unknown })?.notes;
  if (!Array.isArray(notes)) throw new UnreadableReply();
  const out: ReviewNote[] = [];
  const seen = new Set<string>();
  for (const n of notes) {
    const id = typeof n?.id === "string" ? n.id : "";
    const note = typeof n?.note === "string" ? n.note.trim() : "";
    if (!known.has(id) || seen.has(id) || !note) continue;
    seen.add(id);
    const suggestion = typeof n.suggestion === "string" ? n.suggestion.trim() : "";
    out.push(suggestion ? { id, note, suggestion } : { id, note });
  }
  return out;
}

/** The system prompt, for the iPhone (constants don't cross the bridge). */
export const reviewSystem = () => REVIEW_SYSTEM;

/** Read a reply without throwing: the notes, or what to tell the owner. */
export function readReview(text: string, ids: string[]): { ok: true; notes: ReviewNote[] } | { ok: false; problem: string } {
  try {
    return { ok: true, notes: parseReview(text, ids) };
  } catch (e) {
    return { ok: false, problem: e instanceof UnreadableReply ? e.message : "Claude couldn't review this. Try again." };
  }
}

/** What went wrong talking to Anthropic, in kinds both apps can tell apart. */
export type ProblemKind = "auth" | "permission" | "notFound" | "rateLimit" | "connection" | "server" | "refused" | "declined" | "unreadable" | "noModels" | "noKey" | "other";

/** A message the owner can act on. `status` is the HTTP status, for "refused". */
export function problemMessage(kind: ProblemKind, status?: number): string {
  switch (kind) {
    case "auth":
      return "Anthropic didn't accept this key. Check it in the Anthropic Console and paste it again.";
    case "permission":
      return "This key isn't allowed to use that. Check its workspace in the Anthropic Console.";
    case "notFound":
      return "Anthropic doesn't offer that model to this key any more. Choose another under Sign in.";
    case "rateLimit":
      return "Anthropic says too many requests right now. Wait a minute and try again.";
    case "connection":
      return "Couldn't reach Anthropic. Check your connection and try again.";
    case "server":
      return "Anthropic had a problem. Try again in a minute.";
    case "refused":
      return `Anthropic refused the request${status ? ` (${status})` : ""}. Try again, or choose another model under Sign in.`;
    case "declined":
      return "Claude declined to review this one. Try again, or choose another model under Sign in.";
    case "unreadable":
      return new UnreadableReply().message;
    case "noModels":
      return "Anthropic lists no models for this key.";
    case "noKey":
      return "Paste your API key first.";
    default:
      return "Claude couldn't review this. Try again.";
  }
}

/** The kind of problem for an HTTP status from Anthropic's API. */
export function problemOfStatus(status: number): ProblemKind {
  if (status === 401) return "auth";
  if (status === 403) return "permission";
  if (status === 404) return "notFound";
  if (status === 429) return "rateLimit";
  if (status >= 500) return "server";
  return "refused";
}

/** A review, and the document as Claude read it. */
export interface Reviewed {
  snapshot: Doc;
  notes: ReviewNote[];
}

/** What to say when a review comes back. */
export function reviewedMessage(noun: string, notes: ReviewNote[]): string {
  return notes.length ? `Claude marked ${notes.length} ${notes.length === 1 ? noun : `${noun}s`}. Its wordings are first under Replace.` : "Claude has nothing to change.";
}

/** Claude's suggestion for a line comes first in its Replace list, while the line is as Claude read it. */
export function reviewAlts(alts: Alts, reviewed: Reviewed | null, doc: Doc): Alts {
  if (!reviewed) return alts;
  const out: Alts = { ...alts };
  for (const n of reviewed.notes) {
    if (!n.suggestion || textOf(doc, n.id) !== textOf(reviewed.snapshot, n.id)) continue;
    out[n.id] = [{ id: `claude:${n.id}`, text: n.suggestion, source: "Claude", matches: [], fit: "Suggested by Claude" }, ...(alts[n.id] ?? [])];
  }
  return out;
}

/** Claude's note under each line it marked, while the line is as Claude read it. */
export function reviewLineNotes(reviewed: Reviewed | null, doc: Doc): Record<string, string> {
  const out: Record<string, string> = {};
  if (!reviewed) return out;
  for (const c of reviewed.notes) {
    if (textOf(reviewed.snapshot, c.id) !== textOf(doc, c.id)) continue;
    out[c.id] = `Claude: ${c.note}${c.suggestion ? " Its wording is first under Replace." : ""}`;
  }
  return out;
}

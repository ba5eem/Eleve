"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import type { Resume, SnippetKind } from "@/lib/types";
import type { Keyword } from "@/lib/keywords";
import { useLibrary } from "@/lib/library";
import { KIND_LABEL, rankSnippets } from "@/lib/snippets";
import { startSnippetDrag } from "@/lib/dnd";
import { uid } from "@/lib/resume";
import { TARGET_GROUP } from "@/lib/tailor";
import { addSkill } from "./SkillGroups";
import { Empty, toast } from "./ui";

type Update = (fn: (draft: Resume) => void) => void;

const KINDS: SnippetKind[] = ["summary", "bullet", "headline", "skill"];

/** Apply a library snippet to the resume. Returns a short description of what happened. */
export function applySnippet(update: Update, kind: SnippetKind, text: string, expIndex = 0): string {
  let msg = "";
  update((d) => {
    if (kind === "summary") {
      if (d.basics.summary.trim()) useLibrary.getState().save("summary", d.basics.summary, d.label);
      d.basics.summary = text;
      msg = "Summary replaced (the old one is saved in your library)";
    } else if (kind === "headline") {
      d.basics.headline = text;
      msg = "Headline updated";
    } else if (kind === "bullet") {
      const e = d.experience[expIndex];
      if (!e) {
        msg = "Add a position first";
        return;
      }
      const empty = e.bullets.findIndex((b) => !b.trim());
      if (empty >= 0) e.bullets[empty] = text;
      else e.bullets.push(text);
      msg = `Added to ${e.company || e.role || "position"}`;
    } else {
      let g = d.skills[0];
      if (!g) {
        g = { id: uid(), name: TARGET_GROUP, items: [] };
        d.skills.push(g);
      }
      msg = addSkill(d, g.id, text) ? `Added “${text}” to skills` : `“${text}” is already in your skills`;
    }
  });
  return msg;
}

export function LibraryPanel({ resume: r, update, keywords }: { resume: Resume; update: Update; keywords: Keyword[] }) {
  const { snippets, harvest, markUsed, remove } = useLibrary();
  const [kind, setKind] = useState<SnippetKind>("summary");
  const [query, setQuery] = useState("");
  const [expIndex, setExpIndex] = useState(0);

  const counts = useMemo(() => Object.fromEntries(KINDS.map((k) => [k, snippets.filter((s) => s.kind === k).length])), [snippets]);
  const ranked = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = snippets.filter((s) => s.kind === kind && (!q || `${s.text} ${s.context} ${s.tags.join(" ")}`.toLowerCase().includes(q)));
    return rankSnippets(list, keywords);
  }, [snippets, kind, query, keywords]);

  const inResume = useMemo(() => {
    const all = [r.basics.summary, r.basics.headline, ...r.experience.flatMap((e) => e.bullets), ...r.skills.flatMap((g) => g.items)];
    return new Set(all.map((t) => t.trim().toLowerCase()));
  }, [r]);

  return (
    <div className="space-y-4">
      <div className="card p-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h3 className="section-title">Content library</h3>
            <p className="mt-0.5 text-xs text-muted">
              Write summaries and bullets once and reuse them. {keywords.length ? "Ranked by how well they match this job." : "Paste a job posting to rank them by match."}
            </p>
          </div>
          <div className="flex gap-2">
            <button
              className="btn"
              onClick={() => {
                const n = harvest(r);
                toast(n ? `Saved ${n} new item${n > 1 ? "s" : ""} from this resume` : "Everything in this resume is already saved");
              }}
              title="Save this resume's summary, headline, bullets and skills to the library"
            >
              Save all from resume
            </button>
            <Link href="/library/" className="btn">
              Manage
            </Link>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap gap-1">
          {KINDS.map((k) => (
            <button
              key={k}
              onClick={() => setKind(k)}
              className={`rounded-lg px-2.5 py-1 text-sm font-medium ${kind === k ? "bg-accent-soft text-accent" : "text-muted hover:text-fg"}`}
            >
              {KIND_LABEL[k]} <span className="text-xs opacity-70">{counts[k]}</span>
            </button>
          ))}
        </div>
        <div className="mt-2 flex flex-wrap gap-2">
          <input className="input flex-1" placeholder="Search library…" value={query} onChange={(e) => setQuery(e.target.value)} />
          {kind === "bullet" && r.experience.length > 0 && (
            <select className="input w-auto max-w-56 text-sm" value={expIndex} onChange={(e) => setExpIndex(Number(e.target.value))} aria-label="Add bullets to">
              {r.experience.map((e, i) => (
                <option key={e.id} value={i}>
                  Add to: {e.company || e.role || `Position ${i + 1}`}
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      {!ranked.length ? (
        <Empty>
          {snippets.some((s) => s.kind === kind)
            ? "No matches for that search."
            : `No ${KIND_LABEL[kind].toLowerCase()} saved yet. Use the ☆ buttons in the editor, “Save all from resume”, or add them on the Manage page.`}
        </Empty>
      ) : (
        <ul className="space-y-2">
          {ranked.map(({ snippet: s, hits }) => {
            const used = inResume.has(s.text.trim().toLowerCase());
            return (
              <li
                key={s.id}
                draggable
                onDragStart={(e) => startSnippetDrag(e, { id: s.id, kind: s.kind, text: s.text })}
                className="card group cursor-grab p-3 active:cursor-grabbing"
              >
                <p className={`text-sm leading-relaxed ${s.kind === "skill" ? "font-medium" : ""}`}>{s.text}</p>
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  {keywords.length > 0 && (
                    <span
                      className={`rounded-md px-1.5 py-0.5 text-[11px] font-semibold ${hits.length ? "bg-good-soft text-good" : "bg-surface-2 text-muted"}`}
                      title={hits.length ? `Matches: ${hits.join(", ")}` : "No keywords from this posting"}
                    >
                      {hits.length} match{hits.length === 1 ? "" : "es"}
                    </span>
                  )}
                  {hits.slice(0, 5).map((h) => (
                    <span key={h} className="text-[11px] text-good">
                      {h}
                    </span>
                  ))}
                  {s.context && <span className="truncate text-[11px] text-muted">· {s.context}</span>}
                  <div className="ml-auto flex items-center gap-1">
                    {used ? (
                      <span className="text-xs text-muted">In resume</span>
                    ) : (
                      <button
                        className="btn btn-primary px-2 py-0.5 text-xs"
                        onClick={() => {
                          toast(applySnippet(update, s.kind, s.text, expIndex));
                          markUsed(s.id);
                        }}
                      >
                        {s.kind === "summary" || s.kind === "headline" ? "Use" : "Add"}
                      </button>
                    )}
                    <button
                      className="btn-icon hidden hover:text-bad group-hover:inline-flex"
                      onClick={() => {
                        if (confirm("Delete this from your library?")) remove(s.id);
                      }}
                      aria-label="Delete from library"
                    >
                      ✕
                    </button>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <p className="px-1 text-xs text-muted">Tip: drag a bullet onto any position in the editor to add it there, or a summary onto the summary box to swap it in.</p>
    </div>
  );
}

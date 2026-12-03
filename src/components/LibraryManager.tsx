"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { Snippet, SnippetKind } from "@/lib/types";
import { useLibrary } from "@/lib/library";
import { useResumes } from "@/lib/store";
import { KIND_LABEL } from "@/lib/snippets";
import { saveBlob } from "@/lib/export";
import { AutoTextarea, Empty, toast } from "./ui";

const KINDS: SnippetKind[] = ["summary", "bullet", "headline", "skill"];

const PLACEHOLDER: Record<SnippetKind, string> = {
  summary: "Full-stack engineer with 8 years of experience… (write variants for frontend, backend, DevOps, leadership roles)",
  headline: "Senior Full-Stack Engineer",
  bullet: "Reduced deploy time from 2 days to 30 minutes by building Docker-based CI pipelines.",
  skill: "Kubernetes",
};

export function LibraryManager() {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const { snippets, save, update, remove, harvest, importMany } = useLibrary();
  const resumes = useResumes((s) => s.resumes);
  const [kind, setKind] = useState<SnippetKind | "all">("all");
  const [query, setQuery] = useState("");
  const [draft, setDraft] = useState({ kind: "summary" as SnippetKind, text: "", context: "" });
  const fileRef = useRef<HTMLInputElement>(null);

  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    return snippets
      .filter((s) => (kind === "all" || s.kind === kind) && (!q || `${s.text} ${s.context} ${s.tags.join(" ")}`.toLowerCase().includes(q)))
      .sort((a, b) => b.updatedAt - a.updatedAt);
  }, [snippets, kind, query]);

  if (!mounted) return <p className="text-sm text-muted">Loading…</p>;

  const add = () => {
    const parts = draft.kind === "skill" ? draft.text.split(",") : [draft.text];
    const n = parts.filter((p) => save(draft.kind, p.trim(), draft.context.trim())).length;
    toast(n ? "Saved" : "Already in your library");
    if (n) setDraft((d) => ({ ...d, text: "" }));
  };

  const exportLibrary = () =>
    saveBlob(
      new Blob([JSON.stringify({ app: "eleve", exportedAt: new Date().toISOString(), library: snippets }, null, 2)], { type: "application/json" }),
      `eleve-library-${new Date().toISOString().slice(0, 10)}.json`,
    );

  const onImport = async (files: FileList | null) => {
    if (!files?.length) return;
    let n = 0;
    for (const f of Array.from(files)) {
      try {
        const data = JSON.parse(await f.text());
        n += importMany(Array.isArray(data) ? data : (data.library ?? []));
      } catch {
        toast(`Could not read ${f.name}`);
      }
    }
    toast(`Imported ${n} item${n === 1 ? "" : "s"}`);
    if (fileRef.current) fileRef.current.value = "";
  };

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <section className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Content library</h1>
          <p className="mt-1 max-w-2xl text-sm text-muted">
            Build up summaries, headlines, bullets and skills over time. When you apply for a job, open the Library tab in the editor: it ranks
            everything here against the posting so you can drop the best pieces straight into your resume.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            className="btn"
            onClick={() => {
              const n = resumes.reduce((sum, r) => sum + harvest(r), 0);
              toast(n ? `Saved ${n} item${n > 1 ? "s" : ""} from your resumes` : "Everything is already in your library");
            }}
            title="Save every summary, headline, bullet and skill from all your resume versions"
          >
            Collect from all resumes
          </button>
          <input ref={fileRef} type="file" accept="application/json,.json" hidden multiple onChange={(e) => onImport(e.target.files)} />
          <button className="btn" onClick={() => fileRef.current?.click()}>
            Import
          </button>
          <button className="btn" onClick={exportLibrary} disabled={!snippets.length}>
            Export
          </button>
        </div>
      </section>

      <section className="card p-4">
        <h2 className="section-title mb-3">Add to library</h2>
        <div className="flex flex-wrap gap-1">
          {KINDS.map((k) => (
            <button
              key={k}
              onClick={() => setDraft((d) => ({ ...d, kind: k }))}
              className={`rounded-lg px-2.5 py-1 text-sm font-medium ${draft.kind === k ? "bg-accent-soft text-accent" : "text-muted hover:text-fg"}`}
            >
              {KIND_LABEL[k].replace(/s$/, "")}
            </button>
          ))}
        </div>
        <AutoTextarea
          className="mt-2"
          minRows={draft.kind === "summary" ? 3 : 1}
          value={draft.text}
          onChange={(text) => setDraft((d) => ({ ...d, text }))}
          placeholder={draft.kind === "skill" ? "Kubernetes, Terraform, GraphQL (comma separated)" : PLACEHOLDER[draft.kind]}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) add();
          }}
        />
        <div className="mt-2 flex flex-wrap gap-2">
          <input
            className="input flex-1"
            placeholder="Label (optional): e.g. “DevOps roles”, “Northwind – Senior Engineer”"
            value={draft.context}
            onChange={(e) => setDraft((d) => ({ ...d, context: e.target.value }))}
          />
          <button className="btn btn-primary" onClick={add} disabled={!draft.text.trim()}>
            Save
          </button>
        </div>
      </section>

      <section className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex flex-wrap gap-1">
            {(["all", ...KINDS] as const).map((k) => (
              <button
                key={k}
                onClick={() => setKind(k)}
                className={`rounded-lg px-2.5 py-1 text-sm font-medium ${kind === k ? "bg-accent-soft text-accent" : "text-muted hover:text-fg"}`}
              >
                {k === "all" ? "All" : KIND_LABEL[k]}{" "}
                <span className="text-xs opacity-70">{k === "all" ? snippets.length : snippets.filter((s) => s.kind === k).length}</span>
              </button>
            ))}
          </div>
          <input className="input ml-auto w-full sm:w-64" placeholder="Search…" value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>

        {!list.length ? (
          <Empty>{snippets.length ? "Nothing matches." : "Your library is empty. Add something above or collect from your resumes."}</Empty>
        ) : (
          <ul className="space-y-2">
            {list.map((s) => (
              <SnippetRow key={s.id} snippet={s} onChange={(patch) => update(s.id, patch)} onDelete={() => remove(s.id)} />
            ))}
          </ul>
        )}
        <p className="text-xs text-muted">
          Saved in this browser. Use Export (or “Back up all” on the home page) now and then, and Import to move your library to another device.
        </p>
      </section>
    </div>
  );
}

function SnippetRow({
  snippet: s,
  onChange,
  onDelete,
}: {
  snippet: Snippet;
  onChange: (patch: Partial<Pick<Snippet, "text" | "context" | "kind">>) => void;
  onDelete: () => void;
}) {
  return (
    <li className="card p-3">
      <AutoTextarea className="border-transparent bg-transparent px-1 hover:border-line" value={s.text} onChange={(text) => onChange({ text })} />
      <div className="mt-1 flex flex-wrap items-center gap-2 px-1 text-xs text-muted">
        <select
          className="rounded border border-line bg-surface px-1 py-0.5"
          value={s.kind}
          onChange={(e) => onChange({ kind: e.target.value as SnippetKind })}
          aria-label="Type"
        >
          {KINDS.map((k) => (
            <option key={k} value={k}>
              {KIND_LABEL[k].replace(/s$/, "")}
            </option>
          ))}
        </select>
        <input
          className="min-w-0 flex-1 bg-transparent outline-none placeholder:text-muted/60"
          value={s.context}
          placeholder="Add a label…"
          onChange={(e) => onChange({ context: e.target.value })}
          aria-label="Label"
        />
        {s.usedCount > 0 && <span>Used {s.usedCount}×</span>}
        <button
          className="btn-icon hover:text-bad"
          onClick={() => {
            if (confirm("Delete this from your library?")) onDelete();
          }}
          aria-label="Delete"
        >
          ✕
        </button>
      </div>
    </li>
  );
}

"use client";

import { useState } from "react";
import type { Resume } from "@/lib/types";
import { uid } from "@/lib/resume";
import { containsAny, type Keyword } from "@/lib/keywords";
import { KEYWORD_MIME, SKILL_MIME, hasType, type SkillDragPayload } from "@/lib/dnd";

type Update = (fn: (draft: Resume) => void) => void;

/** Add a skill to a group unless it already exists anywhere in the resume. */
export function addSkill(d: Resume, groupId: string, term: string, at?: number): boolean {
  const t = term.trim();
  if (!t) return false;
  if (d.skills.some((g) => g.items.some((i) => i.toLowerCase() === t.toLowerCase()))) return false;
  const g = d.skills.find((x) => x.id === groupId);
  if (!g) return false;
  g.items.splice(at ?? g.items.length, 0, t);
  return true;
}

export function SkillGroups({ resume: r, update, keywords }: { resume: Resume; update: Update; keywords: Keyword[] }) {
  const [over, setOver] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<Record<string, string>>({});

  const isKeyword = (item: string) => {
    const lower = item.toLowerCase();
    return keywords.some((k) => containsAny(lower, k.aliases));
  };

  const handleDrop = (e: React.DragEvent, groupId: string, at?: number) => {
    e.preventDefault();
    e.stopPropagation();
    setOver(null);
    const kw = e.dataTransfer.getData(KEYWORD_MIME);
    if (kw) {
      update((d) => void addSkill(d, groupId, kw, at));
      return;
    }
    const raw = e.dataTransfer.getData(SKILL_MIME);
    if (!raw) return;
    const src = JSON.parse(raw) as SkillDragPayload;
    update((d) => {
      const from = d.skills.find((g) => g.id === src.groupId);
      const to = d.skills.find((g) => g.id === groupId);
      if (!from || !to) return;
      const [item] = from.items.splice(src.index, 1);
      let index = at ?? to.items.length;
      if (from === to && at !== undefined && src.index < at) index -= 1;
      to.items.splice(index, 0, item);
    });
  };

  const allowDrop = (e: React.DragEvent, groupId: string) => {
    if (hasType(e, KEYWORD_MIME) || hasType(e, SKILL_MIME)) {
      e.preventDefault();
      e.dataTransfer.dropEffect = hasType(e, SKILL_MIME) ? "move" : "copy";
      if (over !== groupId) setOver(groupId);
    }
  };

  const commitDraft = (groupId: string) => {
    const value = drafts[groupId] ?? "";
    const parts = value.split(",").map((s) => s.trim()).filter(Boolean);
    if (parts.length) update((d) => parts.forEach((p) => addSkill(d, groupId, p)));
    setDrafts((s) => ({ ...s, [groupId]: "" }));
  };

  return (
    <div className="space-y-3">
      <p className="text-xs text-muted">Drag skills to reorder or move them between groups. Drop job keywords here to add them.</p>
      {r.skills.map((g, gi) => (
        <div
          key={g.id}
          onDragOver={(e) => allowDrop(e, g.id)}
          onDragLeave={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver(null);
          }}
          onDrop={(e) => handleDrop(e, g.id)}
          className={`rounded-lg border p-3 transition ${over === g.id ? "border-accent bg-accent-soft" : "border-line bg-surface-2/50"}`}
        >
          <div className="mb-2 flex items-center gap-2">
            <input
              className="input max-w-64 py-1 font-medium"
              value={g.name}
              placeholder="Group name"
              onChange={(e) => update((d) => void (d.skills[gi].name = e.target.value))}
              aria-label="Skill group name"
            />
            <div className="ml-auto flex">
              <button className="btn-icon" disabled={gi === 0} onClick={() => update((d) => void d.skills.splice(gi - 1, 0, ...d.skills.splice(gi, 1)))} aria-label="Move group up">
                ↑
              </button>
              <button
                className="btn-icon"
                disabled={gi === r.skills.length - 1}
                onClick={() => update((d) => void d.skills.splice(gi + 1, 0, ...d.skills.splice(gi, 1)))}
                aria-label="Move group down"
              >
                ↓
              </button>
              <button
                className="btn-icon hover:text-bad"
                onClick={() => {
                  if (!g.items.length || confirm(`Delete the "${g.name}" group?`)) update((d) => void d.skills.splice(gi, 1));
                }}
                aria-label="Delete group"
              >
                ✕
              </button>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {g.items.map((item, i) => (
              <span
                key={`${item}-${i}`}
                draggable
                onDragStart={(e) => {
                  e.dataTransfer.setData(SKILL_MIME, JSON.stringify({ groupId: g.id, index: i } satisfies SkillDragPayload));
                  e.dataTransfer.effectAllowed = "move";
                }}
                onDragOver={(e) => allowDrop(e, g.id)}
                onDrop={(e) => handleDrop(e, g.id, i)}
                className={`chip cursor-grab active:cursor-grabbing ${
                  isKeyword(item) ? "border-good/40 bg-good-soft text-good" : "border-line bg-surface text-fg"
                }`}
                title={isKeyword(item) ? "Matches the job posting" : "Drag to reorder"}
              >
                {item}
                <button
                  className="-mr-1 ml-0.5 opacity-50 hover:opacity-100"
                  onClick={() => update((d) => void d.skills[gi].items.splice(i, 1))}
                  aria-label={`Remove ${item}`}
                >
                  ×
                </button>
              </span>
            ))}
            <input
              className="min-w-28 flex-1 bg-transparent px-1 py-0.5 text-xs outline-none placeholder:text-muted"
              placeholder="Add skill, Enter…"
              value={drafts[g.id] ?? ""}
              onChange={(e) => setDrafts((s) => ({ ...s, [g.id]: e.target.value }))}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === ",") {
                  e.preventDefault();
                  commitDraft(g.id);
                } else if (e.key === "Backspace" && !(drafts[g.id] ?? "") && g.items.length) {
                  update((d) => void d.skills[gi].items.pop());
                }
              }}
              onBlur={() => commitDraft(g.id)}
            />
          </div>
        </div>
      ))}
      <button className="btn btn-ghost text-accent" onClick={() => update((d) => void d.skills.push({ id: uid(), name: "New group", items: [] }))}>
        + Add skill group
      </button>
    </div>
  );
}

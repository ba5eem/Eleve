"use client";

import { useEffect, useRef, useState } from "react";
import type { Alternative } from "@/lib/engine/generate";

/**
 * The options under a tapped line: other lines to use instead (best first,
 * with why each ranks where it does), then edit, move and remove.
 */
export function EditPanel({
  id,
  label,
  text,
  choices,
  choiceTitle,
  pickVerb = "Use this",
  onPick,
  onSave,
  keep,
  onUp,
  onDown,
  onRemove,
  onClose,
  startEditing = false,
  multiline = true,
}: {
  id: string;
  label: string;
  text?: string;
  choices: Alternative[];
  choiceTitle: string;
  pickVerb?: string;
  onPick: (alt: Alternative) => void;
  onSave?: (text: string) => void;
  /** Offered with the wording form: also keep the new wording in the library. */
  keep?: { label: string; onKeep: (text: string) => void };
  onUp?: () => void;
  onDown?: () => void;
  onRemove?: () => void;
  onClose: () => void;
  startEditing?: boolean;
  multiline?: boolean;
}) {
  const [editing, setEditing] = useState(startEditing);
  const [draft, setDraft] = useState(text ?? "");
  // The line can change underneath (Undo): start editing from what it says now.
  useEffect(() => {
    if (!editing) setDraft(text ?? "");
  }, [text, editing]);
  const [all, setAll] = useState(false);
  const [keepIt, setKeepIt] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (editing) field.current?.focus();
    else box.current?.querySelector<HTMLButtonElement>("button")?.focus();
  }, [editing]);
  const shown = all ? choices : choices.slice(0, 4);

  return (
    <div
      id={id}
      ref={box}
      role="group"
      aria-label={label}
      className="tint-pop my-2 rounded-[14px] bg-st-match p-3 font-sans text-[14px] text-fg sm:p-4"
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.stopPropagation();
          onClose();
        }
      }}
    >
      {editing && onSave ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (keepIt && keep && draft.trim() && draft.trim() !== (text ?? "").trim()) keep.onKeep(draft.trim());
            onSave(draft);
          }}
        >
          <label className="label-quiet mb-1 block" htmlFor={`${id}-text`}>
            Your wording
          </label>
          <textarea
            id={`${id}-text`}
            ref={field}
            className="input w-full p-3 text-[15px] leading-relaxed"
            rows={multiline ? 3 : 1}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.metaKey || e.ctrlKey || !multiline)) {
                e.preventDefault();
                e.currentTarget.form?.requestSubmit();
              }
            }}
          />
          {keep ? (
            <label className="mt-2 flex items-center gap-2 text-[13px]">
              <input type="checkbox" checked={keepIt} onChange={(e) => setKeepIt(e.target.checked)} className="h-4 w-4 accent-fg" />
              {keep.label}
            </label>
          ) : (
            <p className="mt-1 text-[12px] text-muted">Your own words, for this job only. The library keeps its version.</p>
          )}
          <div className="mt-2 flex flex-wrap gap-2">
            <button type="submit" className="btn btn-primary btn-sm">
              Save wording
            </button>
            <button type="button" className="btn btn-sm" onClick={() => (startEditing ? onClose() : setEditing(false))}>
              Cancel
            </button>
          </div>
        </form>
      ) : (
        <>
          <div className="flex flex-wrap gap-1.5">
            {onSave && (
              <button className="btn btn-sm" onClick={() => setEditing(true)}>
                Edit wording
              </button>
            )}
            {onUp && (
              <button className="btn btn-sm" onClick={onUp}>
                Move up
              </button>
            )}
            {onDown && (
              <button className="btn btn-sm" onClick={onDown}>
                Move down
              </button>
            )}
            {onRemove && (
              <button className="btn btn-sm" onClick={onRemove}>
                Remove
              </button>
            )}
            <button className="btn btn-sm ml-auto bg-transparent" onClick={onClose}>
              Close
            </button>
          </div>
          <h4 className="label-quiet mt-3 mb-1.5">
            {choiceTitle} · {choices.length}
          </h4>
          {choices.length ? (
            <ul className="space-y-1.5">
              {shown.map((c) => (
                <li key={c.id}>
                  <button className="group w-full rounded-[12px] bg-bg/80 px-3 py-2 text-left transition hover:bg-bg" onClick={() => onPick(c)}>
                    <span className="block leading-snug">{c.text}</span>
                    <span className="mt-1 flex items-center gap-2 text-[12px] text-muted">
                      <span aria-hidden className="h-1.5 w-12 overflow-hidden rounded bg-rule">
                        <span className="block h-full bg-fg" style={{ width: `${c.relevance}%` }} />
                      </span>
                      <span className="tabular-nums">{c.relevance}% relevant</span>
                      {c.reasons[0] && <span className="truncate">· {c.reasons.slice(0, 2).join(" · ")}</span>}
                      <span className="ml-auto font-semibold text-fg opacity-0 transition group-hover:opacity-100 group-focus-visible:opacity-100">{pickVerb}</span>
                    </span>
                  </button>
                </li>
              ))}
              {choices.length > shown.length && (
                <li>
                  <button className="link text-[13px]" onClick={() => setAll(true)}>
                    Show {choices.length - shown.length} more
                  </button>
                </li>
              )}
            </ul>
          ) : (
            <p className="text-[13px] text-muted">Nothing else in your library for this spot. Add lines in the library and they&apos;ll show here.</p>
          )}
        </>
      )}
    </div>
  );
}

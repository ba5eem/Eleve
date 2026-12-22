"use client";

import { useEffect, useRef } from "react";
import type { Alternative } from "./doc";

/** Pick another wording from the library. The pick previews in the document; nothing changes until "Use this". */
export function ReplacePanel({
  id,
  alts,
  noun,
  where,
  current,
  pick,
  onPick,
  onConfirm,
  onClose,
}: {
  id: string;
  alts: Alternative[];
  noun: string;
  where: string;
  current: string;
  pick: string | null;
  onPick: (id: string) => void;
  onConfirm: (alt: Alternative) => void;
  onClose: () => void;
}) {
  const chosen = alts.find((a) => a.id === pick) ?? null;
  const ref = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    ref.current?.querySelector<HTMLElement>('[role="radio"]')?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeRef.current();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  // Keep the line being replaced in view, under the top bar and above a phone's sheet.
  useEffect(() => {
    const el = document.querySelector(`[data-item="${CSS.escape(id)}"]`);
    if (!el) return;
    const top = el.getBoundingClientRect().top;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollBy({ top: top - 96, behavior: reduce ? "auto" : "smooth" });
  }, [id]);
  return (
    <div ref={ref} className="replace" role="dialog" aria-modal="false" aria-labelledby="ev-replace-title">
      <div className="replace__head">
        <h2 id="ev-replace-title">Replace this {noun}</h2>
        <button className="btn btn--quiet" onClick={onClose}>
          Close
        </button>
      </div>
      <div className="replace__body">
        <p className="replace__label">{where}</p>
        <div className="replace__current">{current}</div>
        <p className="replace__label">{alts[0]?.fit === "Suggested by Claude" ? "Claude's wording, then your library, closest to this job first" : "From your library, closest to this job first"}</p>
        {alts.length === 0 ? (
          <p className="replace__none">Your library has nothing else for this {noun} yet.</p>
        ) : (
          <div className="alts" role="radiogroup" aria-label="Alternatives">
            {alts.map((a, i) => (
              <button
                key={a.id}
                role="radio"
                aria-checked={pick === a.id}
                tabIndex={pick ? (pick === a.id ? 0 : -1) : i === 0 ? 0 : -1}
                className="alt"
                onClick={() => onPick(a.id)}
                onKeyDown={(e) => {
                  if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                    e.preventDefault();
                    const next = alts[(i + (e.key === "ArrowDown" ? 1 : -1) + alts.length) % alts.length];
                    onPick(next.id);
                    window.requestAnimationFrame(() => ref.current?.querySelector<HTMLElement>(`[data-alt="${CSS.escape(next.id)}"]`)?.focus());
                  }
                }}
                data-alt={a.id}
              >
                <div className="alt__text">{a.text}</div>
                <div className="alt__meta">
                  <span className="src">{a.source}</span>
                  <span className={a.fit === "Strong match" ? "tag tag--in" : "tag tag--out"}>{a.fit}</span>
                  {a.matches.map((m) => (
                    <span key={m} className="tag">
                      {m}
                    </span>
                  ))}
                </div>
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="replace__foot">
        <button className="btn" onClick={onClose}>
          Keep current
        </button>
        <button className="btn btn--primary" disabled={!chosen} onClick={() => chosen && onConfirm(chosen)}>
          Use this {noun}
        </button>
      </div>
    </div>
  );
}

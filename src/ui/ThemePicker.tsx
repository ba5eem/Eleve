"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { safeLocal } from "@/lib/idb-storage";
import { THEMES } from "./themes";

/** The chosen theme, kept in the browser. */
export function useTheme(storageKey: string): [string, (id: string) => void] {
  const [theme, setTheme] = useState("night-shift");
  useEffect(() => {
    const saved = safeLocal()?.getItem(storageKey);
    if (saved && THEMES.some((t) => t.id === saved)) setTheme(saved);
  }, [storageKey]);
  const choose = useCallback(
    (id: string) => {
      setTheme(id);
      try {
        safeLocal()?.setItem(storageKey, id);
      } catch {
        /* private mode: the choice lasts for this visit */
      }
    },
    [storageKey],
  );
  return [theme, choose];
}

/** Colour the browser's own bar like the page under it. */
export function useThemeColor(theme: string) {
  useEffect(() => {
    const app = document.querySelector(`.ev[data-theme="${theme}"]`);
    const paper = app && getComputedStyle(app).getPropertyValue("--color-paper").trim();
    if (paper) document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.setAttribute("content", paper));
  }, [theme]);
}

/** Theme cards, each drawn in its own theme. `sample` is the title shown on every card. */
export function ThemePicker({ theme, onChoose, sample }: { theme: string; onChoose: (id: string) => void; sample: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const onKey = (e: React.KeyboardEvent, i: number) => {
    const step = e.key === "ArrowDown" || e.key === "ArrowRight" ? 1 : e.key === "ArrowUp" || e.key === "ArrowLeft" ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const next = THEMES[(i + step + THEMES.length) % THEMES.length];
    onChoose(next.id);
    ref.current?.querySelector<HTMLElement>(`[data-theme="${next.id}"]`)?.focus();
  };
  return (
    <div ref={ref} className="themes__grid" role="radiogroup" aria-label="Theme">
      {THEMES.map((t, i) => {
        const on = t.id === theme;
        return (
          <button key={t.id} data-theme={t.id} role="radio" aria-checked={on} tabIndex={on ? 0 : -1} className="swatch-card" onClick={() => onChoose(t.id)} onKeyDown={(e) => onKey(e, i)}>
            <span className="swatch-card__strip" aria-hidden="true">
              {Array.from({ length: 9 }, (_, n) => (
                <span key={n} style={{ background: `var(--sw-${n + 1})` }} />
              ))}
            </span>
            <span className="swatch-card__sample" aria-hidden="true">
              <span className="swatch-card__title">{sample}</span>
              <span className="swatch-card__chips">
                <span className="tag tag--in">In your library</span>
                <span className="tag tag--warn">Flagged</span>
                <span className="tag tag--out">Not in library</span>
              </span>
            </span>
            <span className="swatch-card__name">
              {t.name}
              {on && (
                <svg className="swatch-card__check" width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">
                  <circle cx="10" cy="10" r="10" fill="currentColor" />
                  <path d="m5.5 10.2 3 3 6-6.4" fill="none" stroke="var(--color-accent-ink)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              )}
            </span>
            <span className="swatch-card__note">{t.note}</span>
          </button>
        );
      })}
    </div>
  );
}

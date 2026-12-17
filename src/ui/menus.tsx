"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { findBullet, type Alts, type Doc } from "./doc";

/* A line's options: a popover beside the document on wide screens, a sheet on phones. */

export interface MenuEntry {
  action: string;
  label: string;
  hint?: string;
  disabled?: boolean;
  danger?: boolean;
}

/** A run of entries, with an optional heading. Sections are separated by a rule. */
export interface MenuSection {
  label?: string;
  entries: MenuEntry[];
}

/** The options for a line in a document: edit, replace, move, move to another group, remove. */
export function docMenu(doc: Doc, id: string, alts: Alts): MenuSection[] {
  const at = findBullet(doc, id);
  const options = alts[id] ?? [];
  const main: MenuEntry[] = [
    { action: "edit", label: "Edit" },
    { action: "replace", label: options.length ? `Replace from library` : "Nothing in your library to swap in", hint: options.length ? String(options.length) : undefined, disabled: !options.length },
  ];
  if (!at) return [{ entries: main }];
  const last = doc.groups.length - 1;
  const groupLen = doc.groups[at.group].bullets.length;
  main.push(
    { action: "up", label: "Move up", hint: "Alt ↑", disabled: at.group === 0 && at.index === 0 },
    { action: "down", label: "Move down", hint: "Alt ↓", disabled: at.group === last && at.index === groupLen - 1 },
  );
  // Two roles at one employer are told apart by title.
  const shared = (org: string) => doc.groups.filter((g) => g.org === org).length > 1;
  const moveTo = doc.groups.length < 2 ? [] : doc.groups.map((g, i) => ({ action: `to:${i}`, label: g.kind === "role" && shared(g.org) && g.title ? `${g.org}, ${g.title}` : g.org })).filter((_, i) => i !== at.group);
  return [{ entries: main }, ...(moveTo.length ? [{ label: "Move to", entries: moveTo }] : []), { entries: [{ action: "remove", label: "Remove", danger: true }] }];
}

function useMenuKeys(ref: React.RefObject<HTMLElement | null>, onCloseProp: (focus: boolean) => void) {
  const closeRef = useRef(onCloseProp);
  closeRef.current = onCloseProp;
  useEffect(() => {
    const onClose = (focus: boolean) => closeRef.current(focus);
    const root = ref.current;
    if (!root) return;
    const items = () => Array.from(root.querySelectorAll<HTMLElement>('[role="menuitem"]:not([aria-disabled="true"])'));
    items()[0]?.focus();
    const onKey = (e: KeyboardEvent) => {
      const list = items();
      const i = list.indexOf(document.activeElement as HTMLElement);
      if (e.key === "ArrowDown") {
        e.preventDefault();
        list[(i + 1) % list.length]?.focus();
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        list[(i - 1 + list.length) % list.length]?.focus();
      } else if (e.key === "Home") {
        e.preventDefault();
        list[0]?.focus();
      } else if (e.key === "End") {
        e.preventDefault();
        list[list.length - 1]?.focus();
      } else if (e.key === "Escape") {
        e.preventDefault();
        onClose(true);
      } else if (e.key === "Tab") {
        onClose(false);
      }
    };
    const onDown = (e: PointerEvent) => {
      if (!root.contains(e.target as Node) && !(e.target as HTMLElement).closest("[data-item]")) onClose(false);
    };
    root.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    return () => {
      root.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown);
    };
  }, [ref]);
}

function MenuItems({ sections, onAction }: { sections: MenuSection[]; onAction: (a: string) => void }) {
  return (
    <>
      {sections.map((sec, i) => (
        <div key={i} role="group" aria-label={sec.label}>
          {i > 0 && <hr />}
          {sec.label && (
            <div className="menu__label" aria-hidden="true">
              {sec.label}
            </div>
          )}
          {sec.entries.map((m) => (
            <button key={m.action} role="menuitem" className={m.danger ? "danger" : ""} aria-disabled={m.disabled || undefined} tabIndex={-1} onClick={() => !m.disabled && onAction(m.action)}>
              <span>{m.label}</span>
              {m.hint && <kbd>{m.hint}</kbd>}
            </button>
          ))}
        </div>
      ))}
    </>
  );
}

export function ItemMenu({
  id,
  label,
  sections,
  stage,
  onAction,
  onClose,
}: {
  /** The anchor: the element in `stage` with data-item equal to this. */
  id: string;
  /** What the menu is for, read out by screen readers. */
  label: string;
  sections: MenuSection[];
  stage: HTMLElement | null;
  onAction: (a: string) => void;
  onClose: (focus: boolean) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  useLayoutEffect(() => {
    const place = () => {
      const item = stage?.querySelector<HTMLElement>(`[data-item="${id}"]`);
      if (!item || !stage) return;
      const s = stage.getBoundingClientRect();
      const r = item.getBoundingClientRect();
      const menuH = ref.current?.offsetHeight ?? 320;
      const roomRight = window.innerWidth - s.right;
      // In the margin beside the document when there's room, else under the line.
      if (roomRight > 272) {
        // Beside the line, kept inside the window.
        const top = Math.max(72, Math.min(r.top - 6, window.innerHeight - menuH - 12));
        setPos({ top: top - s.top, left: s.width + 12 });
      } else {
        // Under the line when it fits, else above it; a long menu stays inside the window (it scrolls past its max height).
        const below = r.bottom + menuH + 12 < window.innerHeight;
        const top = below ? r.bottom + 6 : Math.max(12, r.top - menuH - 6);
        setPos({ top: top - s.top, left: Math.max(0, Math.min(r.left - s.left + 8, s.width - 256)) });
      }
    };
    place();
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }, [id, stage, sections]);
  useMenuKeys(ref, onClose);
  return (
    <div ref={ref} className="menu" role="menu" aria-label={`Options for: ${label.slice(0, 60)}`} style={pos ? { top: pos.top, left: pos.left } : { visibility: "hidden" }}>
      <MenuItems sections={sections} onAction={onAction} />
    </div>
  );
}

export function ItemSheet({ quote, label, sections, onAction, onClose }: { quote: string; label: string; sections: MenuSection[]; onAction: (a: string) => void; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useMenuKeys(ref, () => onClose());
  return (
    <>
      <div className="scrim" onClick={onClose} />
      <div ref={ref} className="sheet menu-sheet" role="menu" aria-label={label}>
        <div className="sheet__grip" aria-hidden="true" />
        <div className="sheet__quote">{quote}</div>
        <div className="menu" style={{ position: "static", width: "auto", boxShadow: "none", border: 0, padding: 0, animation: "none" }}>
          <MenuItems sections={sections} onAction={onAction} />
        </div>
        <button className="btn btn--block" style={{ marginTop: "var(--space-xs)" }} onClick={onClose}>
          Cancel
        </button>
      </div>
    </>
  );
}

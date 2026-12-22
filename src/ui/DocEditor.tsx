"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { cap, findBullet, moveBullet, textOf, type Alternative, type Alts, type Doc } from "./doc";
import { EditLine } from "./EditLine";
import { docMenu, ItemMenu, ItemSheet } from "./menus";
import { ReplacePanel } from "./ReplacePanel";
import { ScanCard } from "./ScanCard";
import type { DownloadFormat, ReviewNote, ScanResult } from "./scan";
import { editItem, itemAction, replaceItem, scanAnnouncement, type DocKind, type DocOutcome } from "../app-state/documents";
import { reviewAlts, reviewedMessage, reviewLineNotes } from "../app-state/review";

type Mode = { kind: "idle" } | { kind: "menu"; id: string } | { kind: "edit"; id: string } | { kind: "replace"; id: string; pick: string | null };

interface DragState {
  id: string;
  text: string;
  offsetX: number;
  offsetY: number;
  width: number;
}

interface Target {
  group: number;
  index: number;
}

const LONG_PRESS_MS = 420;
const MOUSE_SLOP = 5;
const TOUCH_SLOP = 8;

export function useNarrow(query = "(max-width: 40rem)") {
  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    const m = window.matchMedia(query);
    const read = () => setNarrow(m.matches);
    read();
    m.addEventListener("change", read);
    return () => m.removeEventListener("change", read);
  }, [query]);
  return narrow;
}

export type RenderItem = (id: string, text: string, movable: boolean, bullet: boolean) => React.ReactNode;

export interface DocEditorProps {
  /** Used for element ids: "resume", "letter". */
  id: DocKind;
  initial: Doc;
  alts: Alts;
  /** What one changeable item is called: "line", "paragraph". */
  noun: string;
  /** What the document is called: "resume", "cover letter". */
  what: string;
  title: string;
  /** Label over the current text in the replace panel. */
  currentLabel: string;
  /** Items are paragraphs, not bullets. */
  plain?: boolean;
  scan: (doc: Doc) => ScanResult;
  /** The announcement after a move. */
  movedMessage: (doc: Doc, group: number, index: number, count: number) => string;
  renderBody: (doc: Doc, renderItem: RenderItem) => React.ReactNode;
  /** Download in a format; returns what to tell the user. Without `formats`, only PDF is offered. */
  onDownload: (format: DownloadFormat) => string | Promise<string>;
  /** Formats offered beside PDF, e.g. Word and plain text. */
  formats?: DownloadFormat[];
  /** Owner only: have Claude review the document. Rejects with a message to show. */
  review?: (doc: Doc) => Promise<ReviewNote[]>;
  /** False while the screen is hidden: keyboard shortcuts and open menus stand down. */
  active: boolean;
  onDragging: (d: boolean) => void;
  /** Called after every change and undo, with the new document. */
  onChange?: (doc: Doc) => void;
}

/**
 * A document you change in place: click or long-press an item for its
 * options, edit inline, replace from the library with a preview, drag or
 * use Alt plus arrows to move, undo anything, and scan it.
 */
export function DocEditor({ id: docId, initial, alts: libraryAlts, noun, what, title, currentLabel, plain = false, scan: scanFn, movedMessage, renderBody, onDownload, active, onDragging, onChange, formats, review }: DocEditorProps) {
  const [doc, setDoc] = useState<Doc>(initial);
  const [history, setHistory] = useState<Doc[]>([]);
  const [mode, setMode] = useState<Mode>({ kind: "idle" });
  const [toast, setToast] = useState<{ text: string; undo: boolean } | null>(null);
  const [announce, setAnnounce] = useState("");
  const [drag, setDrag] = useState<DragState | null>(null);
  const [pressing, setPressing] = useState<string | null>(null);
  const [lifted, setLifted] = useState<string | null>(null);
  const [flash, setFlash] = useState<string | null>(null);
  const narrow = useNarrow();
  const [scanning, setScanning] = useState(false);
  const [scan, setScan] = useState<ScanResult | null>(null);
  const [reviewing, setReviewing] = useState(false);
  const [reviewed, setReviewed] = useState<{ snapshot: Doc; notes: ReviewNote[] } | null>(null);
  // Claude's suggestion for a line comes first in its Replace list, while the line is as Claude read it.
  const alts = useMemo((): Alts => reviewAlts(libraryAlts, reviewed, doc), [libraryAlts, reviewed, doc]);
  const activeRef = useRef(active);
  activeRef.current = active;

  const stageRef = useRef<HTMLDivElement>(null);
  const ghostRef = useRef<HTMLDivElement>(null);
  const lineRef = useRef<HTMLDivElement>(null);
  const targetRef = useRef<Target | null>(null);
  const flipRef = useRef<Map<string, number> | null>(null);
  const docRef = useRef(doc);
  docRef.current = doc;
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const shown = useRef(doc);
  useEffect(() => {
    if (shown.current === doc) return;
    shown.current = doc;
    onChangeRef.current?.(doc);
  }, [doc]);

  /* ---- change, undo, FLIP ------------------------------------------ */

  const snapshotRects = () => {
    const m = new Map<string, number>();
    stageRef.current?.querySelectorAll<HTMLElement>("[data-item]").forEach((el) => m.set(el.dataset.item!, el.getBoundingClientRect().top));
    flipRef.current = m;
  };

  useLayoutEffect(() => {
    const before = flipRef.current;
    flipRef.current = null;
    if (!before || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    stageRef.current?.querySelectorAll<HTMLElement>("[data-item]").forEach((el) => {
      const was = before.get(el.dataset.item!);
      if (was === undefined) return;
      const dy = was - el.getBoundingClientRect().top;
      if (Math.abs(dy) < 1) return;
      el.animate([{ transform: `translateY(${dy}px)` }, { transform: "none" }], { duration: 240, easing: "cubic-bezier(0.16, 1, 0.3, 1)" });
    });
  }, [doc]);

  const commit = useCallback((next: Doc, message: string, opts: { undo?: boolean; flash?: string } = {}) => {
    snapshotRects();
    setHistory((h) => [...h.slice(-49), docRef.current]);
    setDoc(next);
    setToast({ text: message, undo: opts.undo ?? true });
    setAnnounce(message);
    if (opts.flash) {
      setFlash(opts.flash);
      window.setTimeout(() => setFlash((f) => (f === opts.flash ? null : f)), 900);
    }
  }, []);

  const historyRef = useRef(history);
  historyRef.current = history;
  const undo = useCallback(() => {
    const h = historyRef.current;
    setMode({ kind: "idle" });
    if (!h.length) return;
    snapshotRects();
    setDoc(h[h.length - 1]);
    setHistory(h.slice(0, -1));
    setToast({ text: "Change undone.", undo: false });
    setAnnounce("Change undone.");
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 6000);
    return () => window.clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!activeRef.current) return;
      const typing = (e.target as HTMLElement)?.tagName === "TEXTAREA";
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z" && !e.shiftKey && !typing) {
        e.preventDefault();
        undo();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [undo]);

  useEffect(() => {
    if (!active) setMode({ kind: "idle" });
  }, [active]);

  const focusItem = (id: string) => window.requestAnimationFrame(() => stageRef.current?.querySelector<HTMLElement>(`[data-item="${CSS.escape(id)}"]`)?.focus());

  const closeMode = (returnFocus = true) => {
    const id = mode.kind === "idle" ? null : mode.id;
    setMode({ kind: "idle" });
    if (returnFocus && id) focusItem(id);
  };

  /* ---- moves ---------------------------------------------------------- */

  const moveTo = (id: string, group: number, index: number) => {
    const from = findBullet(docRef.current, id);
    if (!from) return;
    const sameSpot = from.group === group && from.index === index;
    if (sameSpot) return;
    const g = docRef.current.groups[group];
    const count = g.bullets.filter((b) => b.id !== id).length + 1;
    void g;
    const where = movedMessage(docRef.current, group, index, count);
    commit(moveBullet(docRef.current, id, group, index), where, { flash: id });
  };

  const nudge = (id: string, dir: -1 | 1) => {
    const at = findBullet(docRef.current, id);
    if (!at) return;
    const groups = docRef.current.groups;
    if (dir === -1) {
      if (at.index > 0) return moveTo(id, at.group, at.index - 1);
      if (at.group > 0) return moveTo(id, at.group - 1, groups[at.group - 1].bullets.length);
    } else {
      if (at.index < groups[at.group].bullets.length - 1) return moveTo(id, at.group, at.index + 1);
      if (at.group < groups.length - 1) return moveTo(id, at.group + 1, 0);
    }
  };

  /* ---- pointer gestures: click / long press / drag -------------------- */

  const gesture = useRef<{
    id: string;
    movable: boolean;
    pointerId: number;
    type: string;
    x: number;
    y: number;
    el: HTMLElement;
    timer: number | null;
    lifted: boolean;
    dragging: boolean;
  } | null>(null);
  const pointer = useRef({ x: 0, y: 0 });
  const raf = useRef<number | null>(null);

  // While a lifted line is under the finger, the page must not scroll.
  // After a long press, the browser's follow-up click must not land on the sheet that just opened.
  const suppressClickUntil = useRef(0);
  useEffect(() => {
    const stop = (e: TouchEvent) => {
      if (gesture.current?.lifted && e.cancelable) e.preventDefault();
    };
    const swallow = (e: MouseEvent) => {
      if (performance.now() < suppressClickUntil.current) {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    document.addEventListener("touchmove", stop, { passive: false });
    document.addEventListener("click", swallow, true);
    return () => {
      document.removeEventListener("touchmove", stop);
      document.removeEventListener("click", swallow, true);
    };
  }, []);

  const computeTarget = (x: number, y: number, dragId: string): Target | null => {
    const stage = stageRef.current;
    if (!stage) return null;
    const lists = Array.from(stage.querySelectorAll<HTMLElement>("[data-drop]"));
    let best: { group: number; dist: number; el: HTMLElement } | null = null;
    for (const el of lists) {
      const r = el.getBoundingClientRect();
      const dist = y < r.top ? r.top - y : y > r.bottom ? y - r.bottom : 0;
      if (!best || dist < best.dist) best = { group: Number(el.dataset.drop), dist, el };
    }
    if (!best || best.dist > 80) return null;
    const items = Array.from(best.el.querySelectorAll<HTMLElement>("[data-item]")).filter((el) => el.dataset.item !== dragId);
    let index = 0;
    for (const it of items) {
      const r = it.getBoundingClientRect();
      if (y > r.top + r.height / 2) index++;
    }
    void x;
    return { group: best.group, index };
  };

  const paintTarget = (t: Target | null, dragId: string) => {
    const line = lineRef.current;
    const stage = stageRef.current;
    if (!line || !stage) return;
    if (!t) {
      line.style.opacity = "0";
      return;
    }
    const list = stage.querySelector<HTMLElement>(`[data-drop="${t.group}"]`);
    if (!list) return;
    const items = Array.from(list.querySelectorAll<HTMLElement>("[data-item]")).filter((el) => el.dataset.item !== dragId);
    const lr = list.getBoundingClientRect();
    let y: number;
    if (!items.length) y = lr.top + lr.height / 2;
    else if (t.index === 0) y = items[0].getBoundingClientRect().top - 1;
    else y = items[t.index - 1].getBoundingClientRect().bottom + 1;
    line.style.opacity = "1";
    line.style.width = `${lr.width}px`;
    line.style.transform = `translate3d(${lr.left}px, ${y - 1}px, 0)`;
  };

  const dragFrame = () => {
    const g = gesture.current;
    if (!g?.dragging) return;
    const { x, y } = pointer.current;
    const ghost = ghostRef.current;
    if (ghost && drag) ghost.style.transform = `translate3d(${x - drag.offsetX}px, ${y - drag.offsetY}px, 0)`;
    // Scroll the page when the line is held near the top or bottom edge.
    const edge = 72;
    if (y < edge) window.scrollBy(0, -Math.ceil((edge - y) / 4));
    else if (y > window.innerHeight - edge) window.scrollBy(0, Math.ceil((y - (window.innerHeight - edge)) / 4));
    const t = computeTarget(x, y, g.id);
    targetRef.current = t;
    paintTarget(t, g.id);
    raf.current = window.requestAnimationFrame(dragFrame);
  };

  // Start the frame loop once the ghost exists.
  useEffect(() => {
    if (!drag) return;
    raf.current = window.requestAnimationFrame(dragFrame);
    return () => {
      if (raf.current) window.cancelAnimationFrame(raf.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [drag]);

  const startDrag = (g: NonNullable<typeof gesture.current>) => {
    g.dragging = true;
    const r = g.el.getBoundingClientRect();
    setDrag({ id: g.id, text: textOf(docRef.current, g.id), offsetX: g.x - r.left, offsetY: g.y - r.top, width: r.width });
    setLifted(null);
    setPressing(null);
    setMode({ kind: "idle" });
    onDragging(true);
    navigator.vibrate?.(8);
  };

  const endGesture = (drop: boolean) => {
    const g = gesture.current;
    gesture.current = null;
    window.removeEventListener("pointermove", listeners.move);
    window.removeEventListener("pointerup", listeners.up);
    window.removeEventListener("pointercancel", listeners.cancel);
    if (!g) return;
    if (g.timer) window.clearTimeout(g.timer);
    if (g.lifted) suppressClickUntil.current = performance.now() + 500;
    setPressing(null);
    setLifted(null);
    if (g.dragging) {
      // The mouse's click comes right after the drop; a long press already set a longer pause above.
      if (!g.lifted) suppressClickUntil.current = performance.now() + 50;
      const t = targetRef.current;
      targetRef.current = null;
      setDrag(null);
      onDragging(false);
      if (lineRef.current) lineRef.current.style.opacity = "0";
      if (drop && t) moveTo(g.id, t.group, t.index);
      return;
    }
    if (!drop) return;
    // A click, or a long press released without moving: open the line's options.
    if (g.type === "mouse" || g.lifted) setMode({ kind: "menu", id: g.id });
  };

  function onMove(e: PointerEvent) {
    const g = gesture.current;
    if (!g || e.pointerId !== g.pointerId) return;
    pointer.current = { x: e.clientX, y: e.clientY };
    const dist = Math.hypot(e.clientX - g.x, e.clientY - g.y);
    if (g.dragging) return;
    if (g.type === "mouse") {
      if (g.movable && dist > MOUSE_SLOP) startDrag(g);
      return;
    }
    if (!g.lifted) {
      // Moving before the long press finishes is a scroll: let it go.
      if (dist > TOUCH_SLOP) endGesture(false);
      return;
    }
    if (g.movable && dist > TOUCH_SLOP) startDrag(g);
  }
  function onUp(e: PointerEvent) {
    if (gesture.current && e.pointerId === gesture.current.pointerId) endGesture(true);
  }
  function onCancel(e: PointerEvent) {
    if (gesture.current && e.pointerId === gesture.current.pointerId) endGesture(false);
  }
  // Window listeners that stay the same across renders, so they can be removed.
  const latest = useRef({ onMove, onUp, onCancel });
  latest.current = { onMove, onUp, onCancel };
  const [listeners] = useState(() => ({
    move: (e: PointerEvent) => latest.current.onMove(e),
    up: (e: PointerEvent) => latest.current.onUp(e),
    cancel: (e: PointerEvent) => latest.current.onCancel(e),
  }));

  const onItemPointerDown = (e: React.PointerEvent<HTMLElement>, id: string, movable: boolean) => {
    if (e.button !== 0 || mode.kind === "edit" || gesture.current) return;
    const el = e.currentTarget;
    const g = { id, movable, pointerId: e.pointerId, type: e.pointerType, x: e.clientX, y: e.clientY, el, timer: null as number | null, lifted: false, dragging: false };
    gesture.current = g;
    pointer.current = { x: e.clientX, y: e.clientY };
    if (e.pointerType === "mouse") {
      e.preventDefault(); // no text selection while dragging
    } else {
      setPressing(id);
      g.timer = window.setTimeout(() => {
        g.timer = null;
        g.lifted = true;
        setPressing(null);
        setLifted(id);
        navigator.vibrate?.(10);
      }, LONG_PRESS_MS);
    }
    window.addEventListener("pointermove", listeners.move);
    window.addEventListener("pointerup", listeners.up);
    window.addEventListener("pointercancel", listeners.cancel);
  };

  const onItemKeyDown = (e: React.KeyboardEvent<HTMLElement>, id: string, movable: boolean) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      setMode({ kind: "menu", id });
    } else if (movable && e.altKey && (e.key === "ArrowUp" || e.key === "ArrowDown")) {
      e.preventDefault();
      nudge(id, e.key === "ArrowUp" ? -1 : 1);
      focusItem(id);
    } else if (e.key === "Escape" && mode.kind !== "idle") {
      closeMode();
    }
  };

  /* ---- actions ---------------------------------------------------------- */

  /** Save what a shared rule (app-state/documents.ts) made of a choice, and say it. */
  const applyOutcome = (o: DocOutcome) => {
    if (o.kind === "commit") commit(o.doc, o.message, { flash: o.flash ?? undefined });
  };

  const act = (action: string, id: string) => {
    switch (action) {
      case "edit":
        return setMode({ kind: "edit", id });
      case "replace":
        return setMode({ kind: "replace", id, pick: null });
      case "up":
        setMode({ kind: "idle" });
        nudge(id, -1);
        return focusItem(id);
      case "down":
        setMode({ kind: "idle" });
        nudge(id, 1);
        return focusItem(id);
      case "remove": {
        setMode({ kind: "idle" });
        applyOutcome(itemAction(docId, docRef.current, id, "remove"));
        return focusItem(id);
      }
      default:
        if (action.startsWith("to:")) {
          const group = Number(action.slice(3));
          setMode({ kind: "idle" });
          moveTo(id, group, docRef.current.groups[group].bullets.length);
          focusItem(id);
        }
    }
  };

  const saveEdit = (id: string, text: string) => {
    setMode({ kind: "idle" });
    applyOutcome(editItem(docId, docRef.current, id, text));
    focusItem(id);
  };

  const confirmReplace = (id: string, alt: Alternative) => {
    setMode({ kind: "idle" });
    applyOutcome(replaceItem(docId, docRef.current, id, alt.text, alt.source));
    focusItem(id);
  };

  /* ---- the scan ---------------------------------------------------------- */

  const runScan = () => {
    if (scanning) return;
    setMode({ kind: "idle" });
    setScanning(true);
    setAnnounce("Scanning.");
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.setTimeout(
      () => {
        let result: ScanResult;
        try {
          result = scanFn(docRef.current);
        } catch {
          setScanning(false);
          setToast({ text: "Couldn't scan this. Try again.", undo: false });
          setAnnounce("Couldn't scan this. Try again.");
          return;
        }
        setScan(result);
        setScanning(false);
        setAnnounce(scanAnnouncement(noun, result));
      },
      reduce ? 300 : 1400,
    );
  };

  const jumpTo = (id: string) => {
    const el = stageRef.current?.querySelector<HTMLElement>(`[data-item="${CSS.escape(id)}"]`);
    if (!el) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollIntoView({ block: "center", behavior: reduce ? "auto" : "smooth" });
    el.focus({ preventScroll: true });
    setFlash(id);
    window.setTimeout(() => setFlash((f) => (f === id ? null : f)), 900);
  };

  const flagOf = (id: string, text: string): { notes: string[]; stale: boolean } | null => {
    const f = scan?.flags.find((x) => x.id === id);
    const note = reviewLineNotes(reviewed, docRef.current)[id];
    const claude = note && textOf(docRef.current, id) === text ? [note] : [];
    if ((!f || !scan) && !claude.length) return null;
    return { notes: [...(f && scan ? f.notes : []), ...claude], stale: !!f && !!scan && textOf(scan.snapshot, id) !== text && !claude.length };
  };

  const runReview = () => {
    if (!review || reviewing) return;
    setMode({ kind: "idle" });
    setReviewing(true);
    setAnnounce("Claude is reading it.");
    const snapshot = docRef.current;
    review(snapshot).then(
      (notes) => {
        setReviewing(false);
        setReviewed({ snapshot, notes });
        const text = reviewedMessage(noun, notes);
        setToast({ text, undo: false });
        setAnnounce(text);
      },
      (e: unknown) => {
        setReviewing(false);
        const text = e instanceof Error ? e.message : "Claude couldn't review this. Try again.";
        setToast({ text, undo: false });
        setAnnounce(text);
      },
    );
  };
  const stale = !!scan && JSON.stringify(scan.snapshot) !== JSON.stringify(doc);

  /* ---- render helpers ---------------------------------------------------- */

  const previewText = mode.kind === "replace" && mode.pick ? alts[mode.id]?.find((a) => a.id === mode.pick)?.text : null;

  const renderItem = (id: string, text: string, movable: boolean, bullet: boolean) => {
    const flag = flagOf(id, text);
    if (mode.kind === "edit" && mode.id === id) {
      return <EditLine key={id} id={id} text={text} bullet={bullet} onSave={(t) => saveEdit(id, t)} onCancel={() => closeMode()} />;
    }
    const isPreview = mode.kind === "replace" && mode.id === id && previewText;
    const selected = (mode.kind === "menu" || mode.kind === "replace") && mode.id === id;
    const cls = [
      "item",
      bullet && "item--bullet",
      selected && "is-selected",
      pressing === id && "is-pressing",
      lifted === id && "is-lifted",
      drag?.id === id && "is-ghost",
      isPreview && "is-preview",
      flash === id && "is-flash",
      flag && !flag.stale && "is-flagged",
      plain && "item--para",
    ]
      .filter(Boolean)
      .join(" ");
    return (
      <div
        key={id}
        data-item={id}
        role="button"
        tabIndex={0}
        aria-haspopup="menu"
        aria-expanded={mode.kind === "menu" && mode.id === id}
        aria-describedby={`ev-help-${docId}`}
        className={cls}
        onPointerDown={(e) => onItemPointerDown(e, id, movable)}
        onKeyDown={(e) => onItemKeyDown(e, id, movable)}
        onClick={() => {
          // Screen readers, voice control, switches and a quick tap activate a line with a click. The mouse and a
          // long press already opened the menu when they were let go, and the click after a drag is swallowed.
          if (!gesture.current && mode.kind !== "menu") setMode({ kind: "menu", id });
        }}
        onContextMenu={(e) => {
          e.preventDefault();
          if (!gesture.current) setMode({ kind: "menu", id });
        }}
      >
        {isPreview ? (
          <>
            {previewText}
            <span className="tag tag--in item__preview-tag">Preview</span>
          </>
        ) : (
          text || <span className="item__empty">Nothing here, so it&apos;s left off your {what}. Edit it to write one.</span>
        )}
        {flag && !isPreview && <span className={`item__note${flag.stale ? " is-stale" : ""}`}>{flag.stale ? "Changed since the scan. Re-scan to check it." : flag.notes.join(" ")}</span>}
      </div>
    );
  };

  const menuId = mode.kind === "menu" ? mode.id : null;
  const menuSections = useMemo(() => (menuId ? docMenu(doc, menuId, alts) : []), [doc, menuId, alts]);
  const [shift, setShift] = useState(0);
  useLayoutEffect(() => {
    if (mode.kind !== "replace") return setShift(0);
    const place = () => {
      const stage = stageRef.current;
      if (!stage || window.innerWidth < 960) return setShift(0);
      const r = stage.getBoundingClientRect();
      const panelLeft = window.innerWidth - 24 - 400 - 24;
      const right = r.right + shift;
      setShift(Math.max(0, Math.min(right - panelLeft, r.left + shift - 16)));
    };
    place();
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode.kind]);
  const replaceId = mode.kind === "replace" ? mode.id : null;

  return (
    <div className="desk">
      <div className="container">
        <div className="desk__head">
          <h1>{title}</h1>
          <p>
            <span className="hint-mouse">Click any {noun} to change it, or drag it somewhere new.</span>
            <span className="hint-touch">Tap any {noun} to change it, or press and hold to move it.</span>
          </p>
        </div>
        <ScanCard noun={noun} what={what} scanning={scanning} result={scan} stale={stale} doc={doc} onRun={runScan} onJump={jumpTo} formats={formats} review={review ? { busy: reviewing, onRun: runReview } : undefined} onDownload={(f) => void Promise.resolve(onDownload(f)).then((text) => text && setToast({ text, undo: false }), () => setToast({ text: "That download didn't work. Try again, or another format.", undo: false }))} />
        <p id={`ev-help-${docId}`} className="visually-hidden">
          Press Enter for options. Alt plus arrow keys moves the {noun}.
        </p>
        <div className="stage" ref={stageRef} style={shift ? { transform: `translateX(${-shift}px)` } : undefined}>
          {renderBody(doc, renderItem)}

          {menuId && !narrow && (
            <ItemMenu id={menuId} label={textOf(doc, menuId)} sections={menuSections} stage={stageRef.current} onAction={(a) => act(a, menuId)} onClose={(focus) => closeMode(focus)} />
          )}
        </div>
      </div>

      {menuId && narrow && <ItemSheet quote={textOf(doc, menuId)} label={`${cap(noun)} options`} sections={menuSections} onAction={(a) => act(a, menuId)} onClose={() => closeMode()} />}

      {replaceId && mode.kind === "replace" && (
        <ReplacePanel
          id={replaceId}
          alts={alts[replaceId] ?? []}
          noun={noun}
          where={currentLabel}
          current={textOf(doc, replaceId)}
          pick={mode.pick}
          onPick={(pick) => setMode({ kind: "replace", id: replaceId, pick })}
          onConfirm={(alt) => confirmReplace(replaceId, alt)}
          onClose={() => closeMode()}
        />
      )}

      {drag && (
        <div
          ref={ghostRef}
          className={`drag-ghost${plain ? " drag-ghost--plain" : ""}`}
          style={{ width: drag.width, transform: `translate3d(${pointer.current.x - drag.offsetX}px, ${pointer.current.y - drag.offsetY}px, 0)` }}
          aria-hidden="true"
        >
          {drag.text}
        </div>
      )}
      <div ref={lineRef} className="drop-line" style={{ opacity: 0 }} aria-hidden="true" />

      {toast && (
        <div className="toast" role="status">
          <span>{toast.text}</span>
          {toast.undo && history.length > 0 && (
            <button className="btn" onClick={undo}>
              Undo
            </button>
          )}
        </div>
      )}
      <div className="visually-hidden" aria-live="polite">
        {announce}
      </div>
    </div>
  );
}

/** A list that lines can be dragged into. `group` is the group's index in the document. */
export function BulletList({ group, empty, children }: { group: number; empty: boolean; children: React.ReactNode }) {
  return <div data-drop={group}>{empty ? <div className="doc__empty">No lines here. Drag one in, or this role shows as a title only.</div> : children}</div>;
}

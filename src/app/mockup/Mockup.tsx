"use client";

import { Fragment, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  ALTERNATIVES,
  EDUCATION,
  GROUPS,
  OPPORTUNITY,
  PERSON,
  SKILLS,
  SUMMARY,
  type Alternative,
  type Coverage,
  type Group,
} from "./data";

/* ------------------------------------------------------------------ */
/* Document model                                                      */
/* ------------------------------------------------------------------ */

interface Doc {
  summary: string;
  skills: string;
  groups: Group[];
}

const INITIAL: Doc = { summary: SUMMARY.text, skills: SKILLS.text, groups: GROUPS };

type Loc = { group: number; index: number };

function findBullet(doc: Doc, id: string): Loc | null {
  for (let g = 0; g < doc.groups.length; g++) {
    const i = doc.groups[g].bullets.findIndex((b) => b.id === id);
    if (i >= 0) return { group: g, index: i };
  }
  return null;
}

function textOf(doc: Doc, id: string): string {
  if (id === "summary") return doc.summary;
  if (id === "skills") return doc.skills;
  const at = findBullet(doc, id);
  return at ? doc.groups[at.group].bullets[at.index].text : "";
}

function setText(doc: Doc, id: string, text: string): Doc {
  if (id === "summary") return { ...doc, summary: text };
  if (id === "skills") return { ...doc, skills: text };
  return {
    ...doc,
    groups: doc.groups.map((g) => ({ ...g, bullets: g.bullets.map((b) => (b.id === id ? { ...b, text } : b)) })),
  };
}

function removeBullet(doc: Doc, id: string): Doc {
  return { ...doc, groups: doc.groups.map((g) => ({ ...g, bullets: g.bullets.filter((b) => b.id !== id) })) };
}

/** Move a bullet to `index` in group `to`, where `index` counts the group's bullets without the moved one. */
function moveBullet(doc: Doc, id: string, to: number, index: number): Doc {
  const at = findBullet(doc, id);
  if (!at) return doc;
  const bullet = doc.groups[at.group].bullets[at.index];
  const groups = doc.groups.map((g) => ({ ...g, bullets: g.bullets.filter((b) => b.id !== id) }));
  const list = groups[to].bullets;
  groups[to] = { ...groups[to], bullets: [...list.slice(0, index), bullet, ...list.slice(index)] };
  return { ...doc, groups };
}

const groupName = (g: Group) => (g.kind === "project" ? g.org : g.org);

/* ------------------------------------------------------------------ */
/* Shell                                                               */
/* ------------------------------------------------------------------ */

type Screen = "opportunity" | "resume";

function useScreen(): [Screen, (s: Screen) => void] {
  const [screen, setScreen] = useState<Screen>("opportunity");
  useEffect(() => {
    const read = () => setScreen(location.hash === "#resume" ? "resume" : "opportunity");
    read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, []);
  const go = useCallback((s: Screen) => {
    location.hash = s === "resume" ? "resume" : "";
    window.scrollTo({ top: 0 });
  }, []);
  return [screen, go];
}

export function Mockup() {
  const [screen, go] = useScreen();
  const [dragging, setDragging] = useState(false);
  return (
    <div data-theme="ink" className={`mk${dragging ? " is-dragging" : ""}`}>
      <header className="bar">
        <div className="container bar__in">
          <a className="wordmark" href="#" onClick={(e) => (e.preventDefault(), go("opportunity"))}>
            Elevé
          </a>
          <nav className="steps" aria-label="Steps">
            <a href="#" aria-current={screen === "opportunity" ? "page" : undefined} onClick={(e) => (e.preventDefault(), go("opportunity"))}>
              Opportunity
            </a>
            <a href="#resume" aria-current={screen === "resume" ? "page" : undefined} onClick={(e) => (e.preventDefault(), go("resume"))}>
              Resume
            </a>
          </nav>
          <div className="bar__end">
            <span className="tag tag--out bar__note">Mockup with sample data</span>
          </div>
        </div>
      </header>
      <main>{screen === "opportunity" ? <OpportunityScreen onContinue={() => go("resume")} /> : <ResumeScreen onDragging={setDragging} />}</main>
      <footer className="container foot">
        Designed and built by <a href="https://cyclebyte.dev">cyclebyte</a>
      </footer>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Screen 1: the opportunity                                           */
/* ------------------------------------------------------------------ */

const COVERAGE: Record<Coverage, { label: string; cls: string }> = {
  covered: { label: "In your library", cls: "tag tag--in" },
  partly: { label: "Partly", cls: "tag tag--out" },
  gap: { label: "Not in your library", cls: "tag tag--out" },
};

/** Highlight the posting's key terms in a line of text. */
function Highlight({ text }: { text: string }) {
  const re = useMemo(() => new RegExp(`(${OPPORTUNITY.keyTerms.map((t) => t.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&")).join("|")})`, "g"), []);
  const parts = text.split(re);
  return (
    <>
      {parts.map((p, i) =>
        OPPORTUNITY.keyTerms.includes(p) ? (
          <span key={i} className="term">
            {p}
          </span>
        ) : (
          <Fragment key={i}>{p}</Fragment>
        ),
      )}
    </>
  );
}

function OpportunityScreen({ onContinue }: { onContinue: () => void }) {
  const o = OPPORTUNITY;
  const all = [...o.required, ...o.preferred];
  const covered = all.filter((r) => r.coverage === "covered").length;
  const partly = all.filter((r) => r.coverage === "partly").length;
  const gaps = all.filter((r) => r.coverage === "gap");
  return (
    <div className="container opp">
      <article className="opp__main">
        <p className="opp__company">{o.company}</p>
        <h1>{o.title}</h1>
        <dl className="facts">
          {[
            ["Location", o.location],
            ["Pay", o.pay],
            ["Type", o.type],
            ["Posted", o.posted.replace("Posted ", "")],
          ].map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
        <section>
          <h2>About the role</h2>
          <p className="opp__lead">{o.about}</p>
        </section>
        <section>
          <h2>What you&apos;ll do</h2>
          <ul className="list-dot">
            {o.doing.map((d) => (
              <li key={d}>
                <Highlight text={d} />
              </li>
            ))}
          </ul>
        </section>
        <section>
          <h2>What they&apos;re looking for</h2>
          <ul className="reqs">
            {o.required.map((r) => (
              <li key={r.text}>
                <span>
                  <Highlight text={r.text} />
                </span>
                <span className={COVERAGE[r.coverage].cls}>{COVERAGE[r.coverage].label}</span>
              </li>
            ))}
          </ul>
        </section>
        <section>
          <h2>Nice to have</h2>
          <ul className="reqs">
            {o.preferred.map((r) => (
              <li key={r.text}>
                <span>
                  <Highlight text={r.text} />
                </span>
                <span className={COVERAGE[r.coverage].cls}>{COVERAGE[r.coverage].label}</span>
              </li>
            ))}
          </ul>
        </section>
      </article>
      <aside className="read" aria-label="What Elevé found">
        <h2>Your resume is ready</h2>
        <p className="read__figure num">
          {covered} <span>of {all.length} asks backed by your library</span>
        </p>
        <ul className="read__rows">
          <li>
            <span>Backed by your experience</span>
            <span className="num">{covered}</span>
          </li>
          <li>
            <span>Partly backed</span>
            <span className="num">{partly}</span>
          </li>
          <li>
            <span>Not in your library</span>
            <span className="num">{gaps.length}</span>
          </li>
        </ul>
        <p>Elevé chose 13 lines from your library and put the closest matches first. Nothing was invented.</p>
        <div style={{ marginTop: "var(--space-lg)" }}>
          <button className="btn btn--primary btn--lg btn--block" onClick={onContinue}>
            View your resume
          </button>
        </div>
      </aside>
      <div className="mobile-go">
        <button className="btn btn--primary btn--lg btn--block" onClick={onContinue}>
          View your resume
        </button>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Screen 2: the resume                                                */
/* ------------------------------------------------------------------ */

type Mode =
  | { kind: "idle" }
  | { kind: "menu"; id: string }
  | { kind: "edit"; id: string }
  | { kind: "replace"; id: string; pick: string | null };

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

function useNarrow(query = "(max-width: 40rem)") {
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

function ResumeScreen({ onDragging }: { onDragging: (d: boolean) => void }) {
  const [doc, setDoc] = useState<Doc>(INITIAL);
  const [history, setHistory] = useState<Doc[]>([]);
  const [mode, setMode] = useState<Mode>({ kind: "idle" });
  const [toast, setToast] = useState<{ text: string; undo: boolean } | null>(null);
  const [announce, setAnnounce] = useState("");
  const [drag, setDrag] = useState<DragState | null>(null);
  const [pressing, setPressing] = useState<string | null>(null);
  const [lifted, setLifted] = useState<string | null>(null);
  const [flash, setFlash] = useState<string | null>(null);
  const narrow = useNarrow();

  const stageRef = useRef<HTMLDivElement>(null);
  const ghostRef = useRef<HTMLDivElement>(null);
  const lineRef = useRef<HTMLDivElement>(null);
  const targetRef = useRef<Target | null>(null);
  const flipRef = useRef<Map<string, number> | null>(null);
  const docRef = useRef(doc);
  docRef.current = doc;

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
      const typing = (e.target as HTMLElement)?.tagName === "TEXTAREA";
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z" && !e.shiftKey && !typing) {
        e.preventDefault();
        undo();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [undo]);

  const focusItem = (id: string) => window.requestAnimationFrame(() => stageRef.current?.querySelector<HTMLElement>(`[data-item="${id}"]`)?.focus());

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
    commit(moveBullet(docRef.current, id, group, index), `Moved to ${groupName(g)}, line ${index + 1} of ${count}.`, { flash: id });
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

  const act = (action: string, id: string) => {
    const at = findBullet(docRef.current, id);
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
        if (!at) return;
        setMode({ kind: "idle" });
        commit(removeBullet(docRef.current, id), "Line removed.");
        return;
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
    const clean = text.replace(/\s+/g, " ").trim();
    setMode({ kind: "idle" });
    if (clean && clean !== textOf(docRef.current, id)) commit(setText(docRef.current, id, clean), "Line edited.", { flash: id });
    focusItem(id);
  };

  const confirmReplace = (id: string, alt: Alternative) => {
    setMode({ kind: "idle" });
    commit(setText(docRef.current, id, alt.text), "Line replaced from your library.", { flash: id });
    focusItem(id);
  };

  /* ---- render helpers ---------------------------------------------------- */

  const previewText = mode.kind === "replace" && mode.pick ? ALTERNATIVES[mode.id]?.find((a) => a.id === mode.pick)?.text : null;

  const renderItem = (id: string, text: string, movable: boolean, bullet: boolean) => {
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
        aria-describedby="mk-item-help"
        className={cls}
        onPointerDown={(e) => onItemPointerDown(e, id, movable)}
        onKeyDown={(e) => onItemKeyDown(e, id, movable)}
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
          text
        )}
      </div>
    );
  };

  const menuId = mode.kind === "menu" ? mode.id : null;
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
          <div>
            <h1>Your resume for {OPPORTUNITY.company}</h1>
            <p>
              <span className="hint-mouse">Click any line to change it, or drag it somewhere new.</span>
              <span className="hint-touch">Press and hold any line to change it or move it.</span>
            </p>
          </div>
          <button className="btn btn--primary" onClick={() => setToast({ text: "Download comes in a later milestone. This is a mockup.", undo: false })}>
            Download PDF
          </button>
        </div>
        <p id="mk-item-help" className="visually-hidden">
          Press Enter for options. Alt plus arrow keys moves the line.
        </p>
        <div className="stage" ref={stageRef} style={shift ? { transform: `translateX(${-shift}px)` } : undefined}>
          <article className="doc" aria-label="Resume">
            <div className="doc__name">{PERSON.name}</div>
            <div className="doc__headline">{PERSON.headline}</div>
            <div className="doc__contact">
              {PERSON.contact.map((c) => (
                <span key={c}>{c}</span>
              ))}
            </div>

            <section className="doc__section">
              <h2>Summary</h2>
              {renderItem("summary", doc.summary, false, false)}
            </section>

            <section className="doc__section">
              <h2>Experience</h2>
              {doc.groups.map((g, gi) =>
                g.kind === "role" ? (
                  <div className="doc__group" key={g.id}>
                    <div className="doc__role">
                      <strong>{g.title}</strong>
                      <span>{g.dates}</span>
                    </div>
                    <div className="doc__org">
                      {g.org}
                      {g.location ? `, ${g.location}` : ""}
                    </div>
                    <BulletList group={gi} empty={g.bullets.length === 0}>
                      {g.bullets.map((b) => renderItem(b.id, b.text, true, true))}
                    </BulletList>
                  </div>
                ) : null,
              )}
            </section>

            <section className="doc__section">
              <h2>Projects</h2>
              {doc.groups.map((g, gi) =>
                g.kind === "project" ? (
                  <div className="doc__group" key={g.id}>
                    <div className="doc__role">
                      <strong>
                        {g.org}, {g.title.toLowerCase()}
                      </strong>
                      <span>{g.dates}</span>
                    </div>
                    <BulletList group={gi} empty={g.bullets.length === 0}>
                      {g.bullets.map((b) => renderItem(b.id, b.text, true, true))}
                    </BulletList>
                  </div>
                ) : null,
              )}
            </section>

            <section className="doc__section">
              <h2>Skills</h2>
              {renderItem("skills", doc.skills, false, false)}
            </section>

            <section className="doc__section">
              <h2>Education</h2>
              <div className="doc__edu">
                <span style={{ color: "var(--color-ink)" }}>
                  {EDUCATION.degree}, {EDUCATION.school}
                </span>
                <span>{EDUCATION.year}</span>
              </div>
            </section>
          </article>

          {menuId && !narrow && (
            <ItemMenu
              id={menuId}
              doc={doc}
              stage={stageRef.current}
              onAction={(a) => act(a, menuId)}
              onClose={(focus) => closeMode(focus)}
            />
          )}
        </div>
      </div>

      {menuId && narrow && <ItemSheet id={menuId} doc={doc} onAction={(a) => act(a, menuId)} onClose={() => closeMode()} />}

      {replaceId && mode.kind === "replace" && (
        <ReplacePanel
          id={replaceId}
          current={textOf(doc, replaceId)}
          pick={mode.pick}
          onPick={(pick) => setMode({ kind: "replace", id: replaceId, pick })}
          onConfirm={(alt) => confirmReplace(replaceId, alt)}
          onClose={() => closeMode()}
        />
      )}

      {drag && (
        <div ref={ghostRef} className="drag-ghost" style={{ width: drag.width, transform: `translate3d(${pointer.current.x - drag.offsetX}px, ${pointer.current.y - drag.offsetY}px, 0)` }} aria-hidden="true">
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

function BulletList({ group, empty, children }: { group: number; empty: boolean; children: React.ReactNode }) {
  return (
    <div data-drop={group}>
      {empty ? <div className="doc__empty">No lines here. Drag one in, or this role shows as a title only.</div> : children}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Menu, sheet, edit, replace                                          */
/* ------------------------------------------------------------------ */

interface MenuEntry {
  action: string;
  label: string;
  hint?: string;
  disabled?: boolean;
}

function menuEntries(doc: Doc, id: string): { main: MenuEntry[]; moveTo: MenuEntry[]; remove: MenuEntry | null } {
  const at = findBullet(doc, id);
  const alts = ALTERNATIVES[id] ?? [];
  const main: MenuEntry[] = [
    { action: "edit", label: "Edit" },
    { action: "replace", label: alts.length ? `Replace from library` : "No other lines to swap in", hint: alts.length ? String(alts.length) : undefined, disabled: !alts.length },
  ];
  if (!at) return { main, moveTo: [], remove: null };
  const last = doc.groups.length - 1;
  const groupLen = doc.groups[at.group].bullets.length;
  main.push(
    { action: "up", label: "Move up", hint: "Alt ↑", disabled: at.group === 0 && at.index === 0 },
    { action: "down", label: "Move down", hint: "Alt ↓", disabled: at.group === last && at.index === groupLen - 1 },
  );
  const moveTo = doc.groups.map((g, i) => ({ action: `to:${i}`, label: g.org })).filter((_, i) => i !== at.group);
  return { main, moveTo, remove: { action: "remove", label: "Remove" } };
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

function MenuItems({ doc, id, onAction }: { doc: Doc; id: string; onAction: (a: string) => void }) {
  const { main, moveTo, remove } = menuEntries(doc, id);
  const btn = (m: MenuEntry, cls = "") => (
    <button key={m.action} role="menuitem" className={cls} aria-disabled={m.disabled || undefined} tabIndex={-1} onClick={() => !m.disabled && onAction(m.action)}>
      <span>{m.label}</span>
      {m.hint && <kbd>{m.hint}</kbd>}
    </button>
  );
  return (
    <>
      {main.map((m) => btn(m))}
      {moveTo.length > 0 && (
        <>
          <hr />
          <div className="menu__label" aria-hidden="true">
            Move to
          </div>
          {moveTo.map((m) => btn({ ...m, label: m.label }))}
        </>
      )}
      {remove && (
        <>
          <hr />
          {btn(remove, "danger")}
        </>
      )}
    </>
  );
}

function ItemMenu({ id, doc, stage, onAction, onClose }: { id: string; doc: Doc; stage: HTMLElement | null; onAction: (a: string) => void; onClose: (focus: boolean) => void }) {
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
        const below = r.bottom + menuH + 12 < window.innerHeight;
        setPos({ top: below ? r.bottom - s.top + 6 : r.top - s.top - menuH - 6, left: Math.max(0, Math.min(r.left - s.left + 8, s.width - 256)) });
      }
    };
    place();
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }, [id, stage, doc]);
  useMenuKeys(ref, onClose);
  const text = textOf(doc, id);
  return (
    <div ref={ref} className="menu" role="menu" aria-label={`Options for: ${text.slice(0, 60)}`} style={pos ? { top: pos.top, left: pos.left } : { visibility: "hidden" }}>
      <MenuItems doc={doc} id={id} onAction={onAction} />
    </div>
  );
}

function ItemSheet({ id, doc, onAction, onClose }: { id: string; doc: Doc; onAction: (a: string) => void; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useMenuKeys(ref, () => onClose());
  return (
    <>
      <div className="scrim" onClick={onClose} />
      <div ref={ref} className="sheet menu-sheet" role="menu" aria-label="Line options">
        <div className="sheet__grip" aria-hidden="true" />
        <div className="sheet__quote">{textOf(doc, id)}</div>
        <div className="menu" style={{ position: "static", width: "auto", boxShadow: "none", border: 0, padding: 0, animation: "none" }}>
          <MenuItems doc={doc} id={id} onAction={onAction} />
        </div>
        <button className="btn btn--block" style={{ marginTop: 8 }} onClick={onClose}>
          Cancel
        </button>
      </div>
    </>
  );
}

function EditLine({ id, text, bullet, onSave, onCancel }: { id: string; text: string; bullet: boolean; onSave: (t: string) => void; onCancel: () => void }) {
  const [value, setValue] = useState(text);
  const ref = useRef<HTMLTextAreaElement>(null);
  const fit = () => {
    const el = ref.current;
    if (!el || CSS.supports("field-sizing", "content")) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  };
  useLayoutEffect(() => {
    fit();
    const el = ref.current;
    if (el) {
      el.focus();
      el.setSelectionRange(el.value.length, el.value.length);
    }
  }, []);
  return (
    <div className={`edit${bullet ? " edit--bullet" : ""}`} data-item={id}>
      <textarea
        ref={ref}
        value={value}
        aria-label="Edit this line"
        onChange={(e) => {
          setValue(e.target.value);
          fit();
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            onSave(value);
          } else if (e.key === "Escape") {
            e.preventDefault();
            onCancel();
          }
        }}
      />
      <div className="edit__bar">
        <button className="btn btn--primary" onClick={() => onSave(value)}>
          Save
        </button>
        <button className="btn btn--quiet" onClick={onCancel}>
          Cancel
        </button>
        <small>Enter saves, Esc cancels</small>
      </div>
    </div>
  );
}

function ReplacePanel({
  id,
  current,
  pick,
  onPick,
  onConfirm,
  onClose,
}: {
  id: string;
  current: string;
  pick: string | null;
  onPick: (id: string) => void;
  onConfirm: (alt: Alternative) => void;
  onClose: () => void;
}) {
  const alts = ALTERNATIVES[id] ?? [];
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
    const el = document.querySelector(`[data-item="${id}"]`);
    if (!el) return;
    const top = el.getBoundingClientRect().top;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollBy({ top: top - 96, behavior: reduce ? "auto" : "smooth" });
  }, [id]);
  return (
    <div ref={ref} className="replace" role="dialog" aria-modal="false" aria-labelledby="mk-replace-title">
      <div className="replace__head">
        <h2 id="mk-replace-title">Replace this line</h2>
        <button className="btn btn--quiet" onClick={onClose}>
          Close
        </button>
      </div>
      <div className="replace__body">
        <p className="replace__label">On your resume now</p>
        <div className="replace__current">{current}</div>
        <p className="replace__label">From your library, closest to this job first</p>
        {alts.length === 0 ? (
          <p className="replace__none">Your library has no other lines for this role yet.</p>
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
                    window.requestAnimationFrame(() => ref.current?.querySelector<HTMLElement>(`[data-alt="${next.id}"]`)?.focus());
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
          Use this line
        </button>
      </div>
    </div>
  );
}

"use client";

import { Fragment, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  ALTERNATIVES,
  EDUCATION,
  GROUPS,
  LETTER,
  LETTER_ALTERNATIVES,
  OPPORTUNITY,
  PERSON,
  SCAN_TERMS,
  SKILLS,
  SUMMARY,
  THEMES,
  type Alternative,
  type Coverage,
  type Group,
} from "./data";

/* ------------------------------------------------------------------ */
/* Document model: the resume and the letter share it                  */
/* ------------------------------------------------------------------ */

/** Lines that stay in place (summary, skills) and groups of lines that can move. */
interface Doc {
  singles: Record<string, string>;
  groups: Group[];
}

type Kind = "resume" | "letter";
type Alts = Record<string, Alternative[]>;

const INITIAL: Record<Kind, Doc> = {
  resume: { singles: { summary: SUMMARY.text, skills: SKILLS.text }, groups: GROUPS },
  letter: { singles: {}, groups: [{ id: "letter", kind: "letter", title: "", org: "Letter", dates: "", bullets: LETTER.paragraphs }] },
};
const ALTS: Record<Kind, Alts> = { resume: ALTERNATIVES, letter: LETTER_ALTERNATIVES };
const NOUN: Record<Kind, string> = { resume: "line", letter: "paragraph" };
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

type Loc = { group: number; index: number };

function findBullet(doc: Doc, id: string): Loc | null {
  for (let g = 0; g < doc.groups.length; g++) {
    const i = doc.groups[g].bullets.findIndex((b) => b.id === id);
    if (i >= 0) return { group: g, index: i };
  }
  return null;
}

function textOf(doc: Doc, id: string): string {
  if (id in doc.singles) return doc.singles[id];
  const at = findBullet(doc, id);
  return at ? doc.groups[at.group].bullets[at.index].text : "";
}

function setText(doc: Doc, id: string, text: string): Doc {
  if (id in doc.singles) return { ...doc, singles: { ...doc.singles, [id]: text } };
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

/* ------------------------------------------------------------------ */
/* The simulated ATS scan. Deterministic rules on the current text;    */
/* the real scan comes from the engine in a later milestone.           */
/* ------------------------------------------------------------------ */

type CheckStatus = "pass" | "warn" | "fail";
interface Check {
  label: string;
  status: CheckStatus;
  detail: string;
}
interface ScanResult {
  score: number;
  /** Notes per flagged line, by line id, in document order. */
  flags: { id: string; notes: string[] }[];
  checks: Check[];
  /** The document as it was scanned, to tell when a line changed since. */
  snapshot: Doc;
}

const WEAK_VERB = /^(helped|worked|responsible|assisted|participated|involved)\b/i;
const hasTerm = (text: string, term: string) => text.toLowerCase().includes(term.toLowerCase());

function scanDoc(kind: Kind, doc: Doc): ScanResult {
  const flags = new Map<string, string[]>();
  let score = 100;
  const flag = (id: string, note: string, cost: number) => {
    flags.set(id, [...(flags.get(id) ?? []), note]);
    score -= cost;
  };
  const checks: Check[] = [];
  const lines = doc.groups.flatMap((g) => g.bullets);
  const all = [...Object.values(doc.singles), ...lines.map((b) => b.text)].join(" ");

  if (kind === "resume") {
    const summary = doc.singles.summary;
    if (/\bI('ve|'m|'d)?\b/.test(summary)) flag("summary", "Uses “I”. Resumes usually leave it out: start with what you do.", 4);
    let weak = 0;
    let numbered = 0;
    for (const b of lines) {
      const verb = b.text.match(WEAK_VERB);
      if (verb) {
        weak++;
        flag(b.id, `Starts with “${verb[0]}”. Lead with what you did.`, 4);
      }
      if (/\d/.test(b.text)) numbered++;
      else flag(b.id, "No result shown. Say what changed, with a number if you have one.", 4);
    }
    const missing = SCAN_TERMS.required.filter((t) => !hasTerm(all, t));
    for (const t of missing) flag("skills", `${t} is required in the posting and isn't on the page. Add it where it's true.`, 6);
    const missingPlus = SCAN_TERMS.preferred.filter((t) => !hasTerm(all, t));
    for (const t of missingPlus) flag("skills", `The posting lists ${t} as a plus. Add it only if you've used it.`, 3);
    const foundPlus = SCAN_TERMS.preferred.filter((t) => hasTerm(all, t));

    checks.push(
      missing.length
        ? { label: "Required terms", status: "fail", detail: `Missing ${missing.join(", ")}.` }
        : { label: "Required terms", status: "pass", detail: `All ${SCAN_TERMS.required.length} found: ${SCAN_TERMS.required.join(", ")}.` },
      missingPlus.length
        ? { label: "Nice-to-have terms", status: "warn", detail: `${foundPlus.length ? `${foundPlus.join(", ")} found. ` : ""}${missingPlus.join(", ")} missing.` }
        : { label: "Nice-to-have terms", status: "pass", detail: `${SCAN_TERMS.preferred.join(", ")} found.` },
      { label: "Results with numbers", status: numbered === lines.length ? "pass" : "warn", detail: `${numbered} of ${lines.length} experience lines show a number.` },
      { label: "Strong opening verbs", status: weak ? "warn" : "pass", detail: weak ? `${weak} ${weak === 1 ? "line starts" : "lines start"} with a weak verb.` : "Every line starts with what you did." },
      { label: "Summary voice", status: flags.has("summary") ? "warn" : "pass", detail: flags.has("summary") ? "Written in the first person." : "No first person." },
      { label: "Contact details", status: "pass", detail: "Name, email and phone are plain text at the top." },
      { label: "Section headings", status: "pass", detail: "Summary, Experience, Projects, Skills and Education, which every ATS knows." },
      { label: "Layout", status: "pass", detail: "One column, no tables or images, so the text reads in order." },
    );
  } else {
    const first = lines[0];
    const last = lines[lines.length - 1];
    const stock = !!first && /^(i am writing|i'm writing|to whom|i would like to apply|please accept)/i.test(first.text);
    if (stock) flag(first.id, `A stock opening. Start with why this team, and name ${OPPORTUNITY.company}.`, 8);
    const asks = !!last && /\b(talk|discuss|conversation|walk through|chat|meet)\b/i.test(last.text);
    if (last && !asks) flag(last.id, "The letter ends without asking for a next step. Offer to talk.", 4);
    for (const b of lines) {
      const words = b.text.split(/\s+/).length;
      if (words > 90) flag(b.id, `${words} words. Split it, or cut it to the strongest point.`, 3);
    }
    const named = lines.some((b) => hasTerm(b.text, OPPORTUNITY.company));
    if (!named) score -= 6;
    const numbered = lines.some((b) => /\d/.test(b.text));
    if (!numbered) score -= 4;
    const words = lines.reduce((n, b) => n + b.text.split(/\s+/).length, 0);
    const lengthOk = words >= 150 && words <= 400;
    if (!lengthOk) score -= 3;
    const terms = SCAN_TERMS.required.filter((t) => hasTerm(all, t));
    checks.push(
      { label: "Opening", status: stock ? "warn" : "pass", detail: stock ? "Opens with a stock line." : "Opens with this job, not a formula." },
      { label: "Company named", status: named ? "pass" : "fail", detail: named ? `${OPPORTUNITY.company} is named in the letter.` : `${OPPORTUNITY.company} isn't named outside the greeting.` },
      { label: "A result with a number", status: numbered ? "pass" : "warn", detail: numbered ? "At least one claim is backed by a number." : "No numbers back up your claims." },
      { label: "Posting terms", status: terms.length >= 2 ? "pass" : "warn", detail: `${terms.length} of ${SCAN_TERMS.required.length} required terms: ${terms.join(", ") || "none"}.` },
      { label: "Length", status: lengthOk ? "pass" : "warn", detail: `${words} words. Most letters land between 150 and 400.` },
      { label: "Closing", status: asks ? "pass" : "warn", detail: asks ? "Ends by asking for a conversation." : "Ends without a next step." },
    );
  }
  // Order flags as they appear on the page.
  const order = [...(kind === "resume" ? ["summary"] : []), ...lines.map((b) => b.id), ...(kind === "resume" ? ["skills"] : [])];
  return {
    score: Math.max(0, score),
    flags: order.filter((id) => flags.has(id)).map((id) => ({ id, notes: flags.get(id)! })),
    checks,
    snapshot: doc,
  };
}

const gradeOf = (score: number) => (score >= 90 ? "Strong" : score >= 75 ? "Good" : "Needs work");

/* ------------------------------------------------------------------ */
/* Shell: themes, top tabs on wide screens, a tab bar on phones        */
/* ------------------------------------------------------------------ */

type Screen = "opportunity" | "resume" | "letter" | "theme";
const SCREENS: Screen[] = ["opportunity", "resume", "letter", "theme"];
const THEME_KEY = "eleve.mockup.theme";

function useScreen(): [Screen, (s: Screen) => void] {
  const [screen, setScreen] = useState<Screen>("opportunity");
  useEffect(() => {
    const read = () => {
      const h = location.hash.slice(1) as Screen;
      setScreen(SCREENS.includes(h) ? h : "opportunity");
    };
    read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, []);
  const go = useCallback((s: Screen) => {
    location.hash = s === "opportunity" ? "" : s;
    window.scrollTo({ top: 0 });
  }, []);
  return [screen, go];
}

function useTheme(): [string, (id: string) => void] {
  const [theme, setTheme] = useState("night-shift");
  useEffect(() => {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved && THEMES.some((t) => t.id === saved)) setTheme(saved);
  }, []);
  const choose = useCallback((id: string) => {
    setTheme(id);
    try {
      localStorage.setItem(THEME_KEY, id);
    } catch {
      /* private mode: the choice lasts for this visit */
    }
  }, []);
  return [theme, choose];
}

const TABS: { screen: Screen; label: string; short: string }[] = [
  { screen: "opportunity", label: "Opportunity", short: "Job" },
  { screen: "resume", label: "Resume", short: "Resume" },
  { screen: "letter", label: "Cover letter", short: "Letter" },
  { screen: "theme", label: "Theme", short: "Theme" },
];

function TabIcon({ screen }: { screen: Screen }) {
  const common = { width: 22, height: 22, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  switch (screen) {
    case "opportunity":
      return (
        <svg {...common} aria-hidden="true">
          <rect x="3" y="7" width="18" height="13" rx="2" />
          <path d="M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2M3 13h18" />
        </svg>
      );
    case "resume":
      return (
        <svg {...common} aria-hidden="true">
          <path d="M6 3h9l4 4v14H6z" />
          <path d="M9 12h7M9 16h7M9 8h3" />
        </svg>
      );
    case "letter":
      return (
        <svg {...common} aria-hidden="true">
          <rect x="3" y="5" width="18" height="14" rx="2" />
          <path d="m4 7 8 6 8-6" />
        </svg>
      );
    default:
      return (
        <svg {...common} aria-hidden="true">
          <circle cx="12" cy="12" r="8.5" />
          <path d="M12 3.5v17a8.5 8.5 0 0 0 0-17z" fill="currentColor" />
        </svg>
      );
  }
}

export function Mockup() {
  const [screen, go] = useScreen();
  const [theme, setTheme] = useTheme();
  const [dragging, setDragging] = useState(false);
  const link = (s: Screen) => ({
    href: s === "opportunity" ? "#" : `#${s}`,
    "aria-current": screen === s ? ("page" as const) : undefined,
    onClick: (e: React.MouseEvent) => {
      e.preventDefault();
      go(s);
    },
  });
  return (
    <div data-theme={theme} className={`mk${dragging ? " is-dragging" : ""}`}>
      <header className="bar">
        <div className="container bar__in">
          <a className="wordmark" {...link("opportunity")} aria-current={undefined}>
            Elevé
          </a>
          <nav className="steps" aria-label="Sections">
            {TABS.filter((t) => t.screen !== "theme").map((t) => (
              <a key={t.screen} {...link(t.screen)}>
                {t.label}
              </a>
            ))}
          </nav>
          <div className="bar__end">
            <span className="tag tag--out bar__note">Mockup with sample data</span>
            <a className="bar__theme" {...link("theme")}>
              <TabIcon screen="theme" />
              <span>Theme</span>
            </a>
          </div>
        </div>
      </header>
      <main>
        <div hidden={screen !== "opportunity"}>
          <OpportunityScreen onContinue={() => go("resume")} />
        </div>
        <div hidden={screen !== "resume"}>
          <DocScreen kind="resume" active={screen === "resume"} onDragging={setDragging} />
        </div>
        <div hidden={screen !== "letter"}>
          <DocScreen kind="letter" active={screen === "letter"} onDragging={setDragging} />
        </div>
        <div hidden={screen !== "theme"}>
          <ThemeScreen theme={theme} onChoose={setTheme} />
        </div>
      </main>
      <footer className="container foot">
        Designed and built by <a href="https://cyclebyte.dev">cyclebyte</a>
      </footer>
      <nav className="tabs" aria-label="Sections">
        {TABS.map((t) => (
          <a key={t.screen} className="tabs__tab" {...link(t.screen)}>
            <span className="tabs__icon">
              <TabIcon screen={t.screen} />
            </span>
            <span className={screen === t.screen ? "tabs__label" : "visually-hidden"}>{t.short}</span>
          </a>
        ))}
      </nav>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Themes                                                              */
/* ------------------------------------------------------------------ */

function ThemeScreen({ theme, onChoose }: { theme: string; onChoose: (id: string) => void }) {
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
    <div className="container themes">
      <h1>Theme</h1>
      <p className="themes__lead">Pick how Elevé looks. Your resume and cover letter always print on white.</p>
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
                <span className="swatch-card__title">{OPPORTUNITY.title}</span>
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
    </div>
  );
}
/* ------------------------------------------------------------------ */
/* Screens 2 and 3: the resume and the cover letter                    */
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

function DocScreen({ kind, active, onDragging }: { kind: Kind; active: boolean; onDragging: (d: boolean) => void }) {
  const alts = ALTS[kind];
  const noun = NOUN[kind];
  const [doc, setDoc] = useState<Doc>(INITIAL[kind]);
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
  const activeRef = useRef(active);
  activeRef.current = active;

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
    const where = kind === "letter" ? `Moved to paragraph ${index + 1} of ${count}.` : `Moved to ${g.org}, line ${index + 1} of ${count}.`;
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
        commit(removeBullet(docRef.current, id), `${cap(noun)} removed.`);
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
    if (clean && clean !== textOf(docRef.current, id)) commit(setText(docRef.current, id, clean), `${cap(noun)} edited.`, { flash: id });
    focusItem(id);
  };

  const confirmReplace = (id: string, alt: Alternative) => {
    setMode({ kind: "idle" });
    commit(setText(docRef.current, id, alt.text), `${cap(noun)} replaced from your library.`, { flash: id });
    focusItem(id);
  };

  /* ---- the scan ---------------------------------------------------------- */

  const runScan = () => {
    if (scanning) return;
    setMode({ kind: "idle" });
    setScanning(true);
    setAnnounce("Scanning.");
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.setTimeout(() => {
      const result = scanDoc(kind, docRef.current);
      setScan(result);
      setScanning(false);
      const n = result.flags.length;
      setAnnounce(`Scan done. Score ${result.score} of 100. ${n ? `${n} ${n === 1 ? noun : `${noun}s`} to look at.` : `Nothing to fix.`}`);
    }, reduce ? 300 : 1400);
  };

  const jumpTo = (id: string) => {
    const el = stageRef.current?.querySelector<HTMLElement>(`[data-item="${id}"]`);
    if (!el) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollIntoView({ block: "center", behavior: reduce ? "auto" : "smooth" });
    el.focus({ preventScroll: true });
    setFlash(id);
    window.setTimeout(() => setFlash((f) => (f === id ? null : f)), 900);
  };

  const flagOf = (id: string, text: string): { notes: string[]; stale: boolean } | null => {
    const f = scan?.flags.find((x) => x.id === id);
    if (!f || !scan) return null;
    return { notes: f.notes, stale: textOf(scan.snapshot, id) !== text };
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
      !bullet && kind === "letter" && "item--para",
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
        aria-describedby={`mk-help-${kind}`}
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
        {flag && !isPreview && (
          <span className={`item__note${flag.stale ? " is-stale" : ""}`}>{flag.stale ? "Changed since the scan. Re-scan to check it." : flag.notes.join(" ")}</span>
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

  const title = kind === "resume" ? `Your resume for ${OPPORTUNITY.company}` : `Your cover letter for ${OPPORTUNITY.company}`;

  return (
    <div className="desk">
      <div className="container">
        <div className="desk__head">
          <h1>{title}</h1>
          <p>
            <span className="hint-mouse">Click any {noun} to change it, or drag it somewhere new.</span>
            <span className="hint-touch">Press and hold any {noun} to change it or move it.</span>
          </p>
        </div>
        <ScanCard
          kind={kind}
          scanning={scanning}
          result={scan}
          stale={stale}
          doc={doc}
          onRun={runScan}
          onJump={jumpTo}
          onDownload={() => setToast({ text: "Download comes in a later milestone. This is a mockup.", undo: false })}
        />
        <p id={`mk-help-${kind}`} className="visually-hidden">
          Press Enter for options. Alt plus arrow keys moves the {noun}.
        </p>
        <div className="stage" ref={stageRef} style={shift ? { transform: `translateX(${-shift}px)` } : undefined}>
          {kind === "resume" ? (
            <ResumeBody doc={doc} renderItem={renderItem} />
          ) : (
            <LetterBody doc={doc} renderItem={renderItem} />
          )}

          {menuId && !narrow && (
            <ItemMenu
              id={menuId}
              doc={doc}
              alts={alts}
              stage={stageRef.current}
              onAction={(a) => act(a, menuId)}
              onClose={(focus) => closeMode(focus)}
            />
          )}
        </div>
      </div>

      {menuId && narrow && <ItemSheet id={menuId} doc={doc} alts={alts} noun={noun} onAction={(a) => act(a, menuId)} onClose={() => closeMode()} />}

      {replaceId && mode.kind === "replace" && (
        <ReplacePanel
          id={replaceId}
          alts={alts[replaceId] ?? []}
          noun={noun}
          where={kind === "resume" ? "On your resume now" : "In your letter now"}
          current={textOf(doc, replaceId)}
          pick={mode.pick}
          onPick={(pick) => setMode({ kind: "replace", id: replaceId, pick })}
          onConfirm={(alt) => confirmReplace(replaceId, alt)}
          onClose={() => closeMode()}
        />
      )}

      {drag && (
        <div ref={ghostRef} className={`drag-ghost${kind === "letter" ? " drag-ghost--plain" : ""}`} style={{ width: drag.width, transform: `translate3d(${pointer.current.x - drag.offsetX}px, ${pointer.current.y - drag.offsetY}px, 0)` }} aria-hidden="true">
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

type RenderItem = (id: string, text: string, movable: boolean, bullet: boolean) => React.ReactNode;

function ResumeBody({ doc, renderItem }: { doc: Doc; renderItem: RenderItem }) {
  return (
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
        {renderItem("summary", doc.singles.summary, false, false)}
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
        {renderItem("skills", doc.singles.skills, false, false)}
      </section>

      <section className="doc__section">
        <h2>Education</h2>
        <div className="doc__edu">
          <span className="doc__strong">
            {EDUCATION.degree}, {EDUCATION.school}
          </span>
          <span>{EDUCATION.year}</span>
        </div>
      </section>
    </article>
  );
}

function LetterBody({ doc, renderItem }: { doc: Doc; renderItem: RenderItem }) {
  const paras = doc.groups[0].bullets;
  return (
    <article className="doc doc--letter" aria-label="Cover letter">
      <div className="doc__name">{PERSON.name}</div>
      <div className="doc__contact">
        {PERSON.contact.slice(0, 3).map((c) => (
          <span key={c}>{c}</span>
        ))}
      </div>
      <div className="doc__to">
        <span>{OPPORTUNITY.company}</span>
        <span>Re: {OPPORTUNITY.title}</span>
      </div>
      <p className="doc__greeting">{LETTER.greeting}</p>
      <div data-drop={0}>
        {paras.length ? paras.map((p) => renderItem(p.id, p.text, true, false)) : <div className="doc__empty">No paragraphs left. Undo, or add one from your library.</div>}
      </div>
      <p className="doc__signoff">
        {LETTER.signoff}
        <br />
        {PERSON.name}
      </p>
    </article>
  );
}

const STATUS_LABEL: Record<CheckStatus, string> = { pass: "Pass", warn: "Worth a look", fail: "Fix" };

function ScanCard({
  kind,
  scanning,
  result,
  stale,
  doc,
  onRun,
  onJump,
  onDownload,
}: {
  kind: Kind;
  scanning: boolean;
  result: ScanResult | null;
  stale: boolean;
  doc: Doc;
  onRun: () => void;
  onJump: (id: string) => void;
  onDownload: () => void;
}) {
  const noun = NOUN[kind];
  const what = kind === "resume" ? "resume" : "cover letter";
  if (scanning) {
    return (
      <section className="scan is-running" aria-label="ATS scan" aria-busy="true">
        <div className="scan__intro">
          <h2>Scanning your {what}</h2>
          <p>Reading it the way an applicant tracking system does: plain text, top to bottom, matched against the posting.</p>
        </div>
        <div className="scan__progress" aria-hidden="true">
          <span />
        </div>
      </section>
    );
  }
  if (!result) {
    return (
      <section className="scan" aria-label="ATS scan">
        <div className="scan__intro">
          <h2>Ready when you are</h2>
          <p>Run the ATS scan to see your {what} the way hiring software reads it: a score, and the {noun}s worth changing, marked on the page.</p>
        </div>
        <div className="scan__actions">
          <button className="btn btn--primary btn--lg" onClick={onRun}>
            Run ATS scan
          </button>
        </div>
      </section>
    );
  }
  const n = result.flags.length;
  // A flag still counts while its line hasn't changed since the scan.
  const open = result.flags.filter((f) => textOf(result.snapshot, f.id) === textOf(doc, f.id) && textOf(doc, f.id) !== "");
  const grade = gradeOf(result.score);
  return (
    <section className="scan is-done" aria-label="ATS scan result">
      <div className="scan__score">
        <span className="scan__figure num">{result.score}</span>
        <span className="scan__of">of 100</span>
        <span className={`tag ${grade === "Strong" ? "tag--good" : grade === "Good" ? "tag--in" : "tag--warn"}`}>{grade}</span>
      </div>
      <div className="scan__body">
        <h2>
          {n === 0 ? "Nothing to fix. This reads cleanly." : stale ? `You've made changes since this scan` : `${n} ${n === 1 ? noun : `${noun}s`} to look at`}
        </h2>
        <p>
          {n === 0
            ? "Download it, or keep editing and scan again."
            : stale
              ? `${open.length} of the ${n} marked ${n === 1 ? noun : `${noun}s`} ${open.length === 1 ? "is" : "are"} unchanged. Re-scan to update the score.`
              : `They're marked on the page. Change them the same way as any ${noun}: ${kind === "resume" ? "edit, replace from your library, move or remove" : "edit, replace, move or remove"}.`}
        </p>
        {open.length > 0 && (
          <ul className="scan__flags">
            {open.map((f) => (
              <li key={f.id}>
                <button className="scan__flag" onClick={() => onJump(f.id)}>
                  <span className="scan__flag-text">{textOf(doc, f.id)}</span>
                  <span className="scan__flag-note">{f.notes[0]}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
        <details className="scan__checks">
          <summary>All {result.checks.length} checks</summary>
          <ul>
            {result.checks.map((c) => (
              <li key={c.label}>
                <span className={`tag ${c.status === "pass" ? "tag--good" : c.status === "warn" ? "tag--warn" : "tag--bad"}`}>{STATUS_LABEL[c.status]}</span>
                <span>
                  <strong>{c.label}.</strong> {c.detail}
                </span>
              </li>
            ))}
          </ul>
        </details>
      </div>
      <div className="scan__actions">
        <button className={`btn${stale ? " btn--primary" : ""}`} onClick={onRun}>
          Re-scan
        </button>
        <button className={`btn${stale ? "" : " btn--primary"}`} onClick={onDownload}>
          Download PDF
        </button>
      </div>
    </section>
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

function menuEntries(doc: Doc, id: string, alts: Alts): { main: MenuEntry[]; moveTo: MenuEntry[]; remove: MenuEntry | null } {
  const at = findBullet(doc, id);
  const options = alts[id] ?? [];
  const main: MenuEntry[] = [
    { action: "edit", label: "Edit" },
    { action: "replace", label: options.length ? `Replace from library` : "Nothing in your library to swap in", hint: options.length ? String(options.length) : undefined, disabled: !options.length },
  ];
  if (!at) return { main, moveTo: [], remove: null };
  const last = doc.groups.length - 1;
  const groupLen = doc.groups[at.group].bullets.length;
  main.push(
    { action: "up", label: "Move up", hint: "Alt ↑", disabled: at.group === 0 && at.index === 0 },
    { action: "down", label: "Move down", hint: "Alt ↓", disabled: at.group === last && at.index === groupLen - 1 },
  );
  const moveTo = doc.groups.length < 2 ? [] : doc.groups.map((g, i) => ({ action: `to:${i}`, label: g.org })).filter((_, i) => i !== at.group);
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

function MenuItems({ doc, id, alts, onAction }: { doc: Doc; id: string; alts: Alts; onAction: (a: string) => void }) {
  const { main, moveTo, remove } = menuEntries(doc, id, alts);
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

function ItemMenu({ id, doc, alts, stage, onAction, onClose }: { id: string; doc: Doc; alts: Alts; stage: HTMLElement | null; onAction: (a: string) => void; onClose: (focus: boolean) => void }) {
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
      <MenuItems doc={doc} id={id} alts={alts} onAction={onAction} />
    </div>
  );
}

function ItemSheet({ id, doc, alts, noun, onAction, onClose }: { id: string; doc: Doc; alts: Alts; noun: string; onAction: (a: string) => void; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useMenuKeys(ref, () => onClose());
  return (
    <>
      <div className="scrim" onClick={onClose} />
      <div ref={ref} className="sheet menu-sheet" role="menu" aria-label={`${cap(noun)} options`}>
        <div className="sheet__grip" aria-hidden="true" />
        <div className="sheet__quote">{textOf(doc, id)}</div>
        <div className="menu" style={{ position: "static", width: "auto", boxShadow: "none", border: 0, padding: 0, animation: "none" }}>
          <MenuItems doc={doc} id={id} alts={alts} onAction={onAction} />
        </div>
        <button className="btn btn--block" style={{ marginTop: "var(--space-xs)" }} onClick={onClose}>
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
    const el = document.querySelector(`[data-item="${id}"]`);
    if (!el) return;
    const top = el.getBoundingClientRect().top;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollBy({ top: top - 96, behavior: reduce ? "auto" : "smooth" });
  }, [id]);
  return (
    <div ref={ref} className="replace" role="dialog" aria-modal="false" aria-labelledby="mk-replace-title">
      <div className="replace__head">
        <h2 id="mk-replace-title">Replace this {noun}</h2>
        <button className="btn btn--quiet" onClick={onClose}>
          Close
        </button>
      </div>
      <div className="replace__body">
        <p className="replace__label">{where}</p>
        <div className="replace__current">{current}</div>
        <p className="replace__label">From your library, closest to this job first</p>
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
          Use this {noun}
        </button>
      </div>
    </div>
  );
}

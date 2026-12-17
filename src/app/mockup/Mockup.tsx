"use client";

import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BulletList, DocEditor, useNarrow, type RenderItem } from "@/ui/DocEditor";
import type { Doc } from "@/ui/doc";
import { AdminPanel, type AdminState, type ModelChoice } from "@/ui/AdminPanel";
import type { ReviewNote } from "@/ui/scan";
import { TabBar, TabIcon, type Tab } from "@/ui/TabBar";
import { ThemePicker, useTheme } from "@/ui/ThemePicker";
import { ALTERNATIVES, EDUCATION, GROUPS, LETTER, LETTER_ALTERNATIVES, OPPORTUNITY, PERSON, SAVED, SKILLS, SUMMARY, type Coverage } from "./data";
import { LibraryScreen } from "./LibraryScreen";
import { scanDoc } from "./scan";

/* The mockup: the new flow on sample data. The reusable pieces live in src/ui. */

type Screen = "jobs" | "opportunity" | "resume" | "letter" | "library" | "theme" | "admin";
const SCREENS: Screen[] = ["jobs", "opportunity", "resume", "letter", "library", "theme", "admin"];

const TABS: (Tab & { key: Screen; label: string })[] = [
  { key: "jobs", label: "Opportunities", short: "Jobs", icon: "opportunity", href: "#" },
  { key: "resume", label: "Resume", short: "Resume", icon: "resume", href: "#resume" },
  { key: "letter", label: "Cover letter", short: "Letter", icon: "letter", href: "#letter" },
  { key: "library", label: "Library", short: "Library", icon: "library", href: "#library" },
  { key: "theme", label: "Theme", short: "Theme", icon: "theme", href: "#theme" },
];
const HREF: Record<Screen, string> = { jobs: "#", opportunity: "#opportunity", resume: "#resume", letter: "#letter", library: "#library", theme: "#theme", admin: "#admin" };
/** Which tab is lit for a screen: an opened opportunity belongs to Opportunities. The owner's screen has no tab. */
const tabOf = (s: Screen): Screen => (s === "opportunity" ? "jobs" : s);

/** Stand-ins for the list Anthropic returns for a key. */
const SAMPLE_MODELS: ModelChoice[] = [
  { id: "sample-1", label: "Sample model: most capable" },
  { id: "sample-2", label: "Sample model: balanced" },
  { id: "sample-3", label: "Sample model: fastest" },
];

/* The owner's Claude review, simulated: fixed notes on sample lines, after a pause. */
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function mockReview(kind: "resume" | "letter", doc: Doc): Promise<ReviewNote[]> {
  await wait(1600);
  const has = (id: string) => id in doc.singles || doc.groups.some((g) => g.bullets.some((b) => b.id === id));
  const notes: ReviewNote[] =
    kind === "resume"
      ? [
          { id: "summary", note: "It switches to the first person halfway. Keep it in one voice and lead with the platform work this posting asks for.", suggestion: "Backend engineer with 8 years building Node.js and TypeScript services on AWS. Makes PostgreSQL fast and pipelines dependable, and has led platform work at two companies through growth from thousands to millions of users." },
          { id: "b9", note: "\"Helped set up\" undersells it, and there's no result.", suggestion: "Set up the studio's first automated test and deploy pipeline, taking releases from a manual afternoon to a 12-minute run." },
          { id: "b4", note: "Strong for a staff role; for this one, move it below the AWS and PostgreSQL lines." },
        ]
      : [{ id: "p1", note: "The opening could be any letter. Name the platform team and why its work interests you.", suggestion: "Lumen Health's platform team keeps appointments and billing running for clinics every day, and that is the kind of backend work I have spent eight years on." }];
  return notes.filter((n) => has(n.id));
}

const RESUME: Doc = { singles: { summary: SUMMARY.text, skills: SKILLS.text }, groups: GROUPS };
const LETTER_DOC: Doc = { singles: {}, groups: [{ id: "letter", kind: "letter", title: "", org: "Letter", dates: "", bullets: LETTER.paragraphs }] };
const NOT_YET = () => "Download comes in a later milestone. This is a mockup.";

function useScreen(): [Screen, (s: Screen) => void] {
  const [screen, setScreen] = useState<Screen>("jobs");
  useEffect(() => {
    const read = () => {
      const h = location.hash.slice(1) as Screen;
      setScreen(SCREENS.includes(h) ? h : "jobs");
    };
    read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, []);
  const go = useCallback((s: Screen) => {
    location.hash = s === "jobs" ? "" : s;
    window.scrollTo({ top: 0 });
  }, []);
  return [screen, go];
}

export function Mockup() {
  const [screen, go] = useScreen();
  const [theme, setTheme] = useTheme("eleve.mockup.theme");
  const [dragging, setDragging] = useState(false);
  const narrow = useNarrow();
  const [admin, setAdmin] = useState<AdminState>({ kind: "setup" });
  const owner = admin.kind === "open" && !!admin.key && !!admin.model;
  // What the mockup "remembers" between sign-ins, in memory only.
  const savedKey = useRef<{ end: string; remembered: boolean } | null>(null);
  const savedModel = useRef<ModelChoice | null>(null);
  const link = (s: Screen) => ({
    href: HREF[s],
    "aria-current": tabOf(screen) === s ? ("page" as const) : undefined,
    onClick: (e: React.MouseEvent) => {
      e.preventDefault();
      go(s);
    },
  });
  return (
    <div data-theme={theme} className={`ev${dragging ? " is-dragging" : ""}`}>
      <header className="bar">
        <div className="container bar__in">
          <a className="wordmark" {...link("jobs")} aria-current={undefined}>
            Elevé
          </a>
          <nav className="steps" aria-label="Sections">
            {TABS.filter((t) => t.key !== "theme").map((t) => (
              <a key={t.key} {...link(t.key)}>
                {t.label}
              </a>
            ))}
          </nav>
          <div className="bar__end">
            <span className="tag tag--out bar__note">Mockup with sample data</span>
            {admin.kind === "open" && (
              <a className="bar__theme" {...link("admin")}>
                <span>Owner</span>
              </a>
            )}
            <a className="bar__theme" {...link("theme")}>
              <TabIcon name="theme" />
              <span>Theme</span>
            </a>
          </div>
        </div>
      </header>
      <main>
        <div className="screen" hidden={screen !== "jobs"}>
          <JobsScreen onOpen={() => go("opportunity")} />
        </div>
        <div className="screen" hidden={screen !== "opportunity"}>
          <OpportunityScreen onContinue={() => go("resume")} onBack={() => go("jobs")} />
        </div>
        <div className="screen" hidden={screen !== "resume"}>
          <DocEditor
            id="resume"
            initial={RESUME}
            alts={ALTERNATIVES}
            noun="line"
            what="resume"
            title={`Your resume for ${OPPORTUNITY.company}`}
            currentLabel="On your resume now"
            scan={(d) => scanDoc("resume", d)}
            movedMessage={(d, g, i, n) => `Moved to ${d.groups[g].org}, line ${i + 1} of ${n}.`}
            renderBody={(d, item) => <ResumeBody doc={d} renderItem={item} />}
            onDownload={NOT_YET}
            review={owner ? (d) => mockReview("resume", d) : undefined}
            active={screen === "resume"}
            onDragging={setDragging}
          />
        </div>
        <div className="screen" hidden={screen !== "letter"}>
          <DocEditor
            id="letter"
            initial={LETTER_DOC}
            alts={LETTER_ALTERNATIVES}
            noun="paragraph"
            what="cover letter"
            title={`Your cover letter for ${OPPORTUNITY.company}`}
            currentLabel="In your letter now"
            plain
            scan={(d) => scanDoc("letter", d)}
            movedMessage={(_d, _g, i, n) => `Moved to paragraph ${i + 1} of ${n}.`}
            renderBody={(d, item) => <LetterBody doc={d} renderItem={item} />}
            onDownload={NOT_YET}
            review={owner ? (d) => mockReview("letter", d) : undefined}
            active={screen === "letter"}
            onDragging={setDragging}
          />
        </div>
        <div className="screen" hidden={screen !== "library"}>
          <LibraryScreen active={screen === "library"} narrow={narrow} />
        </div>
        <div className="screen" hidden={screen !== "admin"}>
          <AdminPanel
            key={admin.kind}
            state={admin}
            note="Mockup: nothing is saved or sent. Any email and passphrase sign in (except the passphrase “wrong”). Any key starting with sk-ant- loads three sample models; in the app the list comes from Anthropic, so it's always current. The review is simulated."
            onSetup={async (v) => {
              await wait(500);
              setAdmin({ kind: "open", email: v.email, key: null, model: null });
              return null;
            }}
            onUnlock={async (v) => {
              await wait(500);
              if (v.passphrase === "wrong") return "That passphrase doesn't unlock this browser's sign-in.";
              setAdmin({ kind: "open", email: v.email, key: savedKey.current, model: savedKey.current ? savedModel.current : null });
              return null;
            }}
            onLoadModels={async (k) => {
              await wait(700);
              if (k && !k.startsWith("sk-ant-")) return { error: "Anthropic didn't accept this key. Check it in the Anthropic Console and paste it again." };
              return { models: SAMPLE_MODELS };
            }}
            onSaveKey={async (v) => {
              await wait(400);
              const key = v.key ? { end: v.key.slice(-4), remembered: v.remember } : admin.kind === "open" && admin.key ? { ...admin.key, remembered: v.remember } : null;
              savedKey.current = key?.remembered ? key : null;
              savedModel.current = v.model;
              setAdmin((a) => (a.kind === "open" ? { ...a, key, model: v.model } : a));
              return null;
            }}
            onSignOut={() => setAdmin((a) => ({ kind: "locked", email: a.kind === "open" ? a.email : "" }))}
            onForget={() => {
              savedKey.current = null;
              setAdmin({ kind: "setup" });
            }}
          />
        </div>
        <div className="screen" hidden={screen !== "theme"}>
          <div className="container themes">
            <h1>Theme</h1>
            <p className="themes__lead">Pick how Elevé looks. Your resume and cover letter always print on white.</p>
            <ThemePicker theme={theme} onChoose={setTheme} sample={OPPORTUNITY.title} />
          </div>
        </div>
      </main>
      <footer className="container foot">
        Designed and built by <a href="https://cyclebyte.dev">cyclebyte</a>
      </footer>
      <TabBar tabs={TABS} current={tabOf(screen)} onGo={(k) => go(k as Screen)} />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Opportunities: paste a posting, or open a saved one                  */
/* ------------------------------------------------------------------ */

function JobsScreen({ onOpen }: { onOpen: () => void }) {
  const [text, setText] = useState("");
  const [note, setNote] = useState("");
  const score = (label: string, n: number | null) =>
    n === null ? <span className="tag tag--out">{label} not scanned</span> : <span className={`tag ${n >= 90 ? "tag--good" : "tag--in"}`}>{`${label} ${n}`}</span>;
  return (
    <div className="container jobs">
      <h1>Opportunities</h1>
      <form
        className="paste"
        onSubmit={(e) => {
          e.preventDefault();
          if (!text.trim()) return setNote("Paste a posting first.");
          onOpen();
        }}
      >
        <label htmlFor="ev-paste">Paste a job posting</label>
        <textarea id="ev-paste" value={text} rows={5} placeholder="The whole posting: title, company, what they're looking for." onChange={(e) => (setText(e.target.value), setNote(""))} />
        <div className="paste__foot">
          <p>{note || "Or press Open in Elevé on a posting in Borderless. In the mockup, any text opens the sample posting."}</p>
          <button className="btn btn--primary" type="submit">
            Read posting
          </button>
        </div>
      </form>
      <h2 className="jobs__label">Saved</h2>
      <ul className="jobs__list">
        {SAVED.map((j) => (
          <li key={j.id}>
            <button className="job" onClick={j.id === "lumen" ? onOpen : () => setNote("In the mockup only Lumen Health opens. The others show how the list reads.")}>
              <span className="job__title">{j.title}</span>
              <span className="job__company">{j.company}</span>
              <span className="job__meta">
                <span>
                  {j.source}, {j.added.toLowerCase() === "today" ? "today" : j.added}
                </span>
                {score("Resume", j.resumeScore)}
                {score("Letter", j.letterScore)}
              </span>
            </button>
          </li>
        ))}
      </ul>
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

function OpportunityScreen({ onContinue, onBack }: { onContinue: () => void; onBack: () => void }) {
  const o = OPPORTUNITY;
  const all = [...o.required, ...o.preferred];
  const covered = all.filter((r) => r.coverage === "covered").length;
  const partly = all.filter((r) => r.coverage === "partly").length;
  const gaps = all.filter((r) => r.coverage === "gap");
  return (
    <div className="container opp">
      <article className="opp__main">
        <a
          className="back"
          href="#"
          onClick={(e) => {
            e.preventDefault();
            onBack();
          }}
        >
          All opportunities
        </a>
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
/* The documents                                                       */
/* ------------------------------------------------------------------ */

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
      <div data-drop={0}>{paras.length ? paras.map((p) => renderItem(p.id, p.text, true, false)) : <div className="doc__empty">No paragraphs left. Undo, or add one from your library.</div>}</div>
      <p className="doc__signoff">
        {LETTER.signoff}
        <br />
        {PERSON.name}
      </p>
    </article>
  );
}

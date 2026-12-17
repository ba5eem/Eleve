"use client";

import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import { BulletList, DocEditor, type RenderItem } from "@/ui/DocEditor";
import type { Doc } from "@/ui/doc";
import { TabBar, TabIcon, type Tab } from "@/ui/TabBar";
import { ThemePicker, useTheme } from "@/ui/ThemePicker";
import { ALTERNATIVES, EDUCATION, GROUPS, LETTER, LETTER_ALTERNATIVES, OPPORTUNITY, PERSON, SKILLS, SUMMARY, type Coverage } from "./data";
import { scanDoc } from "./scan";

/* The mockup: the new flow on sample data. The reusable pieces live in src/ui. */

type Screen = "opportunity" | "resume" | "letter" | "theme";
const SCREENS: Screen[] = ["opportunity", "resume", "letter", "theme"];

const TABS: (Tab & { key: Screen; label: string })[] = [
  { key: "opportunity", label: "Opportunity", short: "Job", icon: "opportunity", href: "#" },
  { key: "resume", label: "Resume", short: "Resume", icon: "resume", href: "#resume" },
  { key: "letter", label: "Cover letter", short: "Letter", icon: "letter", href: "#letter" },
  { key: "theme", label: "Theme", short: "Theme", icon: "theme", href: "#theme" },
];

const RESUME: Doc = { singles: { summary: SUMMARY.text, skills: SKILLS.text }, groups: GROUPS };
const LETTER_DOC: Doc = { singles: {}, groups: [{ id: "letter", kind: "letter", title: "", org: "Letter", dates: "", bullets: LETTER.paragraphs }] };
const NOT_YET = () => "Download comes in a later milestone. This is a mockup.";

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

export function Mockup() {
  const [screen, go] = useScreen();
  const [theme, setTheme] = useTheme("eleve.mockup.theme");
  const [dragging, setDragging] = useState(false);
  const link = (s: Screen) => ({
    href: TABS.find((t) => t.key === s)!.href,
    "aria-current": screen === s ? ("page" as const) : undefined,
    onClick: (e: React.MouseEvent) => {
      e.preventDefault();
      go(s);
    },
  });
  return (
    <div data-theme={theme} className={`ev${dragging ? " is-dragging" : ""}`}>
      <header className="bar">
        <div className="container bar__in">
          <a className="wordmark" {...link("opportunity")} aria-current={undefined}>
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
            <a className="bar__theme" {...link("theme")}>
              <TabIcon name="theme" />
              <span>Theme</span>
            </a>
          </div>
        </div>
      </header>
      <main>
        <div className="screen" hidden={screen !== "opportunity"}>
          <OpportunityScreen onContinue={() => go("resume")} />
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
            active={screen === "letter"}
            onDragging={setDragging}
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
      <TabBar tabs={TABS} current={screen} onGo={(k) => go(k as Screen)} />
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

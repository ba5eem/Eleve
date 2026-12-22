import type { Metadata } from "next";
import { pageMeta } from "@/lib/site-meta";
import { MAKER, contactHref, makerLinks } from "@/lib/maker";
import { THEMES } from "@/ui/themes";

const REPO = "https://github.com/ba5eem/Eleve";

export const metadata: Metadata = pageMeta(
  "/",
  "Elevé | Tailor your resume to the job",
  "Paste a job posting and Elevé builds a resume and cover letter from your own experience, then scans them the way an applicant tracking system would. Free, private and on your device.",
);

/*
 * The hero's picture is the app on its sample data: the sample profile (Alex
 * Rivera) against the Platform Engineer posting in src/lib/engine/samples.ts.
 * The marks, the 4-of-7 count, the scan's 79 and its 3 notes are what the engine gives for
 * that pair. If the engine changes, check them again.
 */
type Mark = "in" | "partly";
const ASKS: { text: React.ReactNode; mark: Mark }[] = [
  { text: <>4+ years in <b>DevOps</b>, <b>SRE</b> or infrastructure roles</>, mark: "partly" },
  { text: <>Hands-on experience with <b>Kubernetes</b> and <b>Terraform</b></>, mark: "partly" },
  { text: <>Experience automating deployments</>, mark: "in" },
  { text: <>Strong <b>Linux</b> and <b>Bash</b> scripting skills</>, mark: "in" },
  { text: <>Bachelor&apos;s degree in Computer Science or equivalent experience</>, mark: "in" },
  { text: <>AWS Certified Solutions Architect</>, mark: "in" },
  { text: <>Experience with Prometheus and Grafana</>, mark: "partly" },
];

const STEPS = [
  {
    title: "Paste a posting",
    body: "Or press Open in Elevé on a posting in Borderless. Elevé reads the title, the company and every requirement, and marks each one by whether your library backs it.",
  },
  {
    title: "Your experience answers it",
    body: "Elevé picks the lines from your career library that answer the posting and puts the closest matches first. A requirement nothing backs stays off the page. Nothing is invented.",
  },
  {
    title: "Change it on the page, then scan",
    body: "Tap a line to edit it, replace it with another of yours, move it or remove it, with undo. Then scan it the way an applicant tracking system reads it, fix what it flags, and download.",
  },
];

const PRIVATE = [
  ["On your device", "Your library and every opportunity live in this browser's own storage. There's no server that holds them."],
  ["No account", "There's no sign-up and nothing that knows who you are."],
  ["No analytics", "No cookies, trackers, ads or third-party scripts."],
  ["Works offline", "Add it to your home screen and it keeps working without a connection."],
  ["Your backup", "Save your library and opportunities as one file, and restore it on another device or the iPhone app."],
  ["Claude only if you ask", "Review with Claude is optional. It uses your own API key and sends the page you're reviewing straight to Anthropic, nowhere else."],
];

const FAQ = [
  {
    q: "Is it really free?",
    a: "Yes. There are no ads, no in-app purchases, no premium tier and no sign-up. Elevé is a static website with no servers to pay for, and the code is open source.",
  },
  {
    q: "Where is my data stored?",
    a: "Only on your device, in your browser's built-in database. To move your work, save a backup from the Library and restore the file on the other device.",
  },
  {
    q: "Will it make up experience to match the job?",
    a: "No. Elevé only picks, orders and lets you reword lines from your career library. A requirement nothing backs is marked Not in your library and left off the resume. If you do have the experience, add a line for it and it can be used from then on.",
  },
  {
    q: "How do I get my experience in?",
    a: "Import your current resume (PDF or Word), import a career library file, or type it into the Library by hand. Elevé reads the file on your device; nothing is uploaded.",
  },
  {
    q: "What does the ATS scan score mean?",
    a: "It's how an applicant tracking system is likely to read the page: whether the text comes through cleanly, the sections it expects, and how many of the posting's keywords your lines back up. It comes from fixed rules you can read on GitHub, and it doesn't predict how any employer will rank you.",
  },
  {
    q: "Does it use AI?",
    a: "Not unless you turn it on. Reading the posting, choosing lines and scanning all run on your device with fixed rules. Review with Claude is an optional extra that uses your own Anthropic API key.",
  },
  {
    q: "I used Elevé before. Is my work still there?",
    a: "Yes. The new app opens your existing library and applications, including anything you saved while trying the new design.",
  },
  {
    q: "Is there an iPhone app?",
    a: "Yes, it's on its way to the App Store, with the same screens and the same engine as the web app. Until then, the site works on any phone and you can add it to your home screen.",
  },
];

function Arrow() {
  return (
    <svg aria-hidden="true" viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 8h10M9 4l4 4-4 4" />
    </svg>
  );
}

/** The hero's picture: the opportunity as Elevé reads it, beside the resume it builds, scanned. */
function Preview() {
  return (
    <figure className="hero-shot" aria-label="Elevé reading a Platform Engineer posting and building a resume from the sample profile">
      <div className="hero-shot__opp" aria-hidden="true">
        <p className="hero-shot__company">Brightwave</p>
        <p className="hero-shot__title">Platform Engineer</p>
        <ul className="hero-shot__asks">
          {ASKS.map((a, i) => (
            <li key={i}>
              <span>{a.text}</span>
              <span className={a.mark === "in" ? "tag tag--in" : "tag tag--out"}>{a.mark === "in" ? "In your library" : "Partly"}</span>
            </li>
          ))}
        </ul>
        <p className="hero-shot__read">
          <span className="num">4</span> of 7 asks backed by your library. 12 lines chosen, closest matches first.
        </p>
      </div>
      <div className="hero-shot__desk" aria-hidden="true">
        <div className="hero-shot__scan">
          <p className="scan__figure num">79</p>
          <p>
            <strong>ATS scan: Good</strong>
            <span>Reads cleanly. 3 notes worth a look.</span>
          </p>
        </div>
        <div className="doc hero-shot__doc">
          <p className="doc__name">Alex Rivera</p>
          <p className="doc__headline">Senior Full-Stack Engineer</p>
          <div className="doc__section">
            <h2>Experience</h2>
            <div className="doc__role">
              <strong>Senior Software Engineer</strong>
              <span>Mar 2022 – Present</span>
            </div>
            <p className="doc__org">Northwind Analytics</p>
            <ul className="hero-shot__lines">
              <li className="is-match">Introduced Docker-based CI pipelines, reducing release time from 2 days to 30 minutes.</li>
              <li>Mentored 4 junior engineers through code reviews and pairing sessions.</li>
            </ul>
            <div className="doc__role">
              <strong>Software Engineer</strong>
              <span>Jun 2019 – Feb 2022</span>
            </div>
            <p className="doc__org">Bluefin Labs</p>
            <ul className="hero-shot__lines">
              <li className="is-match">Automated infrastructure provisioning with Bash and Ansible scripts.</li>
              <li>Built REST APIs in Express serving 2M requests per day with 99.9% uptime.</li>
            </ul>
          </div>
          <div className="doc__section">
            <h2>Skills</h2>
            <p>CI/CD, Bash, Linux, AWS, JavaScript, Node.js, React, PostgreSQL, Docker, Ansible</p>
          </div>
        </div>
      </div>
      <figcaption>The sample profile in the app against a real posting. The marks, the lines and the score are Elevé&apos;s own output.</figcaption>
    </figure>
  );
}

export default function Home() {
  return (
    <main>
      <section className="container hero">
        <div className="hero__copy">
          <h1>
            Paste a job.
            <br />
            <span>Get a resume that answers it.</span>
          </h1>
          <p className="hero__lead">
            Elevé reads the posting, picks the lines from your own experience that answer it, and lays out a resume and cover letter you can change right on the page. Then it scans them the way an applicant tracking system would.
          </p>
          <div className="hero__actions">
            <a href="/app/" className="btn btn--primary btn--lg">
              Open the app <Arrow />
            </a>
            <a href="/scan/" className="btn btn--lg">
              Scan a resume
            </a>
          </div>
          <p className="hero__meta">Free · On your device · No account · Open source</p>
        </div>
        <Preview />
      </section>

      <section id="how" className="container band">
        <p className="kicker">How it works</p>
        <h2 className="band__title">Your experience, chosen for this job. Never invented.</h2>
        <ol className="steps-row">
          {STEPS.map((s, i) => (
            <li key={s.title}>
              <span className="steps-row__n num">{i + 1}</span>
              <h3>{s.title}</h3>
              <p>{s.body}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="container band pair">
        <article className="panel">
          <h2>A resume and a cover letter, as paper</h2>
          <p>
            Both documents are white pages in every theme, laid out the way they&apos;ll print. The letter is built from your own paragraphs and your best lines, with the role and company filled in.
          </p>
          <div className="doc doc--letter panel__doc" aria-hidden="true">
            <p>Dear Brightwave hiring team,</p>
            <p>
              As Senior Software Engineer at Northwind Analytics, I introduced Docker-based CI pipelines, reducing release time from 2 days to 30 minutes.
            </p>
          </div>
          <p className="panel__foot">Download PDF, Word or plain text, for both.</p>
        </article>
        <article className="panel">
          <h2>Seven themes</h2>
          <p>Pick the room you work in. The documents stay white paper in all of them.</p>
          <ul className="theme-strip">
            {THEMES.map((t) => (
              <li key={t.id}>
                <span className="theme-strip__chip" data-theme={t.id} aria-hidden="true">
                  <span />
                </span>
                <span>
                  <strong>{t.name}</strong>
                  <span>{t.note}</span>
                </span>
              </li>
            ))}
          </ul>
        </article>
      </section>

      <section className="container band pair">
        <article className="panel">
          <h2>Bring the experience you have</h2>
          <p>
            Import your current resume as a PDF or Word file, import a career library file, or type it in. Your library holds every role, line, project and skill, each marked ready, for review or planned, and only ready lines reach a resume.
          </p>
          <a href="/app/library-format/" className="link-arrow">
            The career library format <Arrow />
          </a>
        </article>
        <article className="panel">
          <h2>On iPhone too</h2>
          <p>
            The iPhone app has the same four screens and runs the same engine, so a posting reads the same on both. It&apos;s on its way to the App Store. Move your work across with a backup file.
          </p>
        </article>
      </section>

      <section id="private" className="private">
        <div className="container private__in">
          <div>
            <p className="kicker">Private</p>
            <h2 className="band__title">Nothing leaves your device.</h2>
            <p className="private__lead">
              Elevé is a static site with no backend. Your library and every opportunity stay in this browser, and only go elsewhere when you download or share them yourself.
            </p>
            <a href="/privacy/" className="link-arrow">
              Read the privacy policy <Arrow />
            </a>
          </div>
          <dl className="private__list">
            {PRIVATE.map(([t, b]) => (
              <div key={t}>
                <dt>{t}</dt>
                <dd>{b}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <section className="container band">
        <div className="callout">
          <div>
            <h2>Already have a resume?</h2>
            <p>Drop in a PDF or Word file and a posting to see how an applicant tracking system reads it, with a score and specific fixes. Your browser reads the file; nothing is uploaded.</p>
          </div>
          <a href="/scan/" className="btn btn--lg">
            Scan a resume <Arrow />
          </a>
        </div>
      </section>

      <section id="hire-me" className="container band">
        <div className="hire">
          <div className="hire__main">
            <p className="kicker">Hire me</p>
            <h2 className="band__title">Like how this works? I&apos;m looking for my next team.</h2>
            <p className="hire__tagline">
              {MAKER.tagline.map((l) => (
                <span key={l}>{l}</span>
              ))}
            </p>
            <p className="hire__who">
              {MAKER.name} · {MAKER.role}
            </p>
            <p className="hire__avail">{MAKER.availability}</p>
            <p className="hire__pitch">{MAKER.pitch}</p>
            <ul className="hire__chips" aria-label="Strengths">
              {MAKER.strengths.map((t) => (
                <li key={t} className="tag">
                  {t}
                </li>
              ))}
            </ul>
            <div className="hero__actions">
              <a href={contactHref()} target="_blank" rel="noreferrer" className="btn btn--primary btn--lg">
                Let&apos;s talk <Arrow />
              </a>
              <a href={REPO} target="_blank" rel="noreferrer" className="btn btn--lg">
                Read the code
              </a>
            </div>
          </div>
          <ul className="hire__links" aria-label="Where to find me">
            {makerLinks().map((l) => (
              <li key={l.label}>
                <a href={l.href} target="_blank" rel="noreferrer">
                  <span>
                    <strong>{l.label}</strong>
                    <span>{l.note}</span>
                  </span>
                  <Arrow />
                </a>
              </li>
            ))}
          </ul>
          <div className="hire__projects">
            <h3>More of my projects</h3>
            <ul>
              {MAKER.projects.map((p) => (
                <li key={p.label}>
                  <a href={p.href} target="_blank" rel="noreferrer">
                    <strong>{p.label}</strong>
                    <span>{p.note}</span>
                    {p.credit && <small>{p.credit}</small>}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      <section className="container band faq">
        <h2 className="band__title">Questions</h2>
        <div className="faq__list">
          {FAQ.map((f) => (
            <details key={f.q}>
              <summary>
                {f.q}
                <svg aria-hidden="true" viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                  <path d="M8 3v10M3 8h10" />
                </svg>
              </summary>
              <p>{f.a}</p>
            </details>
          ))}
        </div>
      </section>

      <section className="container band">
        <div className="callout callout--accent">
          <h2>Have a posting open in another tab?</h2>
          <a href="/app/" className="btn btn--primary btn--lg">
            Open the app <Arrow />
          </a>
        </div>
      </section>
    </main>
  );
}

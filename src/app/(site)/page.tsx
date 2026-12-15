import Link from "next/link";
import { PacketDemo } from "@/components/site/PacketDemo";
import { MAKER, contactHref, makerLinks } from "@/lib/maker";

const REPO = "https://github.com/ba5eem/Eleve";

const LANES = [
  {
    title: "Shown",
    tone: "bg-st-resume",
    dot: "bg-good",
    body: "A line on your resume backs it. Elevé picks your strongest lines for this job and keeps your wording.",
  },
  {
    title: "Partly",
    tone: "bg-st-send",
    dot: "bg-tangerine",
    body: "You list it as a skill, or you've done something related. Add a line to your library to show it properly.",
  },
  {
    title: "Missing",
    tone: "bg-sand",
    dot: "bg-bad",
    body: "Nothing in your library backs it, so it stays off the page. Elevé never writes experience for you.",
  },
];

const PRIVATE = [
  ["No AI", "Matching and scoring run in your browser with fixed rules. Nothing goes to an AI service."],
  ["No account", "There's no sign-up and no server that knows who you are."],
  ["No analytics", "No cookies, trackers, ads or third-party scripts."],
  ["Works offline", "Add it to your home screen and it keeps working without a connection."],
  ["Your backup", "Download your library and applications as one file, and restore it on another device."],
  ["Open source", "Every rule that picks a line or sets the fit is in the code on GitHub."],
];

const FAQ = [
  {
    q: "Is it really free?",
    a: "Yes. There are no ads, no in-app purchases, no premium tier and no sign-up. Elevé is a static website with no servers to pay for, so it doesn't need to make money. The code is open source.",
  },
  {
    q: "Where is my data stored?",
    a: "Only on your device, in your browser's built-in database, called IndexedDB. There's no account and no server. To move your work to another device, download a backup from the career library and restore the file there.",
  },
  {
    q: "Will it make up experience to match the job?",
    a: "No. Elevé only picks, orders and lets you reword lines you've written in your career library. A requirement that nothing backs is marked missing and left off the resume. If you do have the experience, add a line for it and it can be used from then on.",
  },
  {
    q: "What does the fit number mean?",
    a: "It's 65% requirement coverage and 35% keywords: how many of the posting's requirements your resume shows, and how many of its keywords your lines back up. Both come from fixed rules you can read on GitHub. The number doesn't predict how an employer's system will rank you.",
  },
  {
    q: "Does it use AI or send my resume to one?",
    a: "No. Reading the posting, matching and scoring all run on your device with dictionaries, skill families and published rules. Elevé sends nothing to an AI service or anywhere else.",
  },
  {
    q: "I used Elevé before. Is my old work still there?",
    a: "Yes. The first time you open the new version, Elevé turns your old resumes into a career library, and each one that had a job posting becomes an application. Your old data also stays where it was.",
  },
  {
    q: "Can I use it on my phone?",
    a: "Yes. The site works on any phone, and you can add it to your home screen. An iPhone app is on the way.",
  },
];

function Arrow({ className = "" }: { className?: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 16 16" className={`h-4 w-4 ${className}`} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 8h10M9 4l4 4-4 4" />
    </svg>
  );
}

export default function Landing() {
  return (
    <main>
      {/* Hero: the promise, then the picture that proves it */}
      <section className="mx-auto max-w-[1320px] px-5 pt-8 pb-16 sm:px-8 lg:pt-12 lg:pb-24">
        <div className="flex flex-col gap-8 lg:flex-row lg:items-end lg:justify-between lg:gap-12">
          <h1 className="display text-[clamp(3rem,8.4vw,6rem)] leading-[0.92] tracking-[-0.03em]">
            Paste a job.
            <br />
            Get the packet.
          </h1>
          <div className="max-w-[400px] lg:pb-2">
            <p className="text-lg leading-relaxed">
              A tailored resume and cover letter from your own experience, in one step. Every line points back to what the job asked for.
            </p>
            <div className="mt-6 flex flex-wrap gap-2.5">
              <Link href="/app/" className="btn btn-go min-h-12 gap-2 px-5 text-[15px] font-bold">
                Start an application <Arrow />
              </Link>
              <Link href="/scan/" className="btn min-h-12 px-5 text-[15px] font-bold">
                Scan my resume
              </Link>
            </div>
            <p className="label-quiet mt-3">Free · On your device · No AI · No account</p>
            <p className="mt-3 inline-flex items-center gap-2 rounded-full bg-tangerine/15 px-3 py-1 text-sm font-semibold text-tangerine-ink">
              <span aria-hidden="true" className="size-2 rounded-full bg-tangerine" />
              iPhone app coming soon
            </p>
          </div>
        </div>
        <PacketDemo />
        <p className="mt-6 text-sm text-muted lg:mt-4">
          The sample profile in the app, Alex Rivera, against a real posting. The fit and every line come from Elevé&apos;s own rules.
        </p>
      </section>

      {/* How it decides */}
      <section id="how" className="mx-auto max-w-[1320px] scroll-mt-6 px-5 py-16 sm:px-8 lg:py-24">
        <h2 className="display text-[clamp(2.4rem,5.4vw,4rem)] leading-[0.95] tracking-[-0.03em]">
          Shown, partly, missing.
          <br />
          <span className="text-muted">Never invented.</span>
        </h2>
        <p className="mt-6 max-w-[62ch] text-lg leading-relaxed text-muted">
          Your career library is the only source. Elevé reads the posting, checks each requirement against what you&apos;ve written, and sorts it
          into one of three lanes.
        </p>
        <ul className="mt-10 grid gap-4 md:grid-cols-3">
          {LANES.map((l) => (
            <li key={l.title} className={`tile p-6 sm:p-7 ${l.tone}`}>
              <p className="flex items-center gap-2 font-bold">
                <span aria-hidden="true" className={`h-2.5 w-2.5 rounded-full ${l.dot}`} />
                {l.title}
              </p>
              <p className="mt-2 leading-relaxed text-muted">{l.body}</p>
            </li>
          ))}
        </ul>
        <p className="mt-6 max-w-[62ch] text-muted">
          The fit is 65% requirement coverage and 35% keywords your lines back up. Saying a keyword twice adds nothing.
        </p>
      </section>

      {/* The rest of the packet */}
      <section className="mx-auto max-w-[1320px] px-5 pb-16 sm:px-8 lg:pb-24">
        <h2 className="display max-w-[16ch] text-[clamp(2rem,4vw,3rem)] leading-[1] tracking-[-0.02em]">Everything you send, and what happens after</h2>
        <div className="mt-10 grid gap-4 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
          <article className="tile bg-st-letter p-6 sm:p-8">
            <h3 className="display text-[clamp(1.8rem,3vw,2.5rem)] leading-[1]">A letter in your voice</h3>
            <p className="mt-3 max-w-[52ch] leading-relaxed text-muted">
              Write your opening, body and closing paragraphs once, in your library. Elevé picks the ones that fit each job and fills in the role
              and company. Until you write your own, it uses a plain template built from your best lines.
            </p>
            <div className="paper mt-6 rounded-md bg-white p-5 font-[Helvetica,Arial,sans-serif] text-[13px] leading-relaxed text-[#1c1b19] sm:p-6">
              <p>Dear Brightwave hiring team,</p>
              <p className="mt-2">
                I&apos;m applying for the Platform Engineer position at Brightwave. As Senior Software Engineer at Northwind Analytics, I introduced
                Docker-based CI pipelines, reducing release time from 2 days to 30 minutes.
              </p>
            </div>
          </article>
          <div className="grid gap-4">
            <article className="tile bg-st-send p-6 sm:p-8">
              <h3 className="display text-[clamp(1.8rem,3vw,2.5rem)] leading-[1]">Copy, PDF, Word, email or share</h3>
              <p className="mt-3 leading-relaxed text-muted">
                Single-column files that applicant tracking systems can read. Elevé keeps the packet exactly as you sent it, next to the posting.
              </p>
            </article>
            <article className="tile bg-sand p-6 sm:p-8">
              <h3 className="display text-[clamp(1.8rem,3vw,2.5rem)] leading-[1]">Saved, applied, interviewing</h3>
              <p className="mt-3 leading-relaxed text-muted">
                Every application on one board, with notes, a timeline and a nudge when it&apos;s time to follow up.
              </p>
            </article>
          </div>
        </div>
        <p className="mt-6 max-w-[62ch] text-muted">
          Want a different line? Tap it on the resume to swap in another of yours, reword it or hide it. The fit updates as you go.
        </p>
      </section>

      {/* Private */}
      <section id="private" className="scroll-mt-6 bg-sand">
        <div className="mx-auto grid max-w-[1320px] gap-10 px-5 py-16 sm:px-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] lg:gap-16 lg:py-24">
          <div>
            <h2 className="display text-[clamp(2.4rem,5vw,4rem)] leading-[0.95] tracking-[-0.03em]">Nothing leaves your device.</h2>
            <p className="mt-5 max-w-[48ch] text-lg leading-relaxed text-muted">
              Elevé is a static site with no backend. Your library and every application live in this browser, and only go elsewhere when you
              export or share them yourself.
            </p>
            <Link href="/privacy/" className="mt-6 inline-flex items-center gap-1.5 font-semibold text-accent underline-offset-4 hover:underline">
              Read the privacy policy <Arrow />
            </Link>
          </div>
          <dl className="grid gap-x-10 sm:grid-cols-2">
            {PRIVATE.map(([t, b]) => (
              <div key={t} className="border-t border-rule py-5">
                <dt className="font-bold">{t}</dt>
                <dd className="mt-1 leading-relaxed text-muted">{b}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      {/* Scanner */}
      <section className="mx-auto max-w-[1320px] px-5 py-16 sm:px-8 lg:py-24">
        <div className="tile flex flex-col gap-6 bg-surface p-6 sm:p-10 md:flex-row md:items-center md:justify-between">
          <div className="max-w-[56ch]">
            <h2 className="display text-[clamp(1.8rem,3.4vw,2.75rem)] leading-[1]">Already have a resume?</h2>
            <p className="mt-3 leading-relaxed text-muted">
              Drop in a PDF or Word file and a posting to see how an applicant tracking system reads it, with a score and specific fixes. Your
              browser reads the file, and nothing is uploaded.
            </p>
          </div>
          <Link href="/scan/" className="btn min-h-12 shrink-0 gap-2 self-start px-5 text-[15px] font-bold md:self-auto">
            Scan my resume <Arrow />
          </Link>
        </div>
      </section>

      {/* Hire me */}
      <section id="hire-me" className="mx-auto max-w-[1320px] scroll-mt-6 px-5 pb-16 sm:px-8 lg:pb-24">
        <div className="tile bg-accent p-6 text-on-accent sm:p-10 lg:p-12">
          <div className="grid gap-10 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
            <div>
              <h2 className="display text-[clamp(2rem,4.4vw,3.5rem)] leading-[0.98] tracking-[-0.02em]">
                Like how this works? I&apos;m looking for my next team.
              </h2>
              <p className="mt-5 text-xl font-semibold leading-snug">
                {MAKER.tagline.map((l) => (
                  <span key={l} className="block">{l}</span>
                ))}
              </p>
              <p className="mt-5 font-semibold">
                {MAKER.name} · {MAKER.role}
              </p>
              <p className="mt-1 text-sm opacity-85">{MAKER.availability}</p>
              <p className="mt-5 max-w-[64ch] leading-relaxed opacity-85">{MAKER.pitch}</p>
              <ul className="mt-5 flex flex-wrap gap-1.5" aria-label="Strengths">
                {MAKER.strengths.map((t) => (
                  <li key={t} className="rounded-full bg-on-accent/10 px-3 py-1 text-sm">
                    {t}
                  </li>
                ))}
              </ul>
              <div className="mt-8 flex flex-wrap gap-2.5">
                <a href={contactHref()} target="_blank" rel="noreferrer" className="btn btn-go min-h-12 gap-2 px-5 text-[15px] font-bold">
                  Let&apos;s talk <Arrow />
                </a>
                <a href={REPO} target="_blank" rel="noreferrer" className="btn min-h-12 bg-on-accent/10 px-5 text-[15px] font-bold text-on-accent hover:bg-on-accent/20">
                  Read the code
                </a>
              </div>
            </div>
            <ul className="grid content-start gap-2.5" aria-label="Where to find me">
              {makerLinks().map((l) => (
                <li key={l.label}>
                  <a href={l.href} target="_blank" rel="noreferrer" className="group flex items-center gap-3 rounded-[14px] bg-on-accent/10 px-4 py-3 hover:bg-on-accent/15">
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold">{l.label}</span>
                      <span className="block text-sm opacity-80">{l.note}</span>
                    </span>
                    <Arrow className="opacity-70 transition-transform group-hover:translate-x-0.5" />
                  </a>
                </li>
              ))}
            </ul>
          </div>
          <div className="mt-10 border-t border-on-accent/20 pt-8">
            <h3 className="font-semibold">More of my projects</h3>
            <ul className="mt-4 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
              {MAKER.projects.map((p) => (
                <li key={p.label}>
                  <a href={p.href} target="_blank" rel="noreferrer" className="block h-full rounded-[14px] bg-on-accent/10 p-4 hover:bg-on-accent/15">
                    <span className="block font-semibold">{p.label}</span>
                    <span className="mt-0.5 block text-sm opacity-80">{p.note}</span>
                    {p.credit && <span className="mt-3 block text-xs opacity-75">{p.credit}</span>}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* Questions */}
      <section className="mx-auto max-w-[1320px] px-5 pb-16 sm:px-8 lg:pb-24">
        <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] lg:gap-16">
          <h2 className="display text-[clamp(2rem,4vw,3rem)] leading-[1]">Questions</h2>
          <div className="border-b border-rule">
            {FAQ.map((f) => (
              <details key={f.q} className="group border-t border-rule [&_summary::-webkit-details-marker]:hidden">
                <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 py-4 text-lg font-semibold">
                  {f.q}
                  <svg aria-hidden="true" viewBox="0 0 16 16" className="h-4 w-4 shrink-0 text-muted transition-transform group-open:rotate-45" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                    <path d="M8 3v10M3 8h10" />
                  </svg>
                </summary>
                <p className="max-w-[68ch] pb-5 leading-relaxed text-muted">{f.a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* Last call */}
      <section className="mx-auto max-w-[1320px] px-5 pb-16 sm:px-8 lg:pb-24">
        <div className="tile flex flex-col gap-6 bg-st-posting p-6 sm:p-10 md:flex-row md:items-center md:justify-between">
          <h2 className="display max-w-[18ch] text-[clamp(2rem,4vw,3rem)] leading-[1]">Have a posting open in another tab?</h2>
          <Link href="/app/" className="btn btn-go min-h-12 shrink-0 gap-2 self-start px-5 text-[15px] font-bold md:self-auto">
            Start an application <Arrow />
          </Link>
        </div>
      </section>
    </main>
  );
}

import Link from "next/link";
import { HeroDemo } from "@/components/site/HeroDemo";
import { Reveal } from "@/components/site/Reveal";
import { MAKER, contactHref, makerLinks } from "@/lib/maker";

const REPO = "https://github.com/ba5eem/Eleve";

const FEATURES = [
  { icon: "🎯", title: "Understands the job", body: "Paste a posting and Elevé pulls out the title, company, skills, years and education, sorted into required, part of the role, and nice to have. Fix anything it got wrong, or just continue." },
  { icon: "🔎", title: "Finds your evidence", body: "Each requirement is matched to the roles, achievements and projects that support it, with the reason shown. Confirm what fits and dismiss what doesn't." },
  { icon: "💬", title: "Asks, never invents", body: "For gaps, Elevé asks one question at a time. Pick an achievement you already have, write a new one, or skip. Nothing is added that you didn't write." },
  { icon: "✍️", title: "Refine section by section", body: "Summary, experience, skills, projects and education, each with suggestions and strengths. A suggestion is only offered if it improves the result." },
  { icon: "📊", title: "Scores you can read", body: "Job alignment and resume readiness are measured separately, and every change says why it moved. Repeating a keyword never adds points." },
  { icon: "📚", title: "A career library that grows", body: "Your facts are kept once, separately from the wording you tailor for each job. Duplicates are caught, and every application starts further ahead." },
  { icon: "📄", title: "Clean PDF and Word files", body: "Single-column, text-based files that applicant tracking systems can usually parse. Also Markdown and plain text, plus a saved version of each one." },
  { icon: "🗂️", title: "Track every application", body: "See where each application stands, from draft and ready to applied, interviewing, offer or closed, and pick up any of them where you left off." },
];

const STEPS = [
  { n: "1", title: "Paste the job", body: "Elevé reads the posting and shows what it understood. The original is kept with the application." },
  { n: "2", title: "See your matches", body: "Strong matches, partial ones, transferable skills and honest gaps, each backed by your own experience." },
  { n: "3", title: "Build your story", body: "Answer short questions about the gaps with real examples, or skip them. New examples can be saved for next time." },
  { n: "4", title: "Refine and export", body: "Polish each section, review alignment from start to finish, and download a clean PDF or Word file." },
];

const FAQ = [
  {
    q: "Is it really free?",
    a: "Yes. Free is a core feature, not a trial. No ads, no in-app purchases, no premium tier, no paywalled features and no sign-up, on the web and on iPhone. Elevé is a static website with no servers to pay for, so there's nothing to monetize. The code is open source.",
  },
  {
    q: "Where is my data stored?",
    a: "On your device and nowhere else: in your browser's own database (IndexedDB) on the web, and in the app's private storage on iPhone. There's no account and no server. Use Download backup in the career library to save a file you can restore on another device. Share links carry the resume inside the link itself, after the #, which browsers never send to a server.",
  },
  {
    q: "Will it make up experience to match the job?",
    a: "No. Elevé only rearranges and words what you've told it. When a requirement has no evidence, it asks whether you have an example and lets you skip. Gaps are normal, and the score never blocks you from finishing.",
  },
  {
    q: "What do the scores mean?",
    a: "Job alignment estimates how well your resume shows what the posting asks for: requirement coverage, plus keywords backed by your experience. Resume readiness checks formatting and content quality. Both are estimates from fixed rules you can read on GitHub, not a prediction of how any employer's system will rank you.",
  },
  {
    q: "Does it use AI or send my resume to one?",
    a: "No. Matching and scoring run on your device with dictionaries, skill families and transparent rules. Nothing is sent to an AI service or anywhere else.",
  },
  {
    q: "I used Elevé before. Is my old work still there?",
    a: "Yes. The first time you open the new version, your resumes are turned into a career library, and any resume that had a job posting becomes an application with its original saved as version 1. Your old data is left in place as well.",
  },
  {
    q: "Can I use it on my phone?",
    a: "Yes. The site works on any phone and can be added to your home screen. An iPhone app with the same guided flow is on the way.",
  },
];

export default function Landing() {
  return (
    <main>
      {/* Hero */}
      <section className="relative overflow-hidden bg-[#0b0d17] text-white">
        <div className="rt-grid-bg absolute inset-0" />
        <div className="absolute -top-40 left-1/2 h-[36rem] w-[36rem] -translate-x-1/2 rounded-full bg-indigo-600/30 blur-3xl rt-glow" />
        <div className="absolute top-40 -right-32 h-80 w-80 rounded-full bg-fuchsia-600/25 blur-3xl rt-glow" />
        <div className="relative mx-auto grid max-w-6xl grid-cols-[minmax(0,1fr)] items-center gap-14 px-6 pt-36 pb-24 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] lg:pt-44 lg:pb-32">
          <div className="rt-fade-up">
            <p className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3 py-1 text-xs font-medium text-white/80">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" /> Free · No ads · No tracking · Open source
            </p>
            <h1 className="mt-6 text-[2.6rem] leading-[1.05] font-bold tracking-tight sm:text-6xl lg:text-[3.7rem]">
              Found a job you want?
              <br />
              <span className="rt-gradient-text">Show them it fits.</span>
            </h1>
            <p className="mt-6 max-w-xl text-lg leading-relaxed text-white/70">
              <em className="font-serif not-italic">Elevé</em> (French for “elevated”) walks you from a job posting to a tailored resume:
              it finds the experience you already have that fits, asks about the gaps instead of inventing anything, and explains every
              change. Each application makes the next one easier.
            </p>
            <div className="mt-9 flex flex-wrap gap-3">
              <Link href="/app/" className="rounded-xl bg-white px-6 py-3 text-base font-semibold text-[#0b0d17] shadow-lg shadow-indigo-500/20 transition hover:-translate-y-0.5 hover:bg-white/90">
                Start an application →
              </Link>
              <Link href="/scan/" className="rounded-xl border border-white/20 bg-white/5 px-6 py-3 text-base font-semibold text-white transition hover:-translate-y-0.5 hover:bg-white/10">
                Scan my resume
              </Link>
            </div>
            <p className="mt-6 text-sm text-white/50">No sign-up. Everything stays on your device.</p>
          </div>
          <div className="rt-fade-up" style={{ animationDelay: "150ms" }}>
            <HeroDemo />
          </div>
        </div>
      </section>


      {/* Why */}
      <section className="mx-auto max-w-4xl px-6 py-24 text-center">
        <Reveal>
          <p className="text-sm font-semibold tracking-wider text-accent uppercase">Why it matters</p>
          <h2 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl">A strong fit is easy to miss on paper.</h2>
          <p className="mx-auto mt-5 max-w-2xl text-lg leading-relaxed text-muted">
            Recruiters and applicant tracking systems look for what the posting asks for. Your best evidence is often buried in an old
            role or left out. Elevé connects each requirement to something you've actually done, so tailoring an application takes
            minutes and stays honest.
          </p>
        </Reveal>
      </section>

      {/* Features */}
      <section id="features" className="scroll-mt-24 bg-surface py-24">
        <div className="mx-auto max-w-6xl px-6">
          <Reveal className="text-center">
            <p className="text-sm font-semibold tracking-wider text-accent uppercase">Features</p>
            <h2 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl">A guided path from posting to resume</h2>
          </Reveal>
          <div className="mt-14 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {FEATURES.map((f, i) => (
              <Reveal key={f.title} delay={(i % 4) * 80}>
                <div className="group h-full rounded-2xl border border-line bg-bg p-6 transition hover:-translate-y-1 hover:border-accent/40 hover:shadow-xl hover:shadow-accent/5">
                  <div className="grid h-11 w-11 place-items-center rounded-xl bg-accent-soft text-xl">{f.icon}</div>
                  <h3 className="mt-4 font-semibold">{f.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-muted">{f.body}</p>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* How it works */}
      <section className="mx-auto max-w-6xl px-6 py-24">
        <Reveal className="text-center">
          <p className="text-sm font-semibold tracking-wider text-accent uppercase">How it works</p>
          <h2 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl">From job posting to tailored resume, step by step</h2>
        </Reveal>
        <div className="mt-14 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map((s, i) => (
            <Reveal key={s.n} delay={i * 120}>
              <div className="relative h-full rounded-2xl border border-line bg-surface p-7">
                <span className="text-5xl font-bold text-accent/20">{s.n}</span>
                <h3 className="mt-2 text-lg font-semibold">{s.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted">{s.body}</p>
              </div>
            </Reveal>
          ))}
        </div>
      </section>

      {/* Scanner CTA */}
      <section className="px-6">
        <Reveal>
          <div className="relative mx-auto max-w-6xl overflow-hidden rounded-3xl bg-gradient-to-br from-indigo-600 via-violet-600 to-fuchsia-600 p-10 text-white sm:p-14">
            <div className="rt-grid-bg absolute inset-0 opacity-60" />
            <div className="relative flex flex-col items-start gap-6 md:flex-row md:items-center md:justify-between">
              <div className="max-w-2xl">
                <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">Free ATS resume scanner</h2>
                <p className="mt-3 text-lg text-white/80">
                  Already have a resume? Drop in a PDF or Word file, paste a job posting, and see a score with suggested fixes. Your file is read in
                  your browser and never uploaded.
                </p>
              </div>
              <Link href="/scan/" className="shrink-0 rounded-xl bg-white px-6 py-3 font-semibold text-indigo-700 shadow-lg transition hover:-translate-y-0.5">
                Scan my resume →
              </Link>
            </div>
          </div>
        </Reveal>
      </section>

      {/* Privacy */}
      <section id="privacy" className="mx-auto max-w-6xl scroll-mt-24 px-6 py-24">
        <div className="grid items-center gap-12 lg:grid-cols-2">
          <Reveal>
            <p className="text-sm font-semibold tracking-wider text-accent uppercase">Private by design</p>
            <h2 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl">No data collected. No account. No catch.</h2>
            <p className="mt-5 text-lg leading-relaxed text-muted">
              Elevé is a static site with no backend at all. Everything you type is stored on your own device, and you can back it up or
              export it any time. Nobody else sees it.
            </p>
            <Link href="/privacy/" className="mt-6 inline-flex font-semibold text-accent hover:underline">
              Read the privacy policy →
            </Link>
          </Reveal>
          <Reveal delay={120}>
            <ul className="grid gap-3 sm:grid-cols-2">
              {[
                ["🔒", "Stays on your device", "Saved in your browser's built-in database. Nothing is uploaded."],
                ["🚫", "No data collected", "No analytics, no cookies, no trackers, no third-party scripts. Nothing to sell."],
                ["💸", "Free forever", "No in-app purchases, no premium tier, no paywall. Every feature is free."],
                ["✈️", "Works offline", "Install it to your home screen and use it anywhere."],
              ].map(([icon, title, body]) => (
                <li key={title} className="rounded-2xl border border-line bg-surface p-5">
                  <span className="text-2xl">{icon}</span>
                  <p className="mt-2 font-semibold">{title}</p>
                  <p className="mt-1 text-sm text-muted">{body}</p>
                </li>
              ))}
            </ul>
          </Reveal>
        </div>
      </section>

      {/* How it's built */}
      <section className="bg-[#0b0d17] py-24 text-white">
        <div className="mx-auto max-w-6xl px-6">
          <div className="grid gap-12 lg:grid-cols-2">
            <Reveal>
              <p className="text-sm font-semibold tracking-wider text-indigo-300 uppercase">How it's built</p>
              <h2 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl">Open source, fast, and refreshingly simple</h2>
              <p className="mt-5 text-lg leading-relaxed text-white/70">
                Elevé is a fully static Next.js app. Job parsing, evidence matching, scoring and document export all run
                client-side in plain TypeScript with no AI service, so pages load quickly and keep working offline. The same engine and
                flow power the iPhone app.
              </p>
              <a href={REPO} target="_blank" rel="noreferrer" className="mt-8 inline-flex rounded-xl border border-white/20 bg-white/5 px-5 py-2.5 font-semibold hover:bg-white/10">
                View the source on GitHub →
              </a>
            </Reveal>
            <Reveal delay={120}>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {[
                  ["Next.js 16", "static export"],
                  ["React 19", "UI"],
                  ["TypeScript", "end to end"],
                  ["Tailwind CSS", "styling"],
                  ["pdf.js + jsPDF", "read & write PDFs"],
                  ["docx", "Word export"],
                  ["Zustand", "local state"],
                  ["Expo", "iPhone app"],
                  ["Azure Static Web Apps", "hosting + CI/CD"],
                ].map(([name, what]) => (
                  <div key={name} className="rounded-xl border border-white/10 bg-white/[0.04] p-4">
                    <p className="text-sm font-semibold">{name}</p>
                    <p className="text-xs text-white/50">{what}</p>
                  </div>
                ))}
              </div>
            </Reveal>
          </div>
        </div>
      </section>

      {/* Hire me */}
      <section id="hire-me" className="scroll-mt-24 px-6 py-24">
        <Reveal>
          <div className="relative mx-auto max-w-5xl overflow-hidden rounded-3xl bg-gradient-to-br from-indigo-600 via-violet-600 to-fuchsia-600 p-px">
            <div className="relative rounded-[calc(1.5rem-1px)] bg-[#0b0d17] p-8 text-white sm:p-12">
              <div className="pointer-events-none absolute -top-24 -right-24 h-64 w-64 rounded-full bg-fuchsia-500/30 blur-3xl" />
              <div className="relative grid gap-10 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:items-center">
                <div>
                  <p className="text-sm font-semibold tracking-wider text-indigo-300 uppercase">Designed by {MAKER.name} · Hire me</p>
                  <h2 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl">Like how this works? I&apos;m looking for my next team.</h2>
                  <p className="mt-3 font-medium text-white/85">{MAKER.role}</p>
                  <p className="mt-1 inline-flex items-center gap-2 text-sm text-emerald-300">
                    <span className="h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_8px] shadow-emerald-400" />
                    {MAKER.availability}
                  </p>
                  <p className="mt-5 leading-relaxed text-white/70">{MAKER.pitch}</p>
                  <div className="mt-5 flex flex-wrap gap-1.5">
                    {MAKER.strengths.map((t) => (
                      <span key={t} className="rounded-full border border-white/15 bg-white/[0.06] px-2.5 py-0.5 text-xs text-white/80">{t}</span>
                    ))}
                  </div>
                  <div className="mt-8 flex flex-wrap gap-3">
                    <a href={contactHref()} target="_blank" rel="noreferrer" className="inline-flex rounded-xl bg-white px-5 py-2.5 font-semibold text-[#0b0d17] hover:bg-white/90">
                      Let&apos;s talk →
                    </a>
                    <a href={REPO} target="_blank" rel="noreferrer" className="inline-flex rounded-xl border border-white/20 bg-white/5 px-5 py-2.5 font-semibold hover:bg-white/10">
                      Read the code
                    </a>
                  </div>
                </div>
                <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1">
                  {makerLinks().map((l) => (
                    <li key={l.label}>
                      <a
                        href={l.href}
                        target="_blank"
                        rel="noreferrer"
                        className="group flex items-center gap-3 rounded-xl border border-white/10 bg-white/[0.04] p-3 transition hover:border-white/30 hover:bg-white/[0.08]"
                      >
                        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-white/10 text-sm font-bold">{l.icon}</span>
                        <span className="min-w-0 flex-1">
                          <span className="block font-semibold">{l.label}</span>
                          <span className="block truncate text-xs text-white/50">{l.note}</span>
                        </span>
                        <span className="text-white/40 transition group-hover:translate-x-0.5 group-hover:text-white">→</span>
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="relative mt-10 border-t border-white/10 pt-8">
                <p className="text-sm font-semibold tracking-wider text-white/50 uppercase">More of my projects</p>
                <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  {MAKER.projects.map((l) => (
                    <li key={l.label}>
                      <a
                        href={l.href}
                        target="_blank"
                        rel="noreferrer"
                        className="group block h-full rounded-xl border border-white/10 bg-white/[0.04] p-4 transition hover:-translate-y-0.5 hover:border-white/30 hover:bg-white/[0.08]"
                      >
                        <span className="text-2xl">{l.icon}</span>
                        <span className="mt-2 flex items-center justify-between font-semibold">
                          {l.label}
                          <span className="text-white/40 transition group-hover:translate-x-0.5 group-hover:text-white">↗</span>
                        </span>
                        <span className="mt-0.5 block text-xs text-white/55">{l.note}</span>
                        {l.credit && <span className="mt-3 inline-block rounded-full bg-white/[0.07] px-2 py-0.5 text-[11px] text-white/60">{l.credit}</span>}
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </Reveal>
      </section>

      {/* FAQ */}
      <section className="mx-auto max-w-3xl px-6 py-24">
        <Reveal className="text-center">
          <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">Questions</h2>
        </Reveal>
        <div className="mt-10 divide-y divide-line rounded-2xl border border-line bg-surface">
          {FAQ.map((f) => (
            <details key={f.q} className="group p-5 [&_summary::-webkit-details-marker]:hidden">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-semibold">
                {f.q}
                <span className="text-muted transition group-open:rotate-45">＋</span>
              </summary>
              <p className="mt-3 text-sm leading-relaxed text-muted">{f.a}</p>
            </details>
          ))}
        </div>
      </section>

      {/* Final CTA */}
      <section className="px-6 pb-24">
        <Reveal>
          <div className="mx-auto max-w-4xl rounded-3xl border border-line bg-surface p-10 text-center sm:p-14">
            <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">Ready for the next application?</h2>
            <p className="mt-4 text-lg text-muted">Free, private and ready in seconds. No sign-up required.</p>
            <div className="mt-8 flex flex-wrap justify-center gap-3">
              <Link href="/app/" className="btn btn-primary px-6 py-3 text-base">
                Start an application →
              </Link>
              <Link href="/scan/" className="btn px-6 py-3 text-base">
                Try the ATS scanner
              </Link>
            </div>
          </div>
        </Reveal>
      </section>
    </main>
  );
}

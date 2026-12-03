import Link from "next/link";
import { HeroDemo } from "@/components/site/HeroDemo";
import { Reveal } from "@/components/site/Reveal";
import { MAKER, contactHref, makerLinks } from "@/lib/maker";

const REPO = "https://github.com/ba5eem/Eleve";

const FEATURES = [
  { icon: "🎯", title: "Instant job match", body: "Paste any job posting. Elevé pulls out the skills that matter, sorts them into required and nice-to-have, and shows exactly what your resume is missing." },
  { icon: "🧲", title: "Drag-and-drop keywords", body: "Drag a missing keyword into your summary, a bullet, or your skills. Spacing fixes itself. Reorder skills by dragging, too." },
  { icon: "⚡", title: "One-click tailoring", body: "Quick tailor moves your most relevant skills and achievements to the top and aligns your headline with the role, saved as a new version." },
  { icon: "📊", title: "ATS score with real tips", body: "A 0–100 score for keyword coverage, readable contact info, standard sections, quantified results, action verbs and weak phrases, with a fix for each." },
  { icon: "🗂️", title: "Unlimited versions", body: "Keep a master resume and spin off a tailored copy for every application. See every version's score at a glance." },
  { icon: "📚", title: "Content library", body: "Write ten summaries and fifty bullets once. For each new job, Elevé ranks them against the posting so you can drop in the best ones." },
  { icon: "📄", title: "Clean PDF & Word export", body: "Single-column, text-based files that applicant tracking systems can actually read. Also plain text, Markdown and JSON." },
  { icon: "🔗", title: "Share anywhere", body: "Send a read-only link, or share the PDF straight to email, LinkedIn, WhatsApp or Telegram from your phone." },
];

const STEPS = [
  { n: "1", title: "Start from your resume", body: "Fill in the editor once, or start from the sample. It becomes your master version." },
  { n: "2", title: "Paste the job posting", body: "See your match score, then add missing keywords by dragging, clicking, or with Quick tailor." },
  { n: "3", title: "Download and apply", body: "Check the ATS score, export a clean PDF or Word file, and send it. Every version is kept for next time." },
];

const FAQ = [
  {
    q: "Is it really free?",
    a: "Yes. Free is a core feature, not a trial. No ads, no in-app purchases, no premium tier, no paywalled features and no sign-up, on the web and on iPhone. Elevé is a static website with no servers to pay for, so there's nothing to monetize. The code is open source.",
  },
  {
    q: "Where is my data stored?",
    a: "In your browser's own database (IndexedDB) on your device, and nowhere else. IndexedDB holds far more than older browser storage, and Elevé asks the browser to keep it from being cleared automatically. There's no account and no database. Use “Back up all” to save a file you can restore on another device. Share links carry the resume inside the link itself, after the #, which browsers never send to a server.",
  },
  {
    q: "Will my resume pass Workday, Greenhouse, Lever…?",
    a: "Elevé exports the format every ATS handles best: one column, real text, standard headings, no tables or images. The score is a heuristic modeled on how ATS and recruiters screen, not a guarantee, but it catches the mistakes that most often get resumes filtered out.",
  },
  {
    q: "Does it use AI or send my resume to one?",
    a: "No. Keyword matching and scoring run locally in your browser with transparent rules you can read on GitHub. Nothing is sent to an AI service or anywhere else.",
  },
  {
    q: "Can I use it on my phone?",
    a: "Yes. Add the site to your home screen and it works offline like an app. A native iPhone app is on the way.",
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
        <div className="relative mx-auto grid max-w-6xl items-center gap-14 px-6 pt-36 pb-24 lg:grid-cols-[1.25fr_1fr] lg:pt-44 lg:pb-32">
          <div className="rt-fade-up">
            <p className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3 py-1 text-xs font-medium text-white/80">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" /> 100% free · No ads · No in-app purchases · No data collected
            </p>
            <h1 className="mt-6 text-[2.6rem] leading-[1.05] font-bold tracking-tight sm:text-6xl lg:text-[3.7rem]">
              Tailor every resume.
              <br />
              <span className="rt-gradient-text">Land more interviews.</span>
            </h1>
            <p className="mt-6 max-w-xl text-lg leading-relaxed text-white/70">
              <em className="font-serif not-italic">Elevé</em> (French for “elevated”) matches your resume to any job posting in seconds,
              shows the keywords you're missing, scores it like an applicant tracking system, and exports a clean PDF. All in your browser.
            </p>
            <div className="mt-9 flex flex-wrap gap-3">
              <Link href="/app/" className="rounded-xl bg-white px-6 py-3 text-base font-semibold text-[#0b0d17] shadow-lg shadow-indigo-500/20 transition hover:-translate-y-0.5 hover:bg-white/90">
                Get started, it's free →
              </Link>
              <Link href="/scan/" className="rounded-xl border border-white/20 bg-white/5 px-6 py-3 text-base font-semibold text-white transition hover:-translate-y-0.5 hover:bg-white/10">
                Scan my resume
              </Link>
            </div>
            <p className="mt-6 text-sm text-white/50">No sign-up, and your resume never leaves your device.</p>
          </div>
          <div className="rt-fade-up" style={{ animationDelay: "150ms" }}>
            <HeroDemo />
          </div>
        </div>
        <div className="relative border-t border-white/10">
          <div className="mx-auto grid max-w-6xl grid-cols-2 gap-6 px-6 py-8 text-center sm:grid-cols-4">
            {[
              ["$0", "free forever, every feature"],
              ["0", "ads or trackers"],
              ["0", "in-app purchases or upsells"],
              ["0", "personal data collected"],
            ].map(([big, small]) => (
              <div key={small}>
                <p className="text-3xl font-bold tracking-tight">{big}</p>
                <p className="mt-1 text-sm text-white/55">{small}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Free promise */}
      <section className="border-b border-line bg-surface">
        <div className="mx-auto flex max-w-6xl flex-col items-center gap-4 px-6 py-8 text-center sm:flex-row sm:justify-between sm:text-left">
          <div>
            <p className="text-lg font-bold tracking-tight">Free. Private. No ads. No in-app purchases. Ever.</p>
            <p className="text-sm text-muted">It&apos;s a core feature, not a launch promo. Every tool and the iPhone app are free, and we collect no data at all.</p>
          </div>
          <div className="flex flex-wrap justify-center gap-2">
            {["$0 forever", "No ads", "No in-app purchases", "No data collected", "No sign-up"].map((b) => (
              <span key={b} className="chip border-good/40 bg-good-soft font-medium text-good">✓ {b}</span>
            ))}
          </div>
        </div>
      </section>

      {/* Why */}
      <section className="mx-auto max-w-4xl px-6 py-24 text-center">
        <Reveal>
          <p className="text-sm font-semibold tracking-wider text-accent uppercase">Why it matters</p>
          <h2 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl">Software reads your resume before a person does.</h2>
          <p className="mx-auto mt-5 max-w-2xl text-lg leading-relaxed text-muted">
            Most companies run applications through an applicant tracking system that ranks them by how well they match the job. A
            great resume with the wrong keywords can sink to the bottom of the pile. Elevé makes tailoring every application fast enough
            that you actually do it.
          </p>
        </Reveal>
      </section>

      {/* Features */}
      <section id="features" className="scroll-mt-24 bg-surface py-24">
        <div className="mx-auto max-w-6xl px-6">
          <Reveal className="text-center">
            <p className="text-sm font-semibold tracking-wider text-accent uppercase">Features</p>
            <h2 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl">Everything you need to tailor fast</h2>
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
          <h2 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl">From job posting to tailored PDF in three steps</h2>
        </Reveal>
        <div className="mt-14 grid gap-6 md:grid-cols-3">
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
                  Drop in your current PDF or Word resume, paste a job posting, and get an instant score with fixes. Your file is read in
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
              Most resume tools want your email, your data and eventually your credit card. Elevé is a static site: it has no backend at
              all. Everything you type is stored in your own browser, and you can export it any time. We never see it.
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
                Elevé is a fully static Next.js app. The keyword engine, ATS scoring and document export all run client-side in
                TypeScript, so pages load instantly and keep working with no connection. The same engine powers the iPhone app.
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
            <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">Your next interview starts with a better match.</h2>
            <p className="mt-4 text-lg text-muted">Free forever. No ads, no in-app purchases, no sign-up.</p>
            <div className="mt-8 flex flex-wrap justify-center gap-3">
              <Link href="/app/" className="btn btn-primary px-6 py-3 text-base">
                Get started →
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

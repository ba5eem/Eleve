import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Privacy policy – Elevé",
  description: "Elevé collects no personal data. Your resumes stay on your device. No accounts, no analytics, no cookies, no ads.",
};

const UPDATED = "December 3, 2026";
const REPO = "https://github.com/ba5eem/Eleve";

const SECTIONS: { h: string; body: React.ReactNode }[] = [
  {
    h: "What we collect",
    body: (
      <p>
        Nothing. Elevé has no account system, no backend server, no database of users, no analytics, no cookies, no advertising and no
        third-party scripts or fonts. We never receive your resumes, job postings or anything else you type.
      </p>
    ),
  },
  {
    h: "Where your data lives",
    body: (
      <>
        <p>
          <strong>On the web,</strong> everything you create is saved in your browser&apos;s own database (IndexedDB) on your device. It
          stays there until you delete it or clear your browser&apos;s site data.
        </p>
        <p>
          <strong>On iPhone,</strong> everything is saved in the app&apos;s private storage on your phone. The app makes no network
          requests of its own. Deleting the app deletes your data.
        </p>
        <p>
          <strong>The ATS scanner</strong> reads PDF and Word files inside your browser. The file is never uploaded.
        </p>
      </>
    ),
  },
  {
    h: "When data leaves your device",
    body: (
      <>
        <p>Only when you choose to send it:</p>
        <ul>
          <li>
            <strong>Exports and backups</strong> (PDF, Word, text, JSON) are files you save or share yourself.
          </li>
          <li>
            <strong>Share links</strong> carry the resume inside the link, after the <code>#</code>. Browsers don&apos;t send that part to our
            host. Anyone who has the link can read the resume, and if you post the link through another service (for example LinkedIn,
            WhatsApp, Telegram, X or email), that service handles it under its own privacy policy.
          </li>
        </ul>
      </>
    ),
  },
  {
    h: "Hosting",
    body: (
      <p>
        The website is a set of static files served by Microsoft Azure Static Web Apps. Like any web host, Azure handles the technical
        details of each request (such as your IP address) to deliver the page, under Microsoft&apos;s own privacy terms. Elevé adds no
        logging, analytics or tracking of its own, and we don&apos;t use that information.
      </p>
    ),
  },
  {
    h: "Deleting your data",
    body: (
      <p>
        Delete resumes or library items in the app, clear this site&apos;s data in your browser settings, or delete the iPhone app. Since
        we never have a copy, there&apos;s nothing for us to delete on our side.
      </p>
    ),
  },
  {
    h: "Children",
    body: <p>Elevé is a general-purpose tool and collects no data from anyone, including children.</p>,
  },
  {
    h: "Changes and contact",
    body: (
      <p>
        If this policy changes, we&apos;ll update this page and the date above. Elevé is open source, so you can check all of this in the{" "}
        <a href={REPO} target="_blank" rel="noreferrer">
          source code
        </a>
        . Questions go to{" "}
        <a href={`${REPO}/issues`} target="_blank" rel="noreferrer">
          GitHub issues
        </a>
        .
      </p>
    ),
  },
];

export default function PrivacyPage() {
  return (
    <main className="pb-24">
      <section className="relative overflow-hidden bg-[#0b0d17] text-white">
        <div className="rt-grid-bg absolute inset-0" />
        <div className="relative mx-auto max-w-3xl px-6 pt-36 pb-16 text-center">
          <p className="inline-flex rounded-full border border-white/15 bg-white/5 px-3 py-1 text-xs font-medium text-white/80">Updated {UPDATED}</p>
          <h1 className="mt-5 text-4xl font-bold tracking-tight sm:text-5xl">Privacy policy</h1>
          <p className="mt-4 text-lg text-white/70">The short version: we collect no data. Your resumes stay on your device.</p>
        </div>
      </section>
      <div className="mx-auto mt-10 max-w-3xl px-6">
        <div className="card grid gap-3 p-5 sm:grid-cols-2">
          {["No personal data collected", "No accounts or sign-up", "No analytics, cookies or trackers", "No ads or in-app purchases"].map((t) => (
            <p key={t} className="flex items-center gap-2 text-sm font-medium">
              <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-good-soft text-[11px] font-bold text-good">✓</span>
              {t}
            </p>
          ))}
        </div>
        <div className="mt-10 space-y-10">
          {SECTIONS.map((s) => (
            <section key={s.h}>
              <h2 className="text-xl font-bold tracking-tight">{s.h}</h2>
              <div className="mt-3 space-y-3 leading-relaxed text-muted [&_a]:text-accent [&_a]:underline [&_code]:rounded [&_code]:bg-surface-2 [&_code]:px-1 [&_li]:ml-5 [&_li]:list-disc [&_strong]:text-fg [&_ul]:space-y-2">
                {s.body}
              </div>
            </section>
          ))}
        </div>
        <p className="mt-12 text-sm text-muted">
          <Link href="/" className="text-accent hover:underline">← Back to Elevé</Link>
        </p>
      </div>
    </main>
  );
}

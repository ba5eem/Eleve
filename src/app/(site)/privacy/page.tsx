import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Privacy policy | Elevé",
  description: "Elevé collects no personal data. Your resumes stay on your device. There are no accounts, analytics, cookies or ads.",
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
          <strong>On the web,</strong> everything you create is saved in your browser&apos;s built-in database, called IndexedDB, on your device. It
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
            <strong>Exports and backups</strong> are PDF, Word, text or JSON files that you save or share yourself.
          </li>
          <li>
            <strong>Share links</strong> carry the resume inside the link, after the <code>#</code>. Browsers don&apos;t send that part to our
            host. Anyone who has the link can read the resume. If you post the link through another service, such as LinkedIn,
            WhatsApp, Telegram, X or email, that service handles it under its own privacy policy.
          </li>
        </ul>
      </>
    ),
  },
  {
    h: "Hosting",
    body: (
      <p>
        The website is a set of static files served by Microsoft Azure Static Web Apps. Like any web host, Azure processes request details
        such as your IP address to deliver the page, under Microsoft&apos;s own privacy terms. Elevé adds no
        logging, analytics or tracking of its own, and we don&apos;t use that information.
      </p>
    ),
  },
  {
    h: "Deleting your data",
    body: (
      <p>
        Delete resumes or library items in the app, clear this site&apos;s data in your browser settings, or delete the iPhone app. We never
        have a copy, so there&apos;s nothing for us to delete.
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
      <section className="mx-auto max-w-3xl px-6 pt-8 lg:pt-12">
        <h1 className="display text-[clamp(2.6rem,6vw,4.5rem)] leading-[0.95] tracking-[-0.03em]">Privacy policy</h1>
        <p className="mt-5 text-lg leading-relaxed text-muted">In short, we collect no data. Your resumes stay on your device.</p>
        <p className="label-quiet mt-3">Updated {UPDATED}</p>
      </section>
      <div className="mx-auto mt-10 max-w-3xl px-6">
        <div className="card grid gap-3 p-5 sm:grid-cols-2">
          {["No personal data collected", "No accounts or sign-up", "No analytics, cookies or trackers", "No ads or in-app purchases"].map((t) => (
            <p key={t} className="flex items-center gap-2 text-sm font-medium">
              <svg aria-hidden="true" viewBox="0 0 16 16" className="h-5 w-5 shrink-0 rounded-full bg-good-soft p-1 text-good" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M3.5 8.5l3 3 6-7" /></svg>
              {t}
            </p>
          ))}
        </div>
        <div className="mt-10 space-y-10">
          {SECTIONS.map((s) => (
            <section key={s.h}>
              <h2 className="display text-2xl">{s.h}</h2>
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

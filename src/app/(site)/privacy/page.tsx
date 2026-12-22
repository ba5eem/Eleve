import type { Metadata } from "next";
import { pageMeta } from "@/lib/site-meta";

export const metadata: Metadata = pageMeta(
  "/privacy/",
  "Privacy policy | Elevé",
  "Elevé collects no personal data. Your resumes stay on your device. There are no accounts, analytics, cookies or ads.",
);

const UPDATED = "December 22, 2026";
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
          requests of its own unless you ask Claude for a review (below). Deleting the app deletes your data. If you set up a sign-in, its
          email and API key, locked with your passphrase, are in the iPhone&apos;s Keychain, which iOS can keep after an app is deleted; Elevé
          removes them the first time it opens after being installed again. To remove them before you delete the app, use Erase everything.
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
            <strong>Claude, if you sign in with your own key.</strong> Elevé works fully without it. If you add your own Anthropic API key
            in Settings and ask Claude to review a resume or letter, that document and its job posting go from your device straight to
            Anthropic, under Anthropic&apos;s own terms. They never pass through us. Your key stays on your device: in this browser,
            sealed with your passphrase, or in the iPhone&apos;s Keychain.
          </li>
          <li>
            <strong>Share links</strong> from earlier versions of Elevé carry the resume inside the link, after the <code>#</code>. Browsers don&apos;t send that part to our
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
        Use <strong>Erase everything</strong>, in the app&apos;s Settings or at the end of your Library. It removes your library, every opportunity,
        and your sign-in and API key from that device. You can also remove single items in the app, clear this site&apos;s data in your browser
        settings, or delete the iPhone app. We never have a copy, so there&apos;s nothing for us to delete.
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

const SHORT = ["No personal data collected", "No accounts or sign-up", "No analytics, cookies or trackers", "No ads or in-app purchases"];

export default function PrivacyPage() {
  return (
    <main>
      <section className="container page-head page-head--narrow">
        <p className="kicker">Privacy</p>
        <h1>Privacy policy</h1>
        <p className="page-head__lead">In short, we collect no data. Your resumes stay on your device.</p>
        <p className="page-head__meta">Updated {UPDATED}</p>
      </section>
      <div className="container policy">
        <ul className="policy__short" aria-label="In short">
          {SHORT.map((t) => (
            <li key={t}>
              <svg aria-hidden="true" viewBox="0 0 16 16" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M3.5 8.5l3 3 6-7" />
              </svg>
              {t}
            </li>
          ))}
        </ul>
        {SECTIONS.map((s) => (
          <section key={s.h} className="policy__section">
            <h2>{s.h}</h2>
            <div className="policy__body">{s.body}</div>
          </section>
        ))}
        <p className="policy__back">
          <a href="/">← Back to Elevé</a>
        </p>
      </div>
    </main>
  );
}

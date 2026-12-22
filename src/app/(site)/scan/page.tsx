import type { Metadata } from "next";
import { pageMeta } from "@/lib/site-meta";
import { Scanner } from "@/components/site/Scanner";

export const metadata: Metadata = pageMeta(
  "/scan/",
  "Free ATS resume scanner | Elevé",
  "Check how applicant tracking systems read your resume. Upload a PDF or Word file, paste a job posting, and get a score with fixes. It's free and private, with no sign-up.",
);

export default function ScanPage() {
  return (
    <main>
      <section className="container page-head">
        <p className="kicker">Free tool</p>
        <h1>Free ATS resume scanner</h1>
        <p className="page-head__lead">See your resume the way applicant tracking systems do: a score, the keywords you&apos;re missing and specific fixes.</p>
        <p className="page-head__meta">Free · Nothing uploaded · No data collected</p>
      </section>
      <Scanner />
    </main>
  );
}

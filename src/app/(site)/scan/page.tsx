import type { Metadata } from "next";
import { Scanner } from "@/components/site/Scanner";

export const metadata: Metadata = {
  title: "Free ATS resume scanner | Elevé",
  description: "Check how applicant tracking systems read your resume. Upload a PDF or Word file, paste a job posting, and get a score with fixes. It's free and private, with no sign-up.",
};

export default function ScanPage() {
  return (
    <main className="pb-24">
      <section className="mx-auto max-w-6xl px-6 pt-8 pb-10 lg:pt-12">
        <h1 className="display text-[clamp(2.6rem,6vw,4.5rem)] leading-[0.95] tracking-[-0.03em]">Free ATS resume scanner</h1>
        <p className="mt-5 max-w-[58ch] text-lg leading-relaxed text-muted">
          See your resume the way applicant tracking systems do. Get a score, a list of missing keywords and specific fixes.
        </p>
        <p className="label-quiet mt-3">Free · Nothing uploaded · No data collected</p>
      </section>
      <div>
        <Scanner />
      </div>
    </main>
  );
}

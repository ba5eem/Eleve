import type { Metadata } from "next";
import { Scanner } from "@/components/site/Scanner";

export const metadata: Metadata = {
  title: "Free ATS resume scanner | Elevé",
  description: "Check how applicant tracking systems read your resume. Upload a PDF or Word file, paste a job posting, and get a score with fixes. It's free and private, with no sign-up.",
};

export default function ScanPage() {
  return (
    <main className="pb-24">
      <section className="relative overflow-hidden bg-[#0b0d17] text-white">
        <div className="rt-grid-bg absolute inset-0" />
        <div className="absolute -top-32 left-1/2 h-96 w-96 -translate-x-1/2 rounded-full bg-indigo-600/30 blur-3xl rt-glow" />
        <div className="relative mx-auto max-w-3xl px-6 pt-36 pb-16 text-center">
          <p className="inline-flex rounded-full border border-white/15 bg-white/5 px-3 py-1 text-xs font-medium text-white/80">100% free · nothing uploaded · no data collected</p>
          <h1 className="mt-5 text-4xl font-bold tracking-tight sm:text-5xl">
            Free <span className="rt-gradient-text">ATS resume scanner</span>
          </h1>
          <p className="mt-4 text-lg text-white/70">
            See your resume the way applicant tracking systems do. Get a score, a list of missing keywords and specific fixes.
          </p>
        </div>
      </section>
      <div className="-mt-6">
        <Scanner />
      </div>
    </main>
  );
}

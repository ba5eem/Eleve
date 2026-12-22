import type { Metadata } from "next";
import { pageMeta } from "@/lib/site-meta";
import "@fontsource-variable/instrument-sans";
import "@/ui/tokens.css";
import "@/ui/components.css";
import { EleveApp } from "./EleveApp";

export const metadata: Metadata = pageMeta(
  "/app/",
  "Elevé | Your opportunities, resume and cover letter",
  "Paste a job posting and get a resume and cover letter built from your own career library, then scan them the way an applicant tracking system would. Everything stays on your device.",
);

/** The app: opportunities, the resume and cover letter for each, and the career library they're built from. */
export default function AppPage() {
  return <EleveApp />;
}

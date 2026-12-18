import type { Metadata } from "next";
import "@fontsource-variable/instrument-sans";
import "@/ui/tokens.css";
import "@/ui/components.css";
import { EleveApp } from "./EleveApp";

export const metadata: Metadata = {
  title: "Elevé | Tailor your resume to the job",
};

/** The app: opportunities, the resume and cover letter for each, and the career library they're built from. */
export default function AppPage() {
  return <EleveApp />;
}

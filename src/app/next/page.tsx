import type { Metadata } from "next";
import "@fontsource-variable/instrument-sans";
import "@/ui/tokens.css";
import "@/ui/components.css";
import { NextApp } from "./NextApp";

export const metadata: Metadata = {
  title: "Elevé | New interface",
  robots: { index: false },
};

/** Milestone 4: the new interface on real data, beside the current app until cutover. */
export default function NextPage() {
  return <NextApp />;
}

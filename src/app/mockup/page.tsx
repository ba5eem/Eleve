import type { Metadata } from "next";
import "@fontsource-variable/instrument-sans";
import "./mockup.css";
import { Mockup } from "./Mockup";

export const metadata: Metadata = {
  title: "Elevé | Mockup",
  robots: { index: false },
};

/** Milestone 1: the interactive mockup of the new flow, on sample data. */
export default function MockupPage() {
  return <Mockup />;
}

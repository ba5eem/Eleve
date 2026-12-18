import type { Metadata } from "next";
import { Redirect } from "@/components/Redirect";

export const metadata: Metadata = { title: "Elevé", robots: { index: false } };

/** Links from the step-by-step flow, before the packet: the app opens the application. */
export default function Page() {
  return <Redirect to="/app/" open hash="#opportunity" />;
}

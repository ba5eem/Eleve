import type { Metadata } from "next";
import { Redirect } from "@/components/Redirect";

export const metadata: Metadata = { title: "Elevé", robots: { index: false } };

/** Links from Elevé version 1 (/edit/?id=…): tailored versions became applications with the same id. */
export default function Page() {
  return <Redirect to="/app/" open hash="#opportunity" />;
}

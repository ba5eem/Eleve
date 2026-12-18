import type { Metadata } from "next";
import { Redirect } from "@/components/Redirect";

export const metadata: Metadata = { title: "Elevé", robots: { index: false } };

/** The format guide's address while the new interface was at /next/. */
export default function Page() {
  return <Redirect to="/app/library-format/" />;
}

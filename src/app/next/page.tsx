import type { Metadata } from "next";
import { Redirect } from "@/components/Redirect";

export const metadata: Metadata = { title: "Elevé", robots: { index: false } };

/** The new interface was built here before it became the app. */
export default function Page() {
  return <Redirect to="/app/" keep />;
}

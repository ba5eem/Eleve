import type { Metadata } from "next";
import { Redirect } from "@/components/Redirect";

export const metadata: Metadata = { title: "Elevé", robots: { index: false } };

/** Applications are the app's Opportunities now. */
export default function Page() {
  return <Redirect to="/app/" hash="" />;
}

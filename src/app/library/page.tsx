import type { Metadata } from "next";
import { Redirect } from "@/components/Redirect";

export const metadata: Metadata = { title: "Elevé", robots: { index: false } };

/** The library is a screen of the app now. */
export default function Page() {
  return <Redirect to="/app/" hash="#library" />;
}

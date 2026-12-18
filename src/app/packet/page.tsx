import type { Metadata } from "next";
import { Redirect } from "@/components/Redirect";

export const metadata: Metadata = { title: "Elevé", robots: { index: false } };

/** An application from the earlier interface: the app opens it. */
export default function Page() {
  return <Redirect to="/app/" open hash="#opportunity" />;
}

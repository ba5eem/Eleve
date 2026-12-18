import type { Metadata } from "next";
import { SharedResume } from "./SharedResume";

export const metadata: Metadata = {
  title: "Shared resume | Elevé",
  robots: { index: false },
};

export default function ViewPage() {
  return <SharedResume />;
}

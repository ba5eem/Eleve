import { Suspense } from "react";
import { Flow } from "@/components/app/Flow";

export default function ApplyPage() {
  return (
    <Suspense fallback={<p className="py-20 text-center text-sm text-muted">Loading…</p>}>
      <Flow />
    </Suspense>
  );
}

import { Suspense } from "react";
import { Packet } from "@/components/packet/Packet";

export default function PacketPage() {
  return (
    <Suspense fallback={<p className="py-20 text-center text-sm text-muted">Loading…</p>}>
      <Packet />
    </Suspense>
  );
}

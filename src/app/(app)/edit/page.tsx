import { Suspense } from "react";
import { Editor } from "@/components/Editor";

export default function EditPage() {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Loading…</p>}>
      <Editor />
    </Suspense>
  );
}

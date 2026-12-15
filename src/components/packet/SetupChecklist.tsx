"use client";

import Link from "next/link";
import type { SetupStep } from "@/lib/engine/setup";

/** First-run setup as a list of facts about the library, each with where to fix it. */
export function SetupChecklist({ steps, onImport, onAddRole, onHide, onBackup }: { steps: SetupStep[]; onImport: () => void; onAddRole: () => void; onHide: () => void; onBackup: () => void }) {
  const done = steps.filter((s) => s.done).length;
  return (
    <section aria-labelledby="setup-title" className="tile bg-st-resume p-5 sm:col-span-2">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="setup-title" className="font-semibold">
          Set up your library
        </h2>
        <span className="label-quiet tabular-nums">
          {done} of {steps.length} done
        </span>
      </div>
      <div aria-hidden className="mt-2 flex gap-1">
        {steps.map((s) => (
          <span key={s.id} className={`h-1.5 flex-1 rounded ${s.done ? "bg-good" : "bg-rule"}`} />
        ))}
      </div>
      <ol className="mt-3 space-y-2">
        {steps.map((s) => (
          <li key={s.id} className="flex gap-3">
            <span aria-hidden className={`mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full text-[11px] font-bold ${s.done ? "bg-good text-white" : "bg-wash text-muted"}`}>
              {s.done ? "✓" : ""}
            </span>
            <div className="min-w-0 flex-1">
              <p className={`text-sm font-semibold ${s.done ? "text-muted line-through decoration-1" : ""}`}>
                <span className="sr-only">{s.done ? "Done: " : s.required ? "To do: " : "Optional: "}</span>
                {s.label}
                {!s.required && !s.done && <span className="ml-1.5 text-[12px] font-medium text-muted">optional</span>}
              </p>
              {!s.done && (
                <>
                  <p className="text-[13px] text-muted">{s.hint}</p>
                  <div className="mt-1.5 flex flex-wrap gap-2">
                    {s.id === "experience" ? (
                      <>
                        <button className="btn btn-primary btn-sm" onClick={onImport}>
                          Import my resume
                        </button>
                        <button className="btn btn-sm" onClick={onAddRole}>
                          Add a role by hand
                        </button>
                      </>
                    ) : s.id === "backup" ? (
                      <button className="btn btn-sm" onClick={onBackup}>
                        Download backup
                      </button>
                    ) : (
                      <Link href={`/library/#${s.anchor}`} className="btn btn-sm">
                        Open the library
                      </Link>
                    )}
                  </div>
                </>
              )}
            </div>
          </li>
        ))}
      </ol>
      {steps.filter((s) => s.required).every((s) => s.done) && (
        <button className="link mt-3 text-[13px]" onClick={onHide}>
          Hide this list
        </button>
      )}
    </section>
  );
}

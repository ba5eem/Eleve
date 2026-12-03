"use client";

import { useState } from "react";
import type { Resume } from "@/lib/types";
import type { MatchResult } from "@/lib/keywords";
import { tailorResume, type TailorOptions } from "@/lib/tailor";
import { Modal } from "./ui";

export function TailorDialog({
  open,
  onClose,
  resume,
  match,
  onApply,
}: {
  open: boolean;
  onClose: () => void;
  resume: Resume;
  match: MatchResult | null;
  onApply: (result: Resume, asNew: boolean) => void;
}) {
  const [opts, setOpts] = useState<Omit<TailorOptions, "addKeywords">>({
    reorderSkills: true,
    reorderBullets: true,
    useJobTitleAsHeadline: !!resume.job.title,
    asNewVersion: true,
  });
  const [picked, setPicked] = useState<string[]>([]);
  const missing = match?.missing.filter((k) => k.source === "dictionary") ?? [];

  const toggle = (k: keyof typeof opts) => setOpts((o) => ({ ...o, [k]: !o[k] }));
  const Check = ({ k, label, hint }: { k: keyof typeof opts; label: string; hint: string }) => (
    <label className="flex cursor-pointer gap-2.5 rounded-lg p-2 hover:bg-surface-2">
      <input type="checkbox" className="mt-1 accent-[var(--accent)]" checked={opts[k]} onChange={() => toggle(k)} />
      <span>
        <span className="block text-sm font-medium">{label}</span>
        <span className="block text-xs text-muted">{hint}</span>
      </span>
    </label>
  );

  return (
    <Modal open={open} onClose={onClose} title="Quick tailor for this job">
      <div className="space-y-1">
        <Check k="reorderSkills" label="Put matching skills first" hint="Reorders groups and skills by relevance to the posting." />
        <Check k="reorderBullets" label="Put relevant bullets first" hint="Within each job, bullets with more keywords move up." />
        <Check
          k="useJobTitleAsHeadline"
          label="Use the job title as your headline"
          hint={resume.job.title ? `“${resume.job.title}”` : "Enter a job title in the Match tab first."}
        />
        <Check k="asNewVersion" label="Save as a new version" hint="Keeps this version untouched. Recommended." />
      </div>

      {missing.length > 0 && (
        <div className="mt-4">
          <p className="text-sm font-medium">Add missing skills you actually have</p>
          <p className="mb-2 text-xs text-muted">They go into a “Key Skills” group. Nothing is added unless you tick it.</p>
          <div className="flex flex-wrap gap-1.5">
            {missing.map((k) => {
              const on = picked.includes(k.term);
              return (
                <button
                  key={k.term}
                  onClick={() => setPicked((p) => (on ? p.filter((x) => x !== k.term) : [...p, k.term]))}
                  className={`chip ${on ? "border-accent bg-accent text-white" : "border-line bg-surface text-fg hover:border-accent"}`}
                  aria-pressed={on}
                >
                  {on ? "✓" : "+"} {k.term}
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div className="mt-5 flex justify-end gap-2">
        <button className="btn" onClick={onClose}>
          Cancel
        </button>
        <button
          className="btn btn-primary"
          disabled={!resume.job.posting.trim()}
          onClick={() => {
            onApply(tailorResume(resume, { ...opts, addKeywords: picked }), opts.asNewVersion);
            setPicked([]);
          }}
        >
          Tailor resume
        </button>
      </div>
    </Modal>
  );
}

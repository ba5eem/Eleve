"use client";

import { useState } from "react";
import type { LetterPart } from "@/lib/engine/career";
import { fillPlaceholders, type Alternative, type Letter, type LetterBlock } from "@/lib/engine/generate";
import { editLetterBlock, letterChoices, moveLetterBlock, removeLetterBlock, replaceLetterBlock } from "@/lib/engine/edit";
import type { JobProfile } from "@/lib/engine/job";
import { EditPanel } from "./EditPanel";

const SOURCE_LABEL: Record<LetterBlock["source"], string> = {
  library: "Your paragraph",
  resume: "From a resume line",
  template: "Fixed wording, your facts",
};

const PART_LABEL: Record<LetterPart, string> = { opening: "opening", body: "body", closing: "closing" };

/** The cover letter, edited in place like the resume. */
export function LetterEditor({
  letter,
  alternatives,
  job,
  onChange,
}: {
  letter: Letter;
  alternatives: Record<LetterPart, Alternative[]>;
  job: Pick<JobProfile, "title" | "company">;
  onChange: (letter: Letter, label: string) => void;
}) {
  const [open, setOpen] = useState<string | null>(null);
  const close = (id: string) => {
    setOpen(null);
    requestAnimationFrame(() => document.getElementById(`trigger-l-${id}`)?.focus());
  };
  const change = (next: Letter, label: string) => {
    onChange(next, label);
    setOpen(null);
  };

  return (
    <article className="paper rounded-[16px] bg-white p-5 text-[15px] leading-relaxed text-neutral-900 sm:p-8">
      {letter.greeting && <p>{letter.greeting}</p>}
      {letter.blocks.map((b, i) => {
        const choices = letterChoices(alternatives[b.part], letter).map((a) => ({ ...a, text: fillPlaceholders(a.text, job) }));
        return (
          <div key={b.id} className="mt-4">
            <span className="mb-1 inline-block rounded-full bg-st-letter px-2 py-0.5 text-[11px] font-semibold text-fg">{SOURCE_LABEL[b.source]}</span>
            <button
              id={`trigger-l-${b.id}`}
              aria-expanded={open === b.id}
              aria-controls={open === b.id ? `panel-l-${b.id}` : undefined}
              onClick={() => setOpen((o) => (o === b.id ? null : b.id))}
              className={`-mx-2 block w-[calc(100%+1rem)] rounded-lg px-2 py-1 text-left transition hover:bg-st-letter/50 focus-visible:bg-st-letter/50 ${open === b.id ? "bg-st-letter" : ""}`}
            >
              {b.text}
            </button>
            {open === b.id && (
              <EditPanel
                id={`panel-l-${b.id}`}
                label="Options for this paragraph"
                text={b.text}
                choices={choices}
                choiceTitle={`Your other ${PART_LABEL[b.part]} paragraphs`}
                onPick={(alt) => change(replaceLetterBlock(letter, b.id, alt), "Swapped a paragraph")}
                onSave={(t) => change(editLetterBlock(letter, b.id, t), "Reworded a paragraph")}
                onUp={i > 0 ? () => onChange(moveLetterBlock(letter, b.id, -1), "Moved a paragraph up") : undefined}
                onDown={i < letter.blocks.length - 1 ? () => onChange(moveLetterBlock(letter, b.id, 1), "Moved a paragraph down") : undefined}
                onRemove={() => change(removeLetterBlock(letter, b.id), "Removed a paragraph")}
                onClose={() => close(b.id)}
              />
            )}
          </div>
        );
      })}
      <p className="mt-4 whitespace-pre-line">{[letter.signoff, letter.name].filter(Boolean).join("\n")}</p>
    </article>
  );
}

"use client";

import { useLayoutEffect, useRef, useState } from "react";

/** Edit a line in place, in the document. Enter saves, Escape cancels. */
export function EditLine({ id, text, bullet, onSave, onCancel }: { id: string; text: string; bullet: boolean; onSave: (t: string) => void; onCancel: () => void }) {
  const [value, setValue] = useState(text);
  const ref = useRef<HTMLTextAreaElement>(null);
  const fit = () => {
    const el = ref.current;
    if (!el || CSS.supports("field-sizing", "content")) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  };
  useLayoutEffect(() => {
    fit();
    const el = ref.current;
    if (el) {
      el.focus();
      el.setSelectionRange(el.value.length, el.value.length);
    }
  }, []);
  return (
    <div className={`edit${bullet ? " edit--bullet" : ""}`} data-item={id}>
      <textarea
        ref={ref}
        value={value}
        aria-label="Edit this line"
        onChange={(e) => {
          setValue(e.target.value);
          fit();
        }}
        onKeyDown={(e) => {
          // Enter and Escape belong to the input method while it's composing (Japanese, Chinese, Korean).
          if (e.nativeEvent.isComposing || e.keyCode === 229) return;
          if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            onSave(value);
          } else if (e.key === "Escape") {
            e.preventDefault();
            onCancel();
          }
        }}
      />
      <div className="edit__bar">
        <button className="btn btn--primary" onClick={() => onSave(value)}>
          Save
        </button>
        <button className="btn btn--quiet" onClick={onCancel}>
          Cancel
        </button>
        <small>Enter saves, Esc cancels</small>
      </div>
    </div>
  );
}

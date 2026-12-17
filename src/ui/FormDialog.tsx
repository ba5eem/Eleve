"use client";

import { useEffect, useId, useRef, useState } from "react";

export interface Field {
  key: string;
  label: string;
  value: string;
  /** A short example under the field. */
  hint?: string;
  type?: "text" | "email" | "tel" | "textarea" | "select";
  options?: { value: string; label: string }[];
  required?: boolean;
  autoComplete?: string;
}

/** A small form in a dialog: a role's details, your contact details. Escape or Cancel closes it unsaved. */
export function FormDialog({ title, lead, fields, submit, onSubmit, onClose }: { title: string; lead?: string; fields: Field[]; submit: string; onSubmit: (values: Record<string, string>) => void; onClose: () => void }) {
  const [values, setValues] = useState<Record<string, string>>(() => Object.fromEntries(fields.map((f) => [f.key, f.value])));
  const [problem, setProblem] = useState("");
  const id = useId();
  const ref = useRef<HTMLFormElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    ref.current?.querySelector<HTMLElement>("input, textarea, select")?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && closeRef.current();
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      opener?.focus?.();
    };
  }, []);
  const set = (k: string, v: string) => {
    setValues((x) => ({ ...x, [k]: v }));
    setProblem("");
  };
  return (
    <>
      <div className="scrim" onClick={onClose} />
      <form
        ref={ref}
        className="dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby={`${id}-title`}
        onSubmit={(e) => {
          e.preventDefault();
          const missing = fields.find((f) => f.required && !values[f.key]?.trim());
          if (missing) {
            setProblem(`${missing.label} is needed.`);
            ref.current?.querySelector<HTMLElement>(`#${CSS.escape(`${id}-${missing.key}`)}`)?.focus();
            return;
          }
          onSubmit(values);
        }}
      >
        <div className="replace__head">
          <h2 id={`${id}-title`}>{title}</h2>
          <button type="button" className="btn btn--quiet" onClick={onClose}>
            Cancel
          </button>
        </div>
        <div className="replace__body">
          {lead && <p className="dialog__lead">{lead}</p>}
          <div className="form">
            {fields.map((f) => {
              const fid = `${id}-${f.key}`;
              const common = { id: fid, value: values[f.key] ?? "", "aria-describedby": f.hint ? `${fid}-hint` : undefined, autoComplete: f.autoComplete ?? "off" };
              return (
                <div className="form__field" key={f.key}>
                  <label htmlFor={fid}>
                    {f.label}
                    {f.required ? "" : <span className="form__optional"> (optional)</span>}
                  </label>
                  {f.type === "textarea" ? (
                    <textarea {...common} rows={3} onChange={(e) => set(f.key, e.target.value)} />
                  ) : f.type === "select" ? (
                    <select {...common} onChange={(e) => set(f.key, e.target.value)}>
                      {f.options?.map((o) => (
                        <option key={o.value} value={o.value}>
                          {o.label}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input {...common} type={f.type ?? "text"} onChange={(e) => set(f.key, e.target.value)} />
                  )}
                  {f.hint && (
                    <span className="form__hint" id={`${fid}-hint`}>
                      {f.hint}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
          {problem && (
            <p className="dialog__problem" role="alert">
              {problem}
            </p>
          )}
        </div>
        <div className="dialog__foot">
          <button type="submit" className="btn btn--primary">
            {submit}
          </button>
        </div>
      </form>
    </>
  );
}

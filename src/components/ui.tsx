"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { KEYWORD_MIME } from "@/lib/dnd";
import { padInsertedWord } from "@/lib/text-utils";

const useIsoLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

export function Field({
  label,
  value,
  onChange,
  placeholder,
  type = "text",
  className = "",
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  type?: string;
  className?: string;
}) {
  return (
    <label className={`block ${className}`}>
      <span className="label">{label}</span>
      <input className="input" type={type} value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}

/** Textarea that grows with its content. Keywords can be dropped into it. */
export function AutoTextarea({
  value,
  onChange,
  className = "",
  minRows = 1,
  ...rest
}: Omit<React.TextareaHTMLAttributes<HTMLTextAreaElement>, "onChange" | "value"> & {
  value: string;
  onChange: (v: string) => void;
  minRows?: number;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const droppedKeyword = useRef<string | null>(null);
  useIsoLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight + 2}px`;
  }, [value]);
  return (
    <textarea
      ref={ref}
      rows={minRows}
      value={value}
      onDrop={(e) => {
        droppedKeyword.current = e.dataTransfer.getData(KEYWORD_MIME) || null;
      }}
      onChange={(e) => {
        const term = droppedKeyword.current;
        droppedKeyword.current = null;
        onChange(term ? padInsertedWord(value, e.target.value, term) : e.target.value);
      }}
      className={`input resize-none leading-relaxed ${className}`}
      {...rest}
    />
  );
}

export function ScoreRing({ score, size = 72, label }: { score: number; size?: number; label?: string }) {
  const stroke = size / 10;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const color = score >= 80 ? "var(--good)" : score >= 60 ? "var(--warn)" : "var(--bad)";
  return (
    <div className="relative inline-grid place-items-center" style={{ width: size, height: size }} aria-label={`${label ?? "Score"} ${score} of 100`}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--border)" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - score / 100)}
          style={{ transition: "stroke-dashoffset 400ms ease" }}
        />
      </svg>
      <span className="absolute font-semibold tabular-nums" style={{ fontSize: size / 3.6 }}>
        {score}
      </span>
    </div>
  );
}

export function ScoreBadge({ score }: { score: number }) {
  const cls = score >= 80 ? "bg-good-soft text-good" : score >= 60 ? "bg-warn-soft text-warn" : "bg-bad-soft text-bad";
  return <span className={`rounded-md px-1.5 py-0.5 text-xs font-semibold tabular-nums ${cls}`}>{score}</span>;
}

/** Small dropdown menu that closes on outside click or Escape. */
export function Menu({
  button,
  children,
  align = "right",
}: {
  button: (open: boolean) => React.ReactNode;
  children: (close: () => void) => React.ReactNode;
  align?: "left" | "right";
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);
  return (
    <div className="relative" ref={ref}>
      <div onClick={() => setOpen((o) => !o)}>{button(open)}</div>
      {open && (
        <div
          className={`card absolute z-40 mt-1 min-w-56 p-1 shadow-lg ${align === "right" ? "right-0" : "left-0"}`}
          role="menu"
        >
          {children(() => setOpen(false))}
        </div>
      )}
    </div>
  );
}

export function MenuItem({ onClick, children, hint }: { onClick: () => void; children: React.ReactNode; hint?: string }) {
  return (
    <button role="menuitem" onClick={onClick} className="flex w-full flex-col items-start rounded-md px-2.5 py-1.5 text-left text-sm hover:bg-surface-2">
      <span>{children}</span>
      {hint && <span className="text-xs text-muted">{hint}</span>}
    </button>
  );
}

export function Modal({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: React.ReactNode }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4" onMouseDown={onClose}>
      <div className="card max-h-[90vh] w-full max-w-lg overflow-auto p-5 shadow-xl" onMouseDown={(e) => e.stopPropagation()} role="dialog" aria-label={title}>
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-base font-semibold">{title}</h2>
          <button className="btn-icon" onClick={onClose} aria-label="Close">
            ✕
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

let toastTimer: ReturnType<typeof setTimeout> | undefined;
/** Minimal toast without extra dependencies. */
export function toast(message: string) {
  if (typeof document === "undefined") return;
  let el = document.getElementById("rt-toast");
  if (!el) {
    el = document.createElement("div");
    el.id = "rt-toast";
    el.setAttribute("role", "status");
    el.className =
      "fixed bottom-5 left-1/2 z-[60] -translate-x-1/2 rounded-lg bg-fg px-4 py-2 text-sm text-bg shadow-lg transition-opacity print:hidden";
    document.body.appendChild(el);
  }
  el.textContent = message;
  el.style.opacity = "1";
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    if (el) el.style.opacity = "0";
  }, 2200);
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <p className="rounded-lg border border-dashed border-line px-3 py-4 text-center text-sm text-muted">{children}</p>;
}

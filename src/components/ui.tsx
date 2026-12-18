"use client";

import { useEffect, useRef, useState } from "react";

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

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]):not([type=hidden]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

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
      "pointer-events-none fixed bottom-5 left-1/2 z-[60] w-max max-w-[calc(100vw-2rem)] -translate-x-1/2 rounded-lg bg-fg px-4 py-2 text-center text-sm text-bg shadow-lg transition-opacity print:hidden";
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

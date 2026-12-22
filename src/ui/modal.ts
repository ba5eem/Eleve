"use client";

import { useEffect, useRef } from "react";

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]):not([hidden]), textarea:not([disabled]), select:not([disabled]), [tabindex="0"]';

/**
 * What a modal dialog owes the keyboard and a screen reader: focus moves into
 * it when it opens (to `first`, else its heading), Tab stays inside, Escape
 * closes it, and focus goes back to what opened it.
 */
export function useModal(ref: React.RefObject<HTMLElement | null>, onClose: () => void, first?: string) {
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    const root = ref.current;
    if (!root) return;
    const opener = document.activeElement as HTMLElement | null;
    const heading = root.querySelector<HTMLElement>("h2");
    ((first && root.querySelector<HTMLElement>(first)) || heading)?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.isComposing) return;
      if (e.key === "Escape") return closeRef.current();
      if (e.key !== "Tab") return;
      const stops = [...root.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => el.offsetParent !== null || el === document.activeElement);
      if (!stops.length) return e.preventDefault();
      const at = stops.indexOf(document.activeElement as HTMLElement);
      const inside = root.contains(document.activeElement);
      // Wrap at the ends, and come back in from anywhere outside.
      if (e.shiftKey ? at <= 0 : at === stops.length - 1 || !inside) {
        e.preventDefault();
        stops[e.shiftKey ? stops.length - 1 : 0].focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      opener?.focus?.();
    };
  }, [ref, first]);
}

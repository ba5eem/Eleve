"use client";

import { useState } from "react";
import { FormDialog } from "@/ui/FormDialog";
import { ERASE_CONFIRM } from "@/app-state/library";
import { ERASED, ERASE_FAILED, eraseEverything } from "@/app-state/erase";

/**
 * Settings, behind the gear in the top bar (as on the iPhone): Sign in, where
 * anyone can add their own Claude API key for Review with Claude; Theme; and
 * Erase everything.
 */
export function SettingsScreen({ signInDetail, themeName, signInHref, themeHref, onGo }: { signInDetail: string; themeName: string; signInHref: string; themeHref: string; onGo: (to: "signin" | "theme") => void }) {
  const [erasing, setErasing] = useState(false);
  const [said, setSaid] = useState("");
  const row = (to: "signin" | "theme", href: string, title: string, detail: string) => (
    <a
      className="settings__row"
      href={href}
      onClick={(e) => {
        e.preventDefault();
        onGo(to);
      }}
    >
      <span>
        <span className="settings__title">{title}</span>
        <span className="settings__detail">{detail}</span>
      </span>
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="m9 6 6 6-6 6" />
      </svg>
    </a>
  );
  return (
    <div className="container settings">
      <h1>Settings</h1>
      <div className="settings__rows">
        {row("signin", signInHref, "Sign in", signInDetail)}
        {row("theme", themeHref, "Theme", themeName)}
      </div>
      <section className="settings__fresh" aria-labelledby="settings-fresh">
        <h2 id="settings-fresh">Start fresh</h2>
        <p>Erase your library, every opportunity, and your sign-in and API key from this device, as if you had never used Elevé.</p>
        <button className="btn btn--quiet lib__erase" onClick={() => (setSaid(""), setErasing(true))}>
          Erase everything
        </button>
        <p role="status" className="settings__done">
          {said}
        </p>
      </section>
      {erasing && (
        <FormDialog
          title="Erase everything?"
          lead={ERASE_CONFIRM}
          fields={[]}
          submit="Erase everything"
          onClose={() => setErasing(false)}
          onSubmit={() => {
            setErasing(false);
            void eraseEverything().then((ok) => setSaid(ok ? ERASED : ERASE_FAILED), () => setSaid(ERASE_FAILED));
          }}
        />
      )}
    </div>
  );
}

/** "← Settings", above Sign in and Theme. */
export function BackToSettings({ href, onGo }: { href: string; onGo: () => void }) {
  return (
    <a
      className="settings__back"
      href={href}
      onClick={(e) => {
        e.preventDefault();
        onGo();
      }}
    >
      ← Settings
    </a>
  );
}

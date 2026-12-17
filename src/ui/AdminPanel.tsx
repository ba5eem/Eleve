"use client";

import { useId, useState } from "react";

export type AdminState = { kind: "setup" } | { kind: "locked"; email: string } | { kind: "open"; email: string; keyEnd: string; model: string };

/**
 * The owner's screen: set up once on a device, then unlock with the passphrase.
 * The handlers resolve to an error message, or null when it worked.
 */
export function AdminPanel({
  state,
  onSetup,
  onUnlock,
  onSignOut,
  onForget,
  note,
}: {
  state: AdminState;
  onSetup: (v: { email: string; passphrase: string; key: string; model: string }) => Promise<string | null>;
  onUnlock: (v: { email: string; passphrase: string }) => Promise<string | null>;
  onSignOut: () => void;
  onForget: () => void;
  /** A line about where this runs, e.g. that the mockup saves nothing. */
  note?: string;
}) {
  const id = useId();
  const [v, setV] = useState({ email: state.kind === "setup" ? "" : state.email, passphrase: "", confirm: "", key: "", model: "" });
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement>) => {
    setV((x) => ({ ...x, [k]: e.target.value }));
    setProblem("");
  };
  const field = (k: keyof typeof v, label: string, type: string, extra: { hint?: string; autoComplete?: string } = {}) => (
    <div className="form__field">
      <label htmlFor={`${id}-${k}`}>{label}</label>
      <input id={`${id}-${k}`} type={type} value={v[k]} onChange={set(k)} autoComplete={extra.autoComplete ?? "off"} aria-describedby={extra.hint ? `${id}-${k}-hint` : undefined} spellCheck={false} />
      {extra.hint && (
        <span className="form__hint" id={`${id}-${k}-hint`}>
          {extra.hint}
        </span>
      )}
    </div>
  );
  const submit = async (run: () => Promise<string | null>) => {
    setBusy(true);
    const err = await run();
    setBusy(false);
    if (err) setProblem(err);
    else setV((x) => ({ ...x, passphrase: "", confirm: "", key: "" }));
  };

  return (
    <div className="container admin">
      <h1>Owner</h1>
      {state.kind === "open" ? (
        <>
          <p className="lib__lead">
            Signed in as <strong>{state.email}</strong>. Review with Claude is on the Resume and Cover letter screens.
          </p>
          <dl className="admin__facts">
            <div>
              <dt>API key</dt>
              <dd className="num">Ends in {state.keyEnd}</dd>
            </div>
            <div>
              <dt>Model</dt>
              <dd>{state.model}</dd>
            </div>
          </dl>
          <p className="admin__privacy">A review sends the posting and the document&apos;s text to Anthropic, from this browser. Nothing else from your library goes with it.</p>
          <div className="admin__actions">
            <button className="btn btn--primary" onClick={onSignOut}>
              Sign out
            </button>
            <button className="btn btn--quiet" onClick={onForget}>
              Remove the key from this device
            </button>
          </div>
        </>
      ) : (
        <form
          className="admin__form"
          onSubmit={(e) => {
            e.preventDefault();
            if (state.kind === "setup") {
              if (!v.email.trim() || !v.passphrase || !v.key.trim() || !v.model.trim()) return setProblem("Fill in every field.");
              if (v.passphrase.length < 12) return setProblem("Use a passphrase of at least 12 characters. It's what keeps the key safe on this device.");
              if (v.passphrase !== v.confirm) return setProblem("The passphrases don't match.");
              return void submit(() => onSetup({ email: v.email.trim(), passphrase: v.passphrase, key: v.key.trim(), model: v.model.trim() }));
            }
            if (!v.passphrase) return setProblem("Enter your passphrase.");
            void submit(() => onUnlock({ email: v.email.trim(), passphrase: v.passphrase }));
          }}
        >
          <p className="lib__lead">
            {state.kind === "setup"
              ? "Set up the owner's sign-in on this device. Your Claude API key is encrypted with your passphrase and kept only here."
              : "Sign in to use Review with Claude on this device."}
          </p>
          <div className="form">
            {field("email", "Email", "email", { autoComplete: "username" })}
            {field("passphrase", "Passphrase", "password", { autoComplete: state.kind === "setup" ? "new-password" : "current-password", hint: state.kind === "setup" ? "At least 12 characters. It can't be recovered." : undefined })}
            {state.kind === "setup" && field("confirm", "Passphrase again", "password", { autoComplete: "new-password" })}
            {state.kind === "setup" && field("key", "Claude API key", "password", { hint: "From the Anthropic Console. Never shown again or included in downloads." })}
            {state.kind === "setup" && field("model", "Model", "text", { hint: "The model ID to use, from Anthropic's model list." })}
          </div>
          {problem && (
            <p className="dialog__problem" role="alert">
              {problem}
            </p>
          )}
          <div className="admin__actions">
            <button className="btn btn--primary" type="submit" disabled={busy}>
              {busy ? "Working…" : state.kind === "setup" ? "Save and sign in" : "Sign in"}
            </button>
            {state.kind === "locked" && (
              <button type="button" className="btn btn--quiet" onClick={onForget}>
                Forgot the passphrase? Remove the key
              </button>
            )}
          </div>
        </form>
      )}
      {note && <p className="admin__note">{note}</p>}
    </div>
  );
}

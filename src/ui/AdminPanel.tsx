"use client";

import { useId, useState } from "react";
import { FormDialog } from "./FormDialog";

export interface ModelChoice {
  id: string;
  label: string;
}

export type AdminState =
  | { kind: "setup" }
  | { kind: "locked"; email: string }
  | { kind: "open"; email: string; key: { end: string; remembered: boolean } | null; model: ModelChoice | null };

type Result = Promise<string | null>;

/**
 * The owner's screen, in two steps: sign in (or set up the sign-in once on
 * this device), then add a Claude API key and pick a model from the list the
 * key can use. The handlers resolve to an error message, or null when it worked.
 */
export function AdminPanel({
  state,
  onSetup,
  onUnlock,
  onLoadModels,
  onSaveKey,
  onSignOut,
  onForget,
  note,
}: {
  state: AdminState;
  onSetup: (v: { email: string; passphrase: string }) => Result;
  onUnlock: (v: { email: string; passphrase: string }) => Result;
  /** Check a key with Anthropic and list the models it can use. Without a key, the saved one is used. */
  onLoadModels: (key: string | null) => Promise<{ models: ModelChoice[] } | { error: string }>;
  onSaveKey: (v: { key: string | null; model: ModelChoice; remember: boolean }) => Result;
  onSignOut: () => void;
  /** Remove the sign-in and any saved key from this browser. */
  onForget: () => void;
  /** A line about where this runs. */
  note?: string;
}) {
  const [removing, setRemoving] = useState(false);
  const ask = () => setRemoving(true);
  return (
    <div className="container admin">
      <h1>Sign in</h1>
      {removing && (
        <FormDialog
          title="Remove your sign-in and API key?"
          lead="Your email and any API key saved in this browser are deleted. Anthropic shows a key only once, so you may need to make a new one. Your library and opportunities stay."
          fields={[]}
          submit="Remove them"
          onClose={() => setRemoving(false)}
          onSubmit={() => {
            setRemoving(false);
            onForget();
          }}
        />
      )}
      {state.kind === "open" ? (
        <ClaudeSettings key={`${state.key?.end ?? ""}:${state.model?.id ?? ""}`} state={state} onLoadModels={onLoadModels} onSaveKey={onSaveKey} onSignOut={onSignOut} onForget={ask} />
      ) : (
        <SignIn state={state} onSetup={onSetup} onUnlock={onUnlock} onForget={ask} />
      )}
      {note && <p className="admin__note">{note}</p>}
    </div>
  );
}

function Problem({ text }: { text: string }) {
  return text ? (
    <p className="dialog__problem" role="alert">
      {text}
    </p>
  ) : null;
}

function SignIn({ state, onSetup, onUnlock, onForget }: { state: Exclude<AdminState, { kind: "open" }>; onSetup: (v: { email: string; passphrase: string }) => Result; onUnlock: (v: { email: string; passphrase: string }) => Result; onForget: () => void }) {
  const id = useId();
  const setup = state.kind === "setup";
  const [email, setEmail] = useState(setup ? "" : state.email);
  const [pass, setPass] = useState("");
  const [confirm, setConfirm] = useState("");
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <form
      className="admin__form"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!email.trim() || !pass) return setProblem("Enter your email and passphrase.");
        if (setup && pass.length < 12) return setProblem("Use a passphrase of at least 12 characters. It's what keeps your API key safe in this browser.");
        if (setup && pass !== confirm) return setProblem("The passphrases don't match.");
        setBusy(true);
        const err = await (setup ? onSetup : onUnlock)({ email: email.trim(), passphrase: pass });
        setBusy(false);
        if (err) setProblem(err);
      }}
    >
      <p className="lib__lead">{setup ? "Set up a sign-in for this browser, then add your Claude API key. Review with Claude uses your key." : "Sign in to use Review with Claude."}</p>
      <div className="form">
        <div className="form__field">
          <label htmlFor={`${id}-email`}>Email</label>
          <input id={`${id}-email`} type="email" value={email} autoComplete="username" spellCheck={false} onChange={(e) => (setEmail(e.target.value), setProblem(""))} />
        </div>
        <div className="form__field">
          <label htmlFor={`${id}-pass`}>Passphrase</label>
          <input id={`${id}-pass`} type="password" value={pass} autoComplete={setup ? "new-password" : "current-password"} aria-describedby={setup ? `${id}-pass-hint` : undefined} onChange={(e) => (setPass(e.target.value), setProblem(""))} />
          {setup && (
            <span className="form__hint" id={`${id}-pass-hint`}>
              At least 12 characters. It can&apos;t be recovered.
            </span>
          )}
        </div>
        {setup && (
          <div className="form__field">
            <label htmlFor={`${id}-confirm`}>Passphrase again</label>
            <input id={`${id}-confirm`} type="password" value={confirm} autoComplete="new-password" onChange={(e) => (setConfirm(e.target.value), setProblem(""))} />
          </div>
        )}
      </div>
      <Problem text={problem} />
      <div className="admin__actions">
        <button className="btn btn--primary" type="submit" disabled={busy}>
          {busy ? "Working…" : setup ? "Set up and sign in" : "Sign in"}
        </button>
        {!setup && (
          <button type="button" className="btn btn--quiet" onClick={onForget}>
            Forgot the passphrase? Start over
          </button>
        )}
      </div>
    </form>
  );
}

function ClaudeSettings({
  state,
  onLoadModels,
  onSaveKey,
  onSignOut,
  onForget,
}: {
  state: Extract<AdminState, { kind: "open" }>;
  onLoadModels: (key: string | null) => Promise<{ models: ModelChoice[] } | { error: string }>;
  onSaveKey: (v: { key: string | null; model: ModelChoice; remember: boolean }) => Result;
  onSignOut: () => void;
  onForget: () => void;
}) {
  const id = useId();
  const saved = state.key;
  const [editing, setEditing] = useState(!saved || !state.model);
  const [key, setKey] = useState("");
  const [models, setModels] = useState<ModelChoice[] | null>(null);
  const [model, setModel] = useState(state.model?.id ?? "");
  const [remember, setRemember] = useState(saved?.remembered ?? true);
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState<"models" | "save" | null>(null);

  const load = async (k: string | null) => {
    setBusy("models");
    setProblem("");
    const r = await onLoadModels(k);
    setBusy(null);
    if ("error" in r) return setProblem(r.error);
    setModels(r.models);
    if (!r.models.some((m) => m.id === model)) setModel(r.models[0]?.id ?? "");
  };

  if (!editing && saved && state.model)
    return (
      <>
        <p className="lib__lead">
          Signed in as <strong>{state.email}</strong>. Review with Claude is on the Resume and Cover letter screens.
        </p>
        <dl className="admin__facts">
          <div>
            <dt>API key</dt>
            <dd>
              Ends in <span className="num">{saved.end}</span>
              <span className="admin__sub">{saved.remembered ? "Saved in this browser, locked with your passphrase" : "For this visit only"}</span>
            </dd>
          </div>
          <div>
            <dt>Model</dt>
            <dd>{state.model.label}</dd>
          </div>
        </dl>
        <p className="admin__privacy">A review sends the posting and the document&apos;s text to Anthropic, from this browser. Nothing else from your library goes with it.</p>
        <div className="admin__actions">
          <button className="btn" onClick={() => setEditing(true)}>
            Change key or model
          </button>
          <button className="btn btn--primary" onClick={onSignOut}>
            Sign out
          </button>
          <button className="btn btn--quiet" onClick={onForget}>
            Remove sign-in and key
          </button>
        </div>
      </>
    );

  const usingSaved = !!saved && !key;
  return (
    <form
      className="admin__form"
      onSubmit={async (e) => {
        e.preventDefault();
        const choice = models?.find((m) => m.id === model);
        if (!choice) return setProblem("Load the models your key can use, then choose one.");
        setBusy("save");
        const err = await onSaveKey({ key: key.trim() || null, model: choice, remember });
        setBusy(null);
        if (err) return setProblem(err);
        setEditing(false);
      }}
    >
      <p className="lib__lead">
        Signed in as <strong>{state.email}</strong>. Add your Claude API key, then choose the model to review with.
      </p>
      <div className="form form--single">
        <div className="form__field">
          <label htmlFor={`${id}-key`}>Claude API key{usingSaved && <span className="form__optional"> (leave empty to keep the one ending in {saved.end})</span>}</label>
          <div className="admin__inline">
            <input
              id={`${id}-key`}
              type="password"
              value={key}
              autoComplete="off"
              spellCheck={false}
              aria-describedby={`${id}-key-hint`}
              onChange={(e) => {
                setKey(e.target.value);
                setModels(null);
                setProblem("");
              }}
            />
            <button type="button" className="btn" disabled={busy !== null || (!key.trim() && !saved)} onClick={() => load(key.trim() || null)}>
              {busy === "models" ? "Checking…" : "Load models"}
            </button>
          </div>
          <span className="form__hint" id={`${id}-key-hint`}>
            From the Anthropic Console. Elevé checks it with Anthropic and lists the models it can use. Never shown again or included in downloads.
          </span>
        </div>
        <div className="form__field">
          <label htmlFor={`${id}-model`}>Model</label>
          <select id={`${id}-model`} value={model} disabled={!models} onChange={(e) => setModel(e.target.value)}>
            {!models && <option value="">Load models first</option>}
            {models?.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label}
              </option>
            ))}
          </select>
        </div>
        <label className="check">
          <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
          <span>
            Save the key in this browser for next time
            <span className="form__hint">Locked with your passphrase. Unchecked, it&apos;s forgotten when you sign out or close the tab.</span>
          </span>
        </label>
      </div>
      <Problem text={problem} />
      <div className="admin__actions">
        <button className="btn btn--primary" type="submit" disabled={busy !== null || !models}>
          {busy === "save" ? "Saving…" : "Save"}
        </button>
        {saved && state.model && (
          <button type="button" className="btn btn--quiet" onClick={() => setEditing(false)}>
            Cancel
          </button>
        )}
        <button type="button" className="btn btn--quiet" onClick={onSignOut}>
          Sign out
        </button>
      </div>
    </form>
  );
}

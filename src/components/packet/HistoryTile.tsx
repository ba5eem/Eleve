"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { takeSnapshot } from "@/lib/snapshots";
import { useApplications } from "@/lib/store";
import { appLabel, followUpHint, setNotes, type Application } from "@/lib/engine/application";
import { timeline } from "@/lib/engine/history";
import { shortDate, STATUS_DOT } from "@/components/app/bits";

const SAVE_AFTER = 400;

/** Notes, what happened when, and delete, for a saved application. */
export function HistoryTile({ app }: { app: Application }) {
  const router = useRouter();
  const update = useApplications((s) => s.update);
  const remove = useApplications((s) => s.remove);
  const [text, setText] = useState(app.notes ?? "");
  const [editing, setEditing] = useState(false);
  const pending = useRef<{ id: string; text: string } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const notesId = useId();

  const flush = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    const p = pending.current;
    pending.current = null;
    if (p) update(p.id, (a) => setNotes(a, p.text));
  };

  // Another tab, or a restore, changed the notes: show them unless the user is typing.
  useEffect(() => {
    if (!editing) setText(app.notes ?? "");
  }, [app.notes, editing]);

  // Write the last keystrokes when leaving this screen, or when the page is hidden or closed.
  useEffect(() => {
    const hide = () => flush();
    const vis = () => document.visibilityState === "hidden" && flush();
    window.addEventListener("pagehide", hide);
    document.addEventListener("visibilitychange", vis);
    return () => {
      window.removeEventListener("pagehide", hide);
      document.removeEventListener("visibilitychange", vis);
      flush();
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const onChange = (v: string) => {
    setText(v);
    pending.current = { id: app.id, text: v };
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(flush, SAVE_AFTER);
  };

  const hint = followUpHint(app);
  const events = timeline(app);

  return (
    <section aria-label="Notes and history" className="tile bg-sand p-5">
      <span className="label-quiet">Notes and history</span>
      {hint && <p className="mt-2 rounded-[12px] bg-st-send px-3 py-2 text-[13px]">{hint}</p>}
      <label htmlFor={notesId} className="mt-3 block text-sm font-semibold">
        Notes
      </label>
      <textarea
        id={notesId}
        className="input mt-1.5 min-h-24 resize-y text-sm"
        placeholder="Contacts, dates, salary talk, questions to ask"
        value={text}
        onFocus={() => setEditing(true)}
        onBlur={() => {
          flush();
          setEditing(false);
        }}
        onChange={(e) => onChange(e.target.value)}
      />
      <p className="mt-1 text-[12px] text-muted">Only for you. Notes stay on this device and never go into the packet.</p>

      <h3 className="mt-4 text-sm font-semibold">What happened</h3>
      <ol className="mt-2 space-y-2 border-l-2 border-line pl-3.5">
        {events.map((e, i) => (
          <li key={i} className="relative text-[13px]">
            <span aria-hidden className={`absolute top-[5px] -left-[19.5px] h-2 w-2 rounded-full ${e.status ? STATUS_DOT[e.status] : e.kind === "sent" ? "bg-tangerine" : "bg-fg"}`} />
            <span className="font-medium">{e.label}</span> <span className="text-muted">· {shortDate(e.at)}</span>
          </li>
        ))}
      </ol>

      <button
        className="mt-4 text-[13px] font-semibold text-bad hover:underline"
        onClick={async () => {
          if (!window.confirm(`Delete ${appLabel(app)}? The packet you sent and your notes are removed from this browser. Your library is not affected.`)) return;
          flush();
          await takeSnapshot("bulk-delete");
          remove(app.id);
          router.push("/applications/");
        }}
      >
        Delete this application
      </button>
    </section>
  );
}


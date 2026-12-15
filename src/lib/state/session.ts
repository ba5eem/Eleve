"use client";

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type { PacketEdits } from "../engine/edit";

/**
 * The posting being worked on in this tab, before it's saved as an
 * application. Kept in sessionStorage so a refresh or a detour to the library
 * doesn't lose it, and so it never outlives the tab.
 */
export interface SessionState {
  posting: string;
  url: string;
  /** Set when the user corrects what the posting reader found. */
  title: string;
  company: string;
  /** The application this packet was saved as, once saved. */
  savedId: string | null;
  /** The user's changes to the generated resume and letter, before saving. */
  edits: PacketEdits | null;
  setEdits: (edits: PacketEdits | null) => void;
  setPosting: (posting: string) => void;
  setUrl: (url: string) => void;
  setJob: (job: { title?: string; company?: string }) => void;
  markSaved: (id: string) => void;
  /** Start a new packet. */
  begin: (posting: string, url: string) => void;
  clear: () => void;
}

export const useSession = create<SessionState>()(
  persist(
    (set) => ({
      posting: "",
      url: "",
      title: "",
      company: "",
      savedId: null,
      edits: null,
      setEdits: (edits) => set({ edits }),
      setPosting: (posting) => set({ posting }),
      setUrl: (url) => set({ url }),
      setJob: (job) => set((s) => ({ title: job.title ?? s.title, company: job.company ?? s.company })),
      markSaved: (savedId) => set({ savedId }),
      begin: (posting, url) => set({ posting, url, title: "", company: "", savedId: null, edits: null }),
      clear: () => set({ posting: "", url: "", title: "", company: "", savedId: null, edits: null }),
    }),
    { name: "eleve-session", storage: createJSONStorage(() => sessionStorage), version: 2, migrate: (persisted) => ({ edits: null, ...(persisted as object) }) as SessionState },
  ),
);

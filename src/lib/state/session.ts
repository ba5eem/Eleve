"use client";

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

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
      setPosting: (posting) => set({ posting }),
      setUrl: (url) => set({ url }),
      setJob: (job) => set((s) => ({ title: job.title ?? s.title, company: job.company ?? s.company })),
      markSaved: (savedId) => set({ savedId }),
      begin: (posting, url) => set({ posting, url, title: "", company: "", savedId: null }),
      clear: () => set({ posting: "", url: "", title: "", company: "", savedId: null }),
    }),
    { name: "eleve-session", storage: createJSONStorage(() => sessionStorage), version: 1 },
  ),
);

"use client";

import { useCallback, useEffect, useState } from "react";
import { fromFile, fromLink, fromShare } from "@/lib/engine/incoming";
import { takeShared } from "@/lib/shared-in";
import { extractText, readProblem } from "@/lib/extract-text";
import { useNarrow } from "@/ui/DocEditor";
import { TabBar, TabIcon, type Tab } from "@/ui/TabBar";
import { ThemePicker, useTheme, useThemeColor } from "@/ui/ThemePicker";
import { useOwner } from "@/app-state/owner";
import { AdminPanel } from "@/ui/AdminPanel";
import { startOpportunity, useApplications, useOpen, useReady } from "@/app-state/store";
import { JobsScreen, OpportunityScreen, type Prefill } from "./Jobs";
import { LibraryScreen } from "./Library";
import { StorageAlert } from "./StorageAlert";
import { BackToSettings, SettingsScreen } from "./Settings";
import { THEMES } from "@/ui/themes";
import { LetterScreen, ResumeScreen, usePacket } from "./Packet";

/* The app. Its screens follow the approved design (docs/DESIGN.md). */

export type Screen = "jobs" | "opportunity" | "resume" | "letter" | "library" | "settings" | "signin" | "theme";
// Settings (the gear in the top bar) leads to Sign in and Theme; none of the three is a tab.
const SCREENS: Screen[] = ["jobs", "opportunity", "resume", "letter", "library", "settings", "signin", "theme"];

const TABS: (Tab & { key: Screen; label: string })[] = [
  { key: "jobs", label: "Opportunities", short: "Jobs", icon: "opportunity", href: "#" },
  { key: "resume", label: "Resume", short: "Resume", icon: "resume", href: "#resume" },
  { key: "letter", label: "Cover letter", short: "Letter", icon: "letter", href: "#letter" },
  { key: "library", label: "Library", short: "Library", icon: "library", href: "#library" },
];
const HREF: Record<Screen, string> = { jobs: "#", opportunity: "#opportunity", resume: "#resume", letter: "#letter", library: "#library", settings: "#settings", signin: "#signin", theme: "#theme" };
const tabOf = (s: Screen): Screen => (s === "opportunity" ? "jobs" : s === "signin" || s === "theme" ? "settings" : s);

function useScreen(): [Screen, (s: Screen) => void, (s: Screen) => void] {
  const [screen, setScreen] = useState<Screen>("jobs");
  useEffect(() => {
    const read = () => {
      const raw = location.hash.slice(1);
      // #admin was Sign in's old address.
      const h = (raw === "admin" ? "signin" : raw) as Screen;
      // A posting handed over in the hash is read by useIncoming, which then moves on to #opportunity.
      setScreen(SCREENS.includes(h) ? h : "jobs");
    };
    read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, []);
  const go = useCallback((s: Screen) => {
    location.hash = s === "jobs" ? "" : s;
    window.scrollTo({ top: 0 });
  }, []);
  return [screen, go, setScreen];
}

type LaunchQueue = { setConsumer: (fn: (p: { files?: FileSystemFileHandle[] }) => void) => void };

/**
 * What the app is opened with:
 * - "Open in Elevé" from Borderless: #title=…&company=…&url=…&jd=… (the query holds the title and link as a fallback);
 * - a posting shared from another app to the installed one: the service worker keeps it on the device and opens
 *   the app (installs from before that open ?title=…&text=…&url=…);
 * - a posting file opened with the installed app;
 * - an application from an old link (/packet/?id=…, forwarded as ?open=…).
 */
function useIncoming(ready: boolean, show: (s: Screen) => void, prefill: (p: Prefill) => void) {
  const open = useOpen((s) => s.open);
  useEffect(() => {
    if (!ready) return;
    const read = () => {
      if (!/(^#|&)(jd|title)=/.test(location.hash)) return false;
      const link = fromLink(location.hash);
      // The posting leaves the address bar, so a reload or a shared link doesn't carry it.
      // Without the posting's text there's nothing to build from: the paste box opens with what came.
      const to: Screen = link?.posting ? "opportunity" : "jobs";
      history.replaceState(history.state, "", `${location.pathname}${to === "jobs" ? "" : `#${to}`}`);
      if (link?.posting) open(startOpportunity(link.posting, { title: link.title, company: link.company, url: link.url }));
      else if (link)
        prefill({
          text: [link.title, link.company, link.url].filter(Boolean).join("\n") + "\n\n",
          note: "Borderless sent the title but not the posting. Paste the posting's text under it to continue.",
          job: { title: link.title, company: link.company, url: link.url },
        });
      show(to);
      return true;
    };
    const share = (params: { title?: string | null; text?: string | null; url?: string | null }) => {
      const shared = fromShare(params);
      if (!shared) return;
      prefill({ text: [shared.posting, shared.url].filter(Boolean).join("\n\n"), note: shared.note, job: { url: /^https?:\/\//i.test(shared.url) ? shared.url : "" } });
      show("jobs");
    };
    void takeShared().then((s) => s && share(s));
    const q = new URLSearchParams(location.search);
    if (!read() && location.search) {
      history.replaceState(history.state, "", `${location.pathname}${location.hash}`);
      const id = q.get("open");
      if (id) {
        if (useApplications.getState().apps.some((a) => a.id === id)) {
          open(id);
          show("opportunity");
        } else show("jobs");
      } else share({ title: q.get("title"), text: q.get("text"), url: q.get("url") });
    } else if (location.search) history.replaceState(history.state, "", `${location.pathname}${location.hash}`);
    (window as Window & { launchQueue?: LaunchQueue }).launchQueue?.setConsumer(async ({ files }) => {
      const handle = files?.[0];
      if (!handle) return;
      try {
        const file = await handle.getFile();
        const read = fromFile(file.name, await extractText(file));
        prefill({ text: read.posting, note: read.note });
      } catch (e) {
        prefill({ text: "", note: `Elevé couldn't read ${handle.name}. ${readProblem(e)}` });
      }
      show("jobs");
    });
    const onHash = () => void read();
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, [ready, show, open, prefill]);
}

export function EleveApp() {
  const [screen, go, show] = useScreen();
  // The theme key dates from /next/; kept so a chosen theme stays chosen.
  const [theme, setTheme] = useTheme("eleve:next:theme");
  useThemeColor(theme);
  const [dragging, setDragging] = useState(false);
  const narrow = useNarrow();
  const ready = useReady();
  const openId = useOpen((s) => s.id);
  const app = useApplications((s) => s.apps.find((a) => a.id === openId) ?? null);
  useEffect(() => useOpen.getState().load(), []);
  const [prefilled, setPrefilled] = useState<Prefill | null>(null);
  useIncoming(ready, show, setPrefilled);
  const packet = usePacket(app);
  const owner = useOwner();
  useEffect(() => useOwner.getState().load(), []);

  const link = (s: Screen) => ({
    href: HREF[s],
    "aria-current": tabOf(screen) === s ? ("page" as const) : undefined,
    onClick: (e: React.MouseEvent) => {
      e.preventDefault();
      go(s);
    },
  });
  const openApp = (id: string) => {
    useOpen.getState().open(id);
    go("opportunity");
  };

  return (
    <div data-theme={theme} className={`ev${dragging ? " is-dragging" : ""}`}>
      <header className="bar">
        <div className="container bar__in">
          <a className="wordmark" {...link("jobs")} aria-current={undefined}>
            Elevé
          </a>
          <nav className="steps" aria-label="Sections">
            {TABS.map((t) => (
              <a key={t.key} {...link(t.key)}>
                {t.label}
              </a>
            ))}
          </nav>
          <div className="bar__end">
            <a className="bar__gear" {...link("settings")} aria-label="Settings">
              <TabIcon name="settings" />
            </a>
          </div>
        </div>
      </header>
      <StorageAlert />
      <main aria-busy={!ready}>
        {!ready ? (
          <div className="container">
            <p className="lib__lead">Loading your library.</p>
          </div>
        ) : (
          <>
            <div className="screen" hidden={screen !== "jobs"}>
              <JobsScreen openId={openId} onOpen={openApp} onLibrary={() => go("library")} prefill={prefilled} />
            </div>
            <div className="screen" hidden={screen !== "opportunity"}>
              <OpportunityScreen app={app} packet={packet} onContinue={() => go("resume")} onBack={() => go("jobs")} onLibrary={() => go("library")} />
            </div>
            <div className="screen" hidden={screen !== "resume"}>
              <ResumeScreen app={app} packet={packet} active={screen === "resume"} onDragging={setDragging} onJobs={() => go("jobs")} onLibrary={() => go("library")} />
            </div>
            <div className="screen" hidden={screen !== "letter"}>
              <LetterScreen app={app} packet={packet} active={screen === "letter"} onDragging={setDragging} onJobs={() => go("jobs")} onLibrary={() => go("library")} />
            </div>
            <div className="screen" hidden={screen !== "library"}>
              <LibraryScreen active={screen === "library"} narrow={narrow} />
            </div>
          </>
        )}
        <div className="screen" hidden={screen !== "settings"}>
          <SettingsScreen
            signInDetail={owner.state.kind === "open" ? `Signed in as ${owner.state.email}${owner.state.model ? `, ${owner.state.model.label}` : ""}` : "Add your Claude API key for Review with Claude"}
            themeName={THEMES.find((t) => t.id === theme)?.name ?? "Night Shift"}
            signInHref={HREF.signin}
            themeHref={HREF.theme}
            onGo={go}
          />
        </div>
        <div className="screen" hidden={screen !== "signin"}>
          <div className="container settings__sub">
            <BackToSettings href={HREF.settings} onGo={() => go("settings")} />
          </div>
          {screen === "signin" && (
            <AdminPanel
              key={owner.state.kind}
              state={owner.state}
              note="Your key stays in this browser and goes only to Anthropic. A review sends the posting and the document's text, nothing else from your library."
              onSetup={(v) => owner.setUp(v.email, v.passphrase)}
              onUnlock={(v) => owner.signIn(v.email, v.passphrase)}
              onLoadModels={owner.loadModels}
              onSaveKey={(v) => owner.saveKey(v.key, v.model, v.remember)}
              onSignOut={owner.signOut}
              onForget={owner.forget}
            />
          )}
        </div>
        <div className="screen" hidden={screen !== "theme"}>
          <div className="container themes">
            <BackToSettings href={HREF.settings} onGo={() => go("settings")} />
            <h1>Theme</h1>
            <p className="themes__lead">Pick how Elevé looks. Your resume and cover letter always print on white.</p>
            <ThemePicker theme={theme} onChoose={setTheme} sample={app?.job.title || "Senior Software Engineer"} />
          </div>
        </div>
      </main>
      <footer className="container foot">
        Designed and built by <a href="https://cyclebyte.dev">cyclebyte</a>
      </footer>
      <TabBar tabs={TABS} current={tabOf(screen)} onGo={(k) => go(k as Screen)} />
    </div>
  );
}

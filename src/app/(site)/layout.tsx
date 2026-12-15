import Link from "next/link";
import "@fontsource-variable/bricolage-grotesque";
import "@fontsource-variable/instrument-sans";
import { MAKER } from "@/lib/maker";

const REPO = "https://github.com/ba5eem/Eleve";

const NAV = [
  { href: "/#how", label: "How it works", hide: "hidden md:inline-flex" },
  { href: "/#private", label: "Private", hide: "hidden md:inline-flex" },
  { href: "/scan/", label: "ATS scanner", hide: "hidden sm:inline-flex" },
  { href: "/#hire-me", label: "Hire me", hide: "inline-flex" },
];

/** Shell for the public pages: the app's Tint palette, a quiet header and a plain footer. */
export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="tint min-h-screen bg-bg text-fg">
      <header className="pt-[env(safe-area-inset-top)]">
        <div className="mx-auto flex h-[72px] max-w-[1320px] items-center justify-between gap-3 px-5 sm:px-8">
          <Link href="/" className="display text-[26px] leading-none">
            Elevé<span className="sr-only"> home</span>
          </Link>
          <nav aria-label="Main" className="flex items-center gap-0.5 text-sm font-semibold">
            {NAV.map((n) => (
              <a key={n.href} href={n.href} className={`${n.hide} min-h-10 items-center rounded-full px-3 text-muted hover:bg-sand hover:text-fg`}>
                {n.label}
              </a>
            ))}
            <Link href="/app/" className="ml-1.5 inline-flex min-h-10 items-center rounded-full bg-fg px-4 whitespace-nowrap text-bg hover:bg-accent hover:text-on-accent">
              Open app
            </Link>
          </nav>
        </div>
      </header>
      {children}
      <footer className="mx-auto max-w-[1320px] px-5 pt-4 pb-[max(2.5rem,env(safe-area-inset-bottom))] sm:px-8">
        <div className="flex flex-col gap-6 border-t border-rule pt-8 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <p className="display text-[22px] leading-none">Elevé</p>
            <p className="mt-2 max-w-sm text-sm text-muted">Free and open source. Runs in your browser, with no account and no data collected.</p>
          </div>
          <nav aria-label="Footer" className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-muted">
            <Link href="/app/" className="hover:text-fg">Open app</Link>
            <Link href="/scan/" className="hover:text-fg">Free ATS scanner</Link>
            <Link href="/library/" className="hover:text-fg">Career library</Link>
            <Link href="/privacy/" className="hover:text-fg">Privacy policy</Link>
            <a href={REPO} className="hover:text-fg" target="_blank" rel="noreferrer">Source on GitHub</a>
            <a href="/#hire-me" className="hover:text-fg">Designed by {MAKER.name}</a>
          </nav>
        </div>
      </footer>
    </div>
  );
}

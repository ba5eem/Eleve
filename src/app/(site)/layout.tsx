import Link from "next/link";
import { Logo } from "@/components/Logo";
import { MAKER } from "@/lib/maker";

const REPO = "https://github.com/ba5eem/Eleve";

export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-bg">
      <header className="fixed inset-x-0 top-0 z-40 pt-[env(safe-area-inset-top)]">
        <div className="px-3"><div className="mx-auto mt-3 flex h-14 max-w-6xl items-center justify-between rounded-2xl border border-white/10 bg-[#0b0d17]/70 px-4 backdrop-blur-xl">
          <Link href="/">
            <Logo light />
            <span className="sr-only"> home</span>
          </Link>
          <nav className="flex items-center gap-1 text-sm">
            <a href="/#features" className="hidden rounded-lg px-3 py-1.5 text-white/70 hover:text-white md:inline">
              Features
            </a>
            <a href="/#privacy" className="hidden rounded-lg px-3 py-1.5 text-white/70 hover:text-white md:inline">
              Privacy
            </a>
            <a href="/#hire-me" className="hidden rounded-lg px-3 py-1.5 text-white/70 hover:text-white sm:inline">
              Hire me
            </a>
            <Link href="/scan/" className="rounded-lg px-3 py-1.5 text-white/70 hover:text-white">
              ATS scanner
            </Link>
            <Link href="/app/" className="ml-1 rounded-lg bg-white px-3.5 py-1.5 font-semibold whitespace-nowrap text-[#0b0d17] hover:bg-white/90">
              Open app
            </Link>
          </nav>
        </div></div>
      </header>
      {children}
      <footer className="border-t border-line bg-surface">
        <div className="mx-auto flex max-w-6xl flex-col gap-6 px-6 py-10 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <Logo />
            <p className="mt-2 max-w-sm text-sm text-muted">Free resume tailoring that runs on your device. No ads, in-app purchases or account, and no data collected.</p>
          </div>
          <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-muted">
            <Link href="/app/" className="hover:text-fg">Open app</Link>
            <Link href="/scan/" className="hover:text-fg">Free ATS scanner</Link>
            <Link href="/library/" className="hover:text-fg">Career library</Link>
            <Link href="/privacy/" className="hover:text-fg">Privacy policy</Link>
            <a href={REPO} className="hover:text-fg" target="_blank" rel="noreferrer">Source on GitHub</a>
            <a href="/#hire-me" className="hover:text-fg">Designed by {MAKER.name}</a>
          </div>
        </div>
      </footer>
    </div>
  );
}

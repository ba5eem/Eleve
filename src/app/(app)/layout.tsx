import Link from "next/link";
import "@fontsource-variable/bricolage-grotesque";
import "@fontsource-variable/instrument-sans";
import { NavLink } from "@/components/app/NavLink";
import { StorageBanner } from "@/components/app/StorageBanner";

/** Shell for the app itself: the Tint palette, a compact header and a wide work area. */
export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="tint min-h-screen bg-bg text-fg">
      <header className="sticky top-0 z-30 border-b border-line bg-bg/90 pt-[env(safe-area-inset-top)] backdrop-blur print:hidden">
        <div className="mx-auto flex h-14 max-w-[1440px] items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
          <Link href="/" aria-label="Elevé home" className="display text-[24px] leading-none">
            Elevé
          </Link>
          <nav className="flex items-center gap-1 text-sm font-semibold">
            <NavLink href="/app/" match={["/packet/", "/apply/"]}>
              New
            </NavLink>
            <NavLink href="/applications/">Applications</NavLink>
            <NavLink href="/library/">Library</NavLink>
          </nav>
          <span className="label-quiet hidden items-center gap-1.5 lg:flex">
            <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M6 11h12v9H6zM8 11V8a4 4 0 0 1 8 0v3" />
            </svg>
            On this device · no account · works offline
          </span>
        </div>
      </header>
      <StorageBanner />
      <main className="mx-auto max-w-[1440px] px-4 py-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:px-6 lg:px-8">{children}</main>
      <footer className="mx-auto max-w-[1440px] px-4 pt-2 pb-10 text-xs text-muted sm:px-6 lg:px-8 print:hidden">
        Everything stays on this device ·{" "}
        <Link href="/scan/" className="hover:text-fg hover:underline">
          ATS scanner
        </Link>{" "}
        ·{" "}
        <Link href="/privacy/" className="hover:text-fg hover:underline">
          Privacy
        </Link>
      </footer>
    </div>
  );
}

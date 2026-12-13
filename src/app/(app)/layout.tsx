import Link from "next/link";
import { Logo } from "@/components/Logo";
import { NavLink } from "@/components/app/NavLink";
import { StorageBanner } from "@/components/app/StorageBanner";

/** Shell for the app itself: compact header, wide content area. */
export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <header className="sticky top-0 z-30 border-b border-line bg-surface/90 pt-[env(safe-area-inset-top)] backdrop-blur print:hidden">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4">
          <Link href="/" aria-label="Elevé home">
            <Logo wordmarkClassName="max-[359px]:hidden" />
          </Link>
          <nav className="flex items-center gap-0.5 text-sm min-[360px]:gap-1">
            <NavLink href="/app/" match={["/apply/"]}>
              <span className="sm:hidden">New</span>
              <span className="hidden sm:inline">New application</span>
            </NavLink>
            <NavLink href="/applications/">Applications</NavLink>
            <NavLink href="/library/">
              <span className="sm:hidden">Library</span>
              <span className="hidden sm:inline">Career library</span>
            </NavLink>
          </nav>
        </div>
      </header>
      <StorageBanner />
      <main className="mx-auto max-w-6xl px-4 py-6 pb-[max(1.5rem,env(safe-area-inset-bottom))]">{children}</main>
      <footer className="mx-auto max-w-6xl px-4 pt-4 pb-10 text-xs text-muted print:hidden">
        Everything stays on this device ·{" "}
        <Link href="/scan/" className="hover:text-fg hover:underline">
          ATS scanner
        </Link>{" "}
        ·{" "}
        <Link href="/privacy/" className="hover:text-fg hover:underline">
          Privacy
        </Link>
      </footer>
    </>
  );
}

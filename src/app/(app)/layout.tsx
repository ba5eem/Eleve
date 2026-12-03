import Link from "next/link";
import { Logo } from "@/components/Logo";

/** Shell for the app itself: compact header, wide content area. */
export default function AppLayout({ children }: { children: React.ReactNode }) {
  const nav = "rounded-md px-2.5 py-1.5 text-muted hover:bg-surface-2 hover:text-fg";
  return (
    <>
      <header className="sticky top-0 z-30 border-b border-line bg-surface/90 pt-[env(safe-area-inset-top)] backdrop-blur print:hidden">
        <div className="mx-auto flex h-14 max-w-[1500px] items-center justify-between px-4">
          <Link href="/" aria-label="Elevé home">
            <Logo />
          </Link>
          <nav className="flex items-center gap-1 text-sm">
            <Link href="/app/" className={nav}>
              Resumes
            </Link>
            <Link href="/library/" className={nav}>
              Library
            </Link>
            <Link href="/scan/" className={`${nav} hidden sm:inline`}>
              ATS scanner
            </Link>
          </nav>
        </div>
      </header>
      <main className="mx-auto max-w-[1500px] px-4 py-6 pb-[max(1.5rem,env(safe-area-inset-bottom))]">{children}</main>
    </>
  );
}

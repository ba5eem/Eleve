import Link from "next/link";
import "@fontsource-variable/bricolage-grotesque";
import "@fontsource-variable/instrument-sans";

/** Shell for a shared resume: the Tint palette, a short header and room for the page. */
export default function ViewLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="tint min-h-screen bg-bg text-fg">
      <header className="border-b border-line bg-bg/90 pt-[env(safe-area-inset-top)] print:hidden">
        <div className="mx-auto flex h-14 max-w-[1440px] items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
          <Link href="/" aria-label="Elevé home" className="display text-[24px] leading-none">
            Elevé
          </Link>
          <Link href="/app/" className="text-sm font-semibold hover:underline">
            Open the app
          </Link>
        </div>
      </header>
      <main className="mx-auto max-w-[1440px] px-4 py-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:px-6 lg:px-8">{children}</main>
      <footer className="mx-auto max-w-[1440px] px-4 pt-2 pb-10 text-xs text-muted sm:px-6 lg:px-8 print:hidden">
        Everything stays on this device ·{" "}
        <Link href="/privacy/" className="hover:text-fg hover:underline">
          Privacy
        </Link>
      </footer>
    </div>
  );
}

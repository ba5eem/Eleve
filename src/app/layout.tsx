import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { RegisterSW } from "@/components/RegisterSW";
import "./globals.css";

const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH || "";

export const metadata: Metadata = {
  title: "Elevé – Resume Tailor",
  description:
    "Tailor your resume to any job posting in minutes: multiple versions, keyword matching, ATS score, and one-click PDF/Word export. Runs entirely in your browser.",
  applicationName: "Elevé",
  manifest: `${BASE_PATH}/manifest.webmanifest`,
  icons: {
    icon: `${BASE_PATH}/icon.svg`,
    apple: `${BASE_PATH}/apple-touch-icon.png`,
  },
  appleWebApp: { capable: true, title: "Elevé", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#171a20" },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen font-sans antialiased">
        <RegisterSW />
        <header className="sticky top-0 z-30 border-b border-line bg-surface/90 pt-[env(safe-area-inset-top)] backdrop-blur print:hidden">
          <div className="mx-auto flex h-14 max-w-[1500px] items-center justify-between px-4">
            <Link href="/" className="flex items-center gap-2 text-lg font-semibold tracking-tight">
              <span className="grid h-8 w-8 place-items-center rounded-lg bg-accent font-serif text-lg leading-none text-white">é</span>
              Elevé
            </Link>
            <nav className="flex items-center gap-1 text-sm">
              <Link href="/" className="rounded-md px-2.5 py-1.5 text-muted hover:bg-surface-2 hover:text-fg">
                Resumes
              </Link>
              <Link href="/library/" className="rounded-md px-2.5 py-1.5 text-muted hover:bg-surface-2 hover:text-fg">
                Library
              </Link>
            </nav>
          </div>
        </header>
        <main className="mx-auto max-w-[1500px] px-4 py-6 pb-[max(1.5rem,env(safe-area-inset-bottom))]">{children}</main>
      </body>
    </html>
  );
}

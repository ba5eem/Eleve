"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

/** Header link that shows which part of the app you're in. "New" also covers an open packet. */
export function NavLink({ href, match, children }: { href: string; match?: string[]; children: React.ReactNode }) {
  const path = usePathname() ?? "";
  const on = [href, ...(match ?? [])].some((p) => path === p || path === p.replace(/\/$/, "") || path.startsWith(p));
  return (
    <Link
      href={href}
      aria-current={on ? "page" : undefined}
      className={`inline-flex min-h-10 items-center rounded-xl px-2.5 hover:bg-surface-2 hover:text-fg min-[360px]:px-3 ${on ? "bg-fg text-bg hover:bg-fg hover:text-bg" : "text-muted"}`}
    >
      {children}
    </Link>
  );
}

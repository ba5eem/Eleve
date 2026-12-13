"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

/** Header link that shows which part of the app you're in. "New application" also covers an open application. */
export function NavLink({ href, match, children }: { href: string; match?: string[]; children: React.ReactNode }) {
  const path = usePathname() ?? "";
  const on = [href, ...(match ?? [])].some((p) => path === p || path === p.replace(/\/$/, "") || path.startsWith(p));
  return (
    <Link
      href={href}
      aria-current={on ? "page" : undefined}
      className={`rounded-md px-2 py-1.5 min-[360px]:px-2.5 hover:bg-surface-2 hover:text-fg ${on ? "bg-surface-2 font-medium text-fg" : "text-muted"}`}
    >
      {children}
    </Link>
  );
}

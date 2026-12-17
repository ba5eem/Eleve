"use client";

/** The icons the tab bar and top bar use. */
export type TabIconName = "opportunity" | "resume" | "letter" | "library" | "theme" | "settings";

export function TabIcon({ name }: { name: TabIconName }) {
  const common = { width: 22, height: 22, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  switch (name) {
    case "opportunity":
      return (
        <svg {...common} aria-hidden="true">
          <rect x="3" y="7" width="18" height="13" rx="2" />
          <path d="M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2M3 13h18" />
        </svg>
      );
    case "resume":
      return (
        <svg {...common} aria-hidden="true">
          <path d="M6 3h9l4 4v14H6z" />
          <path d="M9 12h7M9 16h7M9 8h3" />
        </svg>
      );
    case "letter":
      return (
        <svg {...common} aria-hidden="true">
          <rect x="3" y="5" width="18" height="14" rx="2" />
          <path d="m4 7 8 6 8-6" />
        </svg>
      );
    case "library":
      return (
        <svg {...common} aria-hidden="true">
          <path d="M5 4h4v16H5zM10 4h4v16h-4z" />
          <path d="m15.5 5.2 3.8-1 3.2 14.6-3.8 1z" />
        </svg>
      );
    case "settings":
      return (
        <svg {...common} aria-hidden="true">
          <circle cx="12" cy="12" r="3" />
          <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" />
        </svg>
      );
    default:
      return (
        <svg {...common} aria-hidden="true">
          <circle cx="12" cy="12" r="8.5" />
          <path d="M12 3.5v17a8.5 8.5 0 0 0 0-17z" fill="currentColor" />
        </svg>
      );
  }
}

export interface Tab {
  key: string;
  short: string;
  icon: TabIconName;
  href: string;
}

/**
 * The phone tab bar: floating, icons only, and the open tab gets a soft
 * highlight and its name. Hidden on wide screens, which use top tabs.
 */
export function TabBar({ tabs, current, onGo }: { tabs: Tab[]; current: string; onGo: (key: string) => void }) {
  return (
    <nav className="tabs" aria-label="Sections">
      {tabs.map((t) => (
        <a
          key={t.key}
          className="tabs__tab"
          href={t.href}
          aria-current={current === t.key ? "page" : undefined}
          onClick={(e) => {
            e.preventDefault();
            onGo(t.key);
          }}
        >
          <span className="tabs__icon">
            <TabIcon name={t.icon} />
          </span>
          <span className={current === t.key ? "tabs__label" : "visually-hidden"}>{t.short}</span>
        </a>
      ))}
    </nav>
  );
}

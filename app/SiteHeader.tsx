"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { logoutAction } from "@/app/login/actions";
import CommandPalette from "@/app/CommandPalette";

const NAV_ITEMS = [
  { href: "/", label: "Portfolio" },
  { href: "/board", label: "Board" },
  { href: "/rollup", label: "Rollup" },
  { href: "/compare", label: "Compare" },
  { href: "/development", label: "Development" },
];

export default function SiteHeader({ isAdmin, children }: { isAdmin: boolean; children: ReactNode }) {
  const pathname = usePathname();
  const [paletteOpen, setPaletteOpen] = useState(false);

  return (
    <div className="site-shell">
      <aside className="site-sidebar">
        <Link href="/" className="site-logo">
          <span className="site-logo-mark" aria-hidden>
            TM
          </span>
          Deal Tracker
        </Link>

        <nav className="site-nav">
          {NAV_ITEMS.map((item) => {
            const active = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
            return (
              <Link key={item.href} href={item.href} className={`site-nav-item${active ? " active" : ""}`}>
                {item.label}
              </Link>
            );
          })}
          {isAdmin && (
            <Link href="/admin/users" className={`site-nav-item${pathname.startsWith("/admin") ? " active" : ""}`}>
              Users
            </Link>
          )}
        </nav>
      </aside>

      <div className="site-content">
        <header className="breadcrumb-header">
          <button
            type="button"
            onClick={() => setPaletteOpen(true)}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              width: 280,
              padding: "6px 10px",
              border: "1px solid var(--color-border-strong)",
              background: "var(--color-surface-2)",
              borderRadius: 8,
              color: "var(--color-text-faint)",
              fontSize: 13,
              cursor: "pointer",
              textAlign: "left",
            }}
          >
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
              <circle cx="11" cy="11" r="7" />
              <path d="m21 21-4.3-4.3" />
            </svg>
            <span style={{ flex: 1 }}>Search or ask the portfolio</span>
            <kbd
              style={{
                fontFamily: "var(--font-mono)",
                fontSize: 10.5,
                padding: "1px 5px",
                borderRadius: 4,
                background: "var(--color-surface-raised)",
                color: "var(--color-text-faint)",
              }}
            >
              ⌘K
            </kbd>
          </button>

          <div style={{ marginLeft: "auto", display: "flex", alignItems: "center", gap: 12 }}>
            <Link href="/deals/new" className="btn btn-primary btn-sm">
              New Deal
            </Link>

            <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, color: "var(--color-text-muted)" }}>
              <span>TMG</span>
              <span style={{ opacity: 0.5 }}>·</span>
              <form action={logoutAction}>
                <button
                  type="submit"
                  style={{
                    background: "none",
                    border: "none",
                    padding: 0,
                    font: "inherit",
                    color: "inherit",
                    cursor: "pointer",
                    textDecoration: "underline",
                    textUnderlineOffset: 2,
                  }}
                >
                  Log out
                </button>
              </form>
            </div>
          </div>
        </header>

        {children}

        <CommandPalette isAdmin={isAdmin} open={paletteOpen} setOpen={setPaletteOpen} />
      </div>
    </div>
  );
}

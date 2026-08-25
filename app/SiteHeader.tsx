"use client";

import Link from "next/link";
import { useState } from "react";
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

export default function SiteHeader({ isAdmin }: { isAdmin: boolean }) {
  const pathname = usePathname();
  const [paletteOpen, setPaletteOpen] = useState(false);

  return (
    <header className="site-header">
      <div className="site-header-inner">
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
              <Link
                key={item.href}
                href={item.href}
                className={`site-nav-item${active ? " active" : ""}`}
              >
                {item.label}
              </Link>
            );
          })}
          {isAdmin && (
            <Link
              href="/admin/users"
              className={`site-nav-item${pathname.startsWith("/admin") ? " active" : ""}`}
            >
              Users
            </Link>
          )}
        </nav>

        <div style={{ marginLeft: "auto", display: "flex", alignItems: "center", gap: 12 }}>
          <button
            type="button"
            onClick={() => setPaletteOpen(true)}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              width: 260,
              padding: "7px 11px",
              border: "1px solid rgba(255,255,255,.16)",
              background: "rgba(255,255,255,.07)",
              borderRadius: 8,
              color: "rgba(244,242,236,.55)",
              fontSize: 13,
              cursor: "pointer",
              textAlign: "left",
            }}
          >
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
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
                background: "rgba(255,255,255,.08)",
                color: "rgba(244,242,236,.5)",
              }}
            >
              ⌘K
            </kbd>
          </button>

          <Link href="/deals/new" className="btn btn-brass btn-sm">
            New Deal
          </Link>

          <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, color: "rgba(244,242,236,.6)" }}>
            <span>TMG</span>
            <span style={{ opacity: 0.4 }}>·</span>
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
      </div>

      <CommandPalette isAdmin={isAdmin} open={paletteOpen} setOpen={setPaletteOpen} />
    </header>
  );
}

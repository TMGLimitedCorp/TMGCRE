"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

interface DealLite {
  id: string;
  name: string;
}

interface QuickResult {
  deal_id: string;
  deal_name: string;
  source_filename: string;
  page_number: number | null;
  content: string;
}

const JUMP_TO = [
  { label: "Portfolio", href: "/" },
  { label: "Board", href: "/board" },
  { label: "Rollup", href: "/rollup" },
  { label: "Compare", href: "/compare" },
  { label: "Development", href: "/development" },
];

const ACTIONS = [
  { label: "New Deal", href: "/deals/new" },
  { label: "Export CSV", href: "/api/deals/export" },
];

export default function CommandPalette({
  isAdmin,
  open,
  setOpen,
}: {
  isAdmin: boolean;
  open: boolean;
  setOpen: (open: boolean | ((prev: boolean) => boolean)) => void;
}) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [deals, setDeals] = useState<DealLite[]>([]);
  const [asking, setAsking] = useState(false);
  const [answer, setAnswer] = useState<QuickResult[] | null>(null);
  const [answerError, setAnswerError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((o) => !o);
      } else if (e.key === "Escape" && open) {
        setOpen(false);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  useEffect(() => {
    if (open) {
      setQ("");
      setAnswer(null);
      setAnswerError(null);
      inputRef.current?.focus();
      fetch("/api/deals")
        .then((r) => (r.ok ? r.json() : []))
        .then((rows: DealLite[]) => setDeals(Array.isArray(rows) ? rows : []))
        .catch(() => setDeals([]));
    }
  }, [open]);

  if (!open) return null;

  const term = q.trim().toLowerCase();
  const filteredDeals = term ? deals.filter((d) => d.name.toLowerCase().includes(term)).slice(0, 6) : deals.slice(0, 6);
  const filteredJump = term ? JUMP_TO.filter((j) => j.label.toLowerCase().includes(term)) : JUMP_TO;
  const filteredActions = term ? ACTIONS.filter((a) => a.label.toLowerCase().includes(term)) : ACTIONS;
  const jumpList = isAdmin ? [...filteredJump, ...(("users".includes(term)) ? [{ label: "Users", href: "/admin/users" }] : [])] : filteredJump;

  function go(href: string) {
    setOpen(false);
    router.push(href);
  }

  async function ask() {
    if (!q.trim()) return;
    setAsking(true);
    setAnswer(null);
    setAnswerError(null);
    try {
      const res = await fetch(`/api/search/quick?q=${encodeURIComponent(q.trim())}`);
      const data = await res.json();
      if (!res.ok) {
        setAnswerError(data.error ?? "Search failed.");
      } else {
        setAnswer(data.results ?? []);
      }
    } catch {
      setAnswerError("Search failed.");
    }
    setAsking(false);
  }

  return (
    <div
      onClick={() => setOpen(false)}
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(20,32,28,.55)",
        backdropFilter: "blur(2px)",
        zIndex: 100,
        display: "flex",
        justifyContent: "center",
        paddingTop: 96,
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="card"
        style={{ width: 640, maxHeight: "70vh", overflowY: "auto", display: "grid", gap: 0, padding: 0 }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "12px 15px", borderBottom: "1px solid var(--color-border)" }}>
          <span className="badge" style={{ background: "var(--color-accent-bg-2)", color: "var(--color-accent-bright)" }}>
            Ask
          </span>
          <input
            ref={inputRef}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && e.shiftKey) {
                e.preventDefault();
                ask();
              } else if (e.key === "Enter") {
                const first = filteredDeals[0] ? `/deals/${filteredDeals[0].id}` : jumpList[0]?.href ?? filteredActions[0]?.href;
                if (first) go(first);
              }
            }}
            placeholder="Search or ask the portfolio"
            style={{ flex: 1, border: "none", outline: "none", background: "transparent", fontSize: 14.5, color: "var(--color-text)" }}
          />
          <span className="badge" style={{ background: "var(--color-surface-raised)", color: "var(--color-text-faint)" }}>
            ESC
          </span>
        </div>

        {(asking || answer || answerError) && (
          <div style={{ padding: "12px 15px", background: "var(--color-surface-subtle)", borderBottom: "1px solid var(--color-border)" }}>
            {asking && <p className="text-faint" style={{ margin: 0, fontSize: 13 }}>Searching…</p>}
            {answerError && <p className="text-danger" style={{ margin: 0, fontSize: 13 }}>{answerError}</p>}
            {answer && answer.length === 0 && (
              <p className="text-faint" style={{ margin: 0, fontSize: 13 }}>
                Nothing indexed on this deal yet — upload the OM and I can answer from it.
              </p>
            )}
            {answer && answer.length > 0 && (
              <div style={{ display: "grid", gap: 8 }}>
                {answer.map((r, i) => (
                  <div key={i} style={{ fontSize: 12.5 }}>
                    <span style={{ fontWeight: 600 }}>{r.deal_name}</span>{" "}
                    <span className="badge" style={{ background: "var(--color-surface-raised)", color: "var(--color-text-faint)", fontSize: 9 }}>
                      {r.source_filename}
                      {r.page_number ? ` p.${r.page_number}` : ""}
                    </span>
                    <div className="text-muted" style={{ marginTop: 2 }}>
                      {r.content.trim().slice(0, 180)}…
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        <div style={{ padding: "8px 8px" }}>
          {filteredDeals.length > 0 && (
            <PaletteGroup title="Deals">
              {filteredDeals.map((d) => (
                <PaletteRow key={d.id} label={d.name} hint="open" onClick={() => go(`/deals/${d.id}`)} />
              ))}
            </PaletteGroup>
          )}
          {jumpList.length > 0 && (
            <PaletteGroup title="Jump to">
              {jumpList.map((j) => (
                <PaletteRow key={j.href} label={j.label} hint="go" onClick={() => go(j.href)} />
              ))}
            </PaletteGroup>
          )}
          {filteredActions.length > 0 && (
            <PaletteGroup title="Actions">
              {filteredActions.map((a) => (
                <PaletteRow key={a.href} label={a.label} hint="run" onClick={() => go(a.href)} />
              ))}
            </PaletteGroup>
          )}
        </div>

        <div
          style={{
            display: "flex",
            gap: 14,
            padding: "8px 15px",
            background: "var(--color-surface-2)",
            fontSize: 10.5,
            color: "var(--color-text-faint)",
          }}
          className="tnum"
        >
          <span>↑↓ navigate</span>
          <span>↵ open</span>
          <span>⇧↵ ask across portfolio</span>
          <span>cites source + page</span>
        </div>
      </div>
    </div>
  );
}

function PaletteGroup({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div style={{ marginBottom: 4 }}>
      <div className="stat-label" style={{ padding: "6px 8px 4px" }}>{title}</div>
      {children}
    </div>
  );
}

function PaletteRow({ label, hint, onClick }: { label: string; hint: string; onClick: () => void }) {
  return (
    <div
      onClick={onClick}
      style={{
        display: "flex",
        justifyContent: "space-between",
        padding: "7px 8px",
        borderRadius: 6,
        cursor: "pointer",
        fontSize: 13.5,
      }}
      onMouseEnter={(e) => (e.currentTarget.style.background = "var(--color-surface-raised)")}
      onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
    >
      <span>{label}</span>
      <span className="text-faint" style={{ fontSize: 11 }}>{hint}</span>
    </div>
  );
}

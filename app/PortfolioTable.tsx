"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { titleCase, STAGE_BADGE_VARIANT, type Stage } from "@/lib/dealConstants";
import type { SortKey, SortDir } from "@/lib/portfolioMetrics";
import Badge from "@/app/Badge";

interface Deal {
  id: string;
  name: string;
  asset_class: string;
  stage: string;
  deal_category: string;
  purchase_price: number | null;
  going_in_cap_rate: number | null;
  target_irr: number | null;
  nextMilestone: { label: string; date: string; daysUntil: number } | null;
}

function usd(n: number | null): string {
  return n === null ? "—" : `$${Math.round(n).toLocaleString()}`;
}
function pct(n: number | null): string {
  return n === null ? "—" : `${n.toFixed(1)}%`;
}

const COLUMNS: { key: SortKey; label: string; align?: "right" }[] = [
  { key: "name", label: "Deal" },
  { key: "asset_class", label: "Asset Class" },
  { key: "deal_category", label: "Type" },
  { key: "stage", label: "Stage" },
  { key: "price", label: "Price", align: "right" },
  { key: "cap", label: "Cap", align: "right" },
  { key: "irr", label: "IRR", align: "right" },
  { key: "milestone", label: "Next Milestone" },
];

export default function PortfolioTable({
  deals,
  isAdmin,
  sortKey,
  sortDir,
  otherParams,
}: {
  deals: Deal[];
  isAdmin: boolean;
  sortKey: SortKey;
  sortDir: SortDir;
  /** Every non-sort URL param (q, filters, page) so a header click preserves the current view. */
  otherParams: Record<string, string>;
}) {
  const router = useRouter();
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [pending, setPending] = useState(false);

  const allSelected = deals.length > 0 && selected.size === deals.length;

  function toggleAll() {
    setSelected(allSelected ? new Set() : new Set(deals.map((d) => d.id)));
  }

  function toggleOne(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function deleteOne(id: string, name: string) {
    if (
      !window.confirm(
        `Delete "${name}"? This permanently removes its documents, attributes, and chat history. This cannot be undone.`
      )
    ) {
      return;
    }
    setPending(true);
    const res = await fetch(`/api/deals/${id}`, { method: "DELETE" });
    setPending(false);
    if (res.ok) {
      setSelected((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
      router.refresh();
    } else {
      alert("Failed to delete deal.");
    }
  }

  async function deleteSelected() {
    const count = selected.size;
    if (
      !window.confirm(
        `Delete ${count} selected deal${count === 1 ? "" : "s"}? This permanently removes their documents, attributes, and chat history. This cannot be undone.`
      )
    ) {
      return;
    }
    setPending(true);
    const results = await Promise.all(
      Array.from(selected).map((id) => fetch(`/api/deals/${id}`, { method: "DELETE" }))
    );
    setPending(false);
    const failedCount = results.filter((r) => !r.ok).length;
    setSelected(new Set());
    router.refresh();
    if (failedCount > 0) {
      alert(`${failedCount} deal(s) failed to delete.`);
    }
  }

  function sortHref(key: SortKey): string {
    const nextDir: SortDir = sortKey === key && sortDir === "asc" ? "desc" : "asc";
    const params = new URLSearchParams(otherParams);
    params.set("sort", key);
    params.set("dir", nextDir);
    return `/?${params.toString()}`;
  }

  return (
    <div>
      {isAdmin && selected.size > 0 && (
        <div
          className="card"
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            padding: "10px 16px",
            marginBottom: 12,
            background: "var(--color-accent-bg)",
            borderColor: "var(--color-accent-bg)",
          }}
        >
          <span style={{ fontSize: 14, fontWeight: 500 }}>{selected.size} selected</span>
          <button onClick={deleteSelected} disabled={pending} className="btn btn-danger btn-sm">
            {pending ? "Deleting…" : "Delete selected"}
          </button>
        </div>
      )}
      <table className="table">
        <thead>
          <tr>
            {isAdmin && (
              <th style={{ width: 32 }}>
                <input type="checkbox" checked={allSelected} onChange={toggleAll} aria-label="Select all deals" />
              </th>
            )}
            {COLUMNS.map((col) => {
              const active = sortKey === col.key;
              return (
                <th key={col.key} style={{ textAlign: col.align }}>
                  <Link
                    href={sortHref(col.key)}
                    style={{
                      textDecoration: "none",
                      color: active ? "var(--color-text)" : "inherit",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {col.label}
                    {active && <span style={{ marginLeft: 4, fontSize: 8 }}>{sortDir === "asc" ? "▲" : "▼"}</span>}
                  </Link>
                </th>
              );
            })}
            <th></th>
          </tr>
        </thead>
        <tbody>
          {deals.map((deal) => (
            <tr key={deal.id}>
              {isAdmin && (
                <td>
                  <input
                    type="checkbox"
                    checked={selected.has(deal.id)}
                    onChange={() => toggleOne(deal.id)}
                    aria-label={`Select ${deal.name}`}
                  />
                </td>
              )}
              <td>
                <Link href={`/deals/${deal.id}`} style={{ fontWeight: 500, textDecoration: "none" }}>
                  {deal.name}
                </Link>
              </td>
              <td>
                <Badge variant="neutral">{titleCase(deal.asset_class)}</Badge>
              </td>
              <td style={{ color: deal.deal_category === "development" ? "var(--color-accent-deep)" : "var(--color-text-muted)" }}>
                {titleCase(deal.deal_category)}
              </td>
              <td>
                <Badge variant={STAGE_BADGE_VARIANT[deal.stage as Stage] ?? "neutral"}>{titleCase(deal.stage)}</Badge>
              </td>
              <td className="tnum" style={{ textAlign: "right" }}>
                {usd(deal.purchase_price)}
              </td>
              <td className="tnum" style={{ textAlign: "right" }}>
                {pct(deal.going_in_cap_rate)}
              </td>
              <td
                className="tnum"
                style={{
                  textAlign: "right",
                  color:
                    deal.target_irr === null
                      ? undefined
                      : deal.target_irr >= 15
                        ? "var(--color-success)"
                        : "var(--color-danger)",
                }}
              >
                {pct(deal.target_irr)}
              </td>
              <td style={{ whiteSpace: "nowrap" }}>
                {deal.nextMilestone ? (
                  <>
                    {deal.nextMilestone.label}
                    {deal.nextMilestone.daysUntil <= 7 && (
                      <span
                        className="tnum"
                        style={{
                          marginLeft: 6,
                          fontSize: 10,
                          fontWeight: 600,
                          padding: "1px 5px",
                          borderRadius: 4,
                          background: "var(--color-danger-bg)",
                          color: "var(--color-danger)",
                        }}
                      >
                        {deal.nextMilestone.daysUntil}d
                      </span>
                    )}
                  </>
                ) : (
                  <span className="text-faint">—</span>
                )}
              </td>
              <td style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                <Link href={`/deals/${deal.id}/edit`} className="btn btn-secondary btn-sm" style={{ marginRight: 8 }}>
                  Edit
                </Link>
                {isAdmin && (
                  <button onClick={() => deleteOne(deal.id, deal.name)} disabled={pending} className="btn btn-danger btn-sm">
                    Delete
                  </button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

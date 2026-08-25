"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { STAGES, ASSET_CLASSES, titleCase, STAGE_BADGE_VARIANT, type Stage } from "@/lib/dealConstants";
import Badge from "@/app/Badge";

interface Deal {
  id: string;
  name: string;
  asset_class: string;
  stage: string;
}

type GroupBy = "stage" | "asset_class";

export default function KanbanBoard({ deals: initialDeals }: { deals: Deal[] }) {
  const router = useRouter();
  const [deals, setDeals] = useState(initialDeals);
  const [dragging, setDragging] = useState<string | null>(null);
  const [dragOverStage, setDragOverStage] = useState<string | null>(null);
  const [groupBy, setGroupBy] = useState<GroupBy>("stage");

  async function moveDeal(dealId: string, newStage: string) {
    const prev = deals;
    setDeals((ds) => ds.map((d) => (d.id === dealId ? { ...d, stage: newStage } : d)));
    const res = await fetch(`/api/deals/${dealId}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ stage: newStage }),
    });
    if (!res.ok) {
      setDeals(prev);
      alert("Failed to move deal.");
    } else {
      router.refresh();
    }
  }

  // Stage columns always render (they're drop targets even when empty).
  // Asset-class columns only render for classes with at least one deal.
  const columns = useMemo(() => {
    if (groupBy === "stage") {
      return STAGES.map((stage) => ({ key: stage, label: titleCase(stage), stage: stage as Stage }));
    }
    return ASSET_CLASSES.filter((ac) => deals.some((d) => d.asset_class === ac)).map((ac) => ({
      key: ac,
      label: titleCase(ac),
      stage: null,
    }));
  }, [groupBy, deals]);

  return (
    <div>
      <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 4 }}>
        <span className="text-muted" style={{ fontSize: 13 }}>
          Group by
        </span>
        <div style={{ display: "flex", gap: 4 }}>
          {(["stage", "asset_class"] as const).map((g) => (
            <button
              key={g}
              type="button"
              onClick={() => setGroupBy(g)}
              className={groupBy === g ? "btn btn-primary btn-sm" : "btn btn-secondary btn-sm"}
            >
              {g === "stage" ? "Stage" : "Asset class"}
            </button>
          ))}
        </div>
      </div>
      <p className="text-faint" style={{ marginBottom: 16 }}>
        {groupBy === "stage"
          ? "Drag a card between columns to move the deal. Stage changes write to the audit log."
          : `Grouped by asset class — switch to Stage to drag deals between stages.`}
      </p>

      <div style={{ display: "flex", gap: 16, overflowX: "auto", paddingBottom: 16 }}>
        {columns.map((col) => {
          const colDeals = deals.filter((d) => (groupBy === "stage" ? d.stage === col.key : d.asset_class === col.key));
          const isDropTarget = groupBy === "stage";
          return (
            <div
              key={col.key}
              onDragOver={
                isDropTarget
                  ? (e) => {
                      e.preventDefault();
                      setDragOverStage(col.key);
                    }
                  : undefined
              }
              onDragLeave={isDropTarget ? () => setDragOverStage((s) => (s === col.key ? null : s)) : undefined}
              onDrop={
                isDropTarget
                  ? (e) => {
                      e.preventDefault();
                      setDragOverStage(null);
                      if (dragging) moveDeal(dragging, col.key);
                    }
                  : undefined
              }
              style={{
                flex: "0 0 260px",
                background: dragOverStage === col.key ? "var(--color-accent-bg)" : "var(--color-surface-2)",
                borderRadius: "var(--radius-md)",
                padding: 12,
                minHeight: 420,
                transition: "background-color 0.12s ease",
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
                {col.stage ? (
                  <Badge variant={STAGE_BADGE_VARIANT[col.stage]}>{col.label}</Badge>
                ) : (
                  <span style={{ fontWeight: 600, fontSize: 12.5 }}>{col.label}</span>
                )}
                <span className="text-faint">{colDeals.length}</span>
              </div>
              <div style={{ display: "grid", gap: 8 }}>
                {colDeals.map((deal) => (
                  <div
                    key={deal.id}
                    draggable={isDropTarget}
                    onDragStart={isDropTarget ? () => setDragging(deal.id) : undefined}
                    onDragEnd={isDropTarget ? () => setDragging(null) : undefined}
                    className="card"
                    style={{ padding: 10, cursor: isDropTarget ? "grab" : "default" }}
                  >
                    <Link
                      href={`/deals/${deal.id}`}
                      style={{ fontWeight: 500, fontSize: 14, textDecoration: "none", display: "block", marginBottom: 6 }}
                    >
                      {deal.name}
                    </Link>
                    <Badge variant="neutral">{titleCase(deal.asset_class)}</Badge>
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

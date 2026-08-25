import Link from "next/link";
import { STAGE_BADGE_VARIANT, titleCase, type Stage } from "@/lib/dealConstants";
import { HURDLE_IRR_DEFAULT_PCT, type PortfolioStats } from "@/lib/portfolioMetrics";
import Badge from "@/app/Badge";

function compactUsd(n: number): string {
  if (Math.abs(n) >= 1_000_000) return `$${(n / 1_000_000).toFixed(1)}M`;
  if (Math.abs(n) >= 1_000) return `$${(n / 1_000).toFixed(0)}K`;
  return `$${Math.round(n).toLocaleString()}`;
}

export default function PortfolioStatsGrid({
  stats,
  currentStageFilter,
}: {
  stats: PortfolioStats;
  /** So a funnel row can tell whether it's the active filter and clicking it should clear vs. set. */
  currentStageFilter: string;
}) {
  const maxStageTotal = Math.max(1, ...stats.pipelineByStage.map((s) => s.total));

  return (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 12, marginBottom: 20 }}>
      <div className="stat-tile">
        <div className="stat-label">Live Pipeline</div>
        <div className="stat-value">{compactUsd(stats.livePipelineTotal)}</div>
        <div className="text-faint" style={{ fontSize: 11, marginTop: 2 }}>
          {stats.livePipelineCount} deal(s) across {stats.livePipelineAssetClasses} asset class(es)
        </div>
      </div>

      <div className="stat-tile stat-tile-highlight">
        <div className="stat-label">Stage-Weighted</div>
        <div className="stat-value" style={{ color: "var(--color-accent-deep)" }}>
          {compactUsd(stats.stageWeightedTotal)}
        </div>
        <div className="text-faint" style={{ fontSize: 11, marginTop: 2 }}>
          Σ price × stage probability
        </div>
      </div>

      <div className={stats.avgTargetIrr !== null && stats.avgTargetIrr < HURDLE_IRR_DEFAULT_PCT ? "stat-tile stat-tile-flag" : "stat-tile"}>
        <div className="stat-label">Avg Target IRR</div>
        <div
          className={stats.avgTargetIrr !== null && stats.avgTargetIrr < HURDLE_IRR_DEFAULT_PCT ? "stat-value stat-value-flag" : "stat-value"}
        >
          {stats.avgTargetIrr === null ? "—" : `${stats.avgTargetIrr.toFixed(1)}%`}
        </div>
        <div className="text-faint" style={{ fontSize: 11, marginTop: 2 }}>
          vs {HURDLE_IRR_DEFAULT_PCT}% hurdle
        </div>
      </div>

      <div className={stats.needsAttentionCount > 0 ? "stat-tile stat-tile-flag" : "stat-tile"}>
        <div className="stat-label">Needs Attention</div>
        <div className={stats.needsAttentionCount > 0 ? "stat-value stat-value-flag" : "stat-value"}>
          {stats.needsAttentionCount}
        </div>
        <div className="text-faint" style={{ fontSize: 11, marginTop: 2 }}>
          deadline inside 7 days
        </div>
      </div>

      <div className="stat-tile" style={{ gridColumn: "span 2", minWidth: 260 }}>
        <div className="stat-label" style={{ marginBottom: 8 }}>
          Pipeline by Stage
        </div>
        <div style={{ display: "grid", gap: 6 }}>
          {stats.pipelineByStage.map((row) => {
            const active = currentStageFilter === row.stage;
            const href = active ? "/" : `/?stage=${row.stage}`;
            return (
              <Link
                key={row.stage}
                href={href}
                style={{
                  display: "grid",
                  gridTemplateColumns: "76px 1fr 34px 64px",
                  alignItems: "center",
                  gap: 8,
                  textDecoration: "none",
                  padding: "2px 4px",
                  borderRadius: 4,
                  background: active ? "var(--color-accent-bg)" : "transparent",
                }}
              >
                <Badge variant={STAGE_BADGE_VARIANT[row.stage as Stage]}>{titleCase(row.stage)}</Badge>
                <div style={{ height: 9, borderRadius: 3, background: "var(--color-surface-raised)", overflow: "hidden" }}>
                  <div
                    style={{
                      height: "100%",
                      width: `${Math.max(2, (row.total / maxStageTotal) * 100)}%`,
                      background: "var(--color-accent)",
                      borderRadius: 3,
                    }}
                  />
                </div>
                <span className="tnum text-muted" style={{ fontSize: 11.5, textAlign: "right" }}>
                  {row.count}
                </span>
                <span className="tnum text-muted" style={{ fontSize: 11.5, textAlign: "right" }}>
                  {compactUsd(row.total)}
                </span>
              </Link>
            );
          })}
        </div>
      </div>
    </div>
  );
}

import { getCurrentUser } from "@/lib/session";
import { titleCase } from "@/lib/dealConstants";
import { getRollupDeals, computeRollupStats, POLICY_CAP_PCT } from "@/lib/rollup";

export const dynamic = "force-dynamic";

function usdCompact(n: number): string {
  if (Math.abs(n) >= 1_000_000) return `$${(n / 1_000_000).toFixed(1)}M`;
  if (Math.abs(n) >= 1_000) return `$${(n / 1_000).toFixed(0)}K`;
  return `$${Math.round(n).toLocaleString()}`;
}

export default async function RollupPage() {
  const currentUser = await getCurrentUser();
  const isAdmin = currentUser?.role === "admin";
  if (!currentUser) {
    return (
      <main className="page">
        <p className="text-danger">You must be signed in to view Rollup.</p>
      </main>
    );
  }

  const deals = await getRollupDeals(isAdmin ? null : currentUser.id);
  const stats = computeRollupStats(deals);

  const overCap = stats.topMarket !== null && stats.topMarket.pct > POLICY_CAP_PCT;
  const maxClassTotal = Math.max(1, ...stats.exposureByAssetClass.map((c) => c.total));
  const maxGeoTotal = Math.max(1, ...stats.geographicConcentration.map((g) => g.total));
  const maxMaturity = Math.max(1, ...stats.debtMaturityByYear.map((r) => r.total));
  const maxQuarterGross = Math.max(1, ...stats.weightedPipelineByQuarter.map((q) => q.gross));

  return (
    <main className="page" style={{ maxWidth: 1120 }}>
      <h1>Rollup</h1>
      <p className="text-faint" style={{ marginTop: 4, marginBottom: 20 }}>
        Exposure across owned and live deals. Dead deals excluded everywhere on this page.
      </p>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 12, marginBottom: 24 }}>
        <div className="stat-tile">
          <div className="stat-label">Total Capitalization</div>
          <div className="stat-value">{usdCompact(stats.totalCapitalization)}</div>
        </div>
        <div className="stat-tile">
          <div className="stat-label">Deployed</div>
          <div className="stat-value">{usdCompact(stats.deployed)}</div>
          <div className="text-faint" style={{ fontSize: 11 }}>closed deals only</div>
        </div>
        <div className="stat-tile">
          <div className="stat-label">Development Share</div>
          <div className="stat-value">{stats.developmentSharePct.toFixed(1)}%</div>
          <div className="text-faint" style={{ fontSize: 11 }}>of total capitalization</div>
        </div>
        <div className={overCap ? "stat-tile stat-tile-flag" : "stat-tile"}>
          <div className="stat-label">Top Market Share</div>
          <div className={overCap ? "stat-value stat-value-flag" : "stat-value"}>
            {stats.topMarket ? `${stats.topMarket.pct.toFixed(0)}%` : "—"}
          </div>
          <div className="text-faint" style={{ fontSize: 11 }}>
            {stats.topMarket ? `${stats.topMarket.name} — policy cap ${POLICY_CAP_PCT}%` : "no submarket on file yet"}
          </div>
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1.25fr 1fr", gap: 16, marginBottom: 16 }}>
        <div className="card">
          <h3>Exposure by Asset Class</h3>
          {stats.exposureByAssetClass.length === 0 ? (
            <p className="text-muted">No purchase price data on file yet.</p>
          ) : (
            <>
              <div style={{ display: "grid", gap: 8 }}>
                {stats.exposureByAssetClass.map((row) => (
                  <div key={row.assetClass} style={{ display: "grid", gridTemplateColumns: "96px 1fr 64px 40px", alignItems: "center", gap: 8 }}>
                    <span style={{ fontSize: 12.5 }}>{titleCase(row.assetClass)}</span>
                    <div style={{ height: 20, borderRadius: 4, background: "var(--color-surface-raised)", overflow: "hidden", display: "flex" }}>
                      <div style={{ width: `${(row.acquisition / maxClassTotal) * 100}%`, background: "var(--color-accent)" }} />
                      <div style={{ width: `${(row.development / maxClassTotal) * 100}%`, background: "var(--color-accent-mid)" }} />
                    </div>
                    <span className="tnum text-muted" style={{ fontSize: 11.5, textAlign: "right" }}>{usdCompact(row.total)}</span>
                    <span className="tnum text-faint" style={{ fontSize: 11.5, textAlign: "right" }}>{row.sharePct.toFixed(0)}%</span>
                  </div>
                ))}
              </div>
              <div style={{ display: "flex", gap: 14, marginTop: 10, fontSize: 11 }} className="text-faint">
                <span><span style={{ display: "inline-block", width: 9, height: 9, background: "var(--color-accent)", borderRadius: 2, marginRight: 4 }} />Acquisition</span>
                <span><span style={{ display: "inline-block", width: 9, height: 9, background: "var(--color-accent-mid)", borderRadius: 2, marginRight: 4 }} />Development</span>
              </div>
            </>
          )}
        </div>

        <div className="card">
          <h3>Geographic Concentration</h3>
          <p className="text-faint" style={{ marginTop: -6, marginBottom: 10, fontSize: 11 }}>
            By submarket on file — {stats.unclassifiedGeographyCount} deal(s) have none recorded and are excluded below.
          </p>
          {stats.geographicConcentration.length === 0 ? (
            <p className="text-muted">No submarket data on file yet.</p>
          ) : (
            <>
              <div style={{ display: "grid", gap: 6 }}>
                {stats.geographicConcentration.map((row) => {
                  const over = row.pct > POLICY_CAP_PCT;
                  return (
                    <div key={row.market} style={{ display: "grid", gridTemplateColumns: "1fr 50px", alignItems: "center", gap: 8 }}>
                      <div>
                        <div style={{ fontSize: 11.5, marginBottom: 2 }}>{row.market}</div>
                        <div style={{ height: 8, borderRadius: 3, background: "var(--color-surface-raised)" }}>
                          <div
                            style={{
                              height: "100%",
                              width: `${Math.max(2, (row.total / maxGeoTotal) * 100)}%`,
                              borderRadius: 3,
                              background: over ? "var(--color-warning)" : "var(--color-accent)",
                            }}
                          />
                        </div>
                      </div>
                      <span className="tnum text-muted" style={{ fontSize: 11.5, textAlign: "right" }}>{row.pct.toFixed(0)}%</span>
                    </div>
                  );
                })}
              </div>
              {stats.topMarket && (
                <p
                  style={{
                    marginTop: 10,
                    marginBottom: 0,
                    fontSize: 11.5,
                    padding: "6px 8px",
                    borderRadius: 6,
                    background: overCap ? "var(--color-warning-bg)" : "var(--color-accent-bg)",
                    color: overCap ? "var(--color-warning)" : "var(--color-accent-deep)",
                  }}
                >
                  {stats.topMarket.name} is {stats.topMarket.pct.toFixed(0)}% of total capitalization across{" "}
                  {stats.geographicConcentration[0].dealCount} deal(s)
                  {overCap ? `, above the ${POLICY_CAP_PCT}% policy cap.` : "."}
                </p>
              )}
            </>
          )}
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1.15fr", gap: 16 }}>
        <div className="card">
          <h3>Debt Maturity Ladder</h3>
          <p className="text-faint" style={{ marginTop: -6, marginBottom: 10, fontSize: 11 }}>
            Approximated from closing date + loan term on file — deals missing either aren&rsquo;t included.
          </p>
          <div style={{ display: "flex", alignItems: "flex-end", gap: 8, height: 110 }}>
            {stats.debtMaturityByYear.map((row) => {
              const isPeak = row.total > maxMaturity * 0.85;
              return (
                <div key={row.year} style={{ flex: 1, textAlign: "center" }}>
                  <div className="tnum" style={{ fontSize: 10.5, marginBottom: 3 }}>
                    {row.total > 0 ? usdCompact(row.total) : ""}
                  </div>
                  <div
                    style={{
                      height: row.total > 0 ? `${22 + (row.total / maxMaturity) * 74}px` : "4px",
                      borderRadius: "4px 4px 0 0",
                      background: isPeak ? "var(--color-warning)" : "var(--color-accent-mid)",
                    }}
                  />
                  <div className="text-faint tnum" style={{ fontSize: 10.5, marginTop: 3 }}>{row.year}</div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="card">
          <h3>Weighted Pipeline by Quarter</h3>
          {stats.weightedPipelineByQuarter.length === 0 ? (
            <p className="text-muted">No expected close dates on file yet.</p>
          ) : (
            <>
              <div style={{ display: "grid", gap: 6 }}>
                {stats.weightedPipelineByQuarter.map((row) => (
                  <div key={row.quarter} style={{ display: "grid", gridTemplateColumns: "56px 1fr 62px 58px", alignItems: "center", gap: 6 }}>
                    <span className="tnum text-faint" style={{ fontSize: 11 }}>{row.quarter}</span>
                    <div style={{ position: "relative", height: 22, borderRadius: 3, background: "var(--color-accent-bg)", overflow: "hidden" }}>
                      <div
                        style={{
                          position: "absolute",
                          inset: 0,
                          width: `${(row.gross / maxQuarterGross) * 100}%`,
                          background: "var(--color-accent-bg)",
                        }}
                      />
                      <div
                        style={{
                          position: "absolute",
                          top: 0,
                          bottom: 0,
                          left: 0,
                          width: `${(row.weighted / maxQuarterGross) * 100}%`,
                          background: "var(--color-accent)",
                        }}
                      />
                    </div>
                    <span className="tnum" style={{ fontSize: 11.5, textAlign: "right", color: "var(--color-accent-deep)" }}>{usdCompact(row.weighted)}</span>
                    <span className="tnum text-faint" style={{ fontSize: 11.5, textAlign: "right" }}>{usdCompact(row.gross)}</span>
                  </div>
                ))}
              </div>
              <div style={{ display: "flex", gap: 14, marginTop: 10, fontSize: 11 }} className="text-faint">
                <span><span style={{ display: "inline-block", width: 9, height: 9, background: "var(--color-accent)", borderRadius: 2, marginRight: 4 }} />Weighted</span>
                <span><span style={{ display: "inline-block", width: 9, height: 9, background: "var(--color-accent-bg)", borderRadius: 2, marginRight: 4 }} />Gross</span>
              </div>
            </>
          )}
        </div>
      </div>
    </main>
  );
}

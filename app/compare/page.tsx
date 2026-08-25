import Link from "next/link";
import { query } from "@/lib/db";
import { getCurrentUser } from "@/lib/session";
import { titleCase, STAGE_BADGE_VARIANT, HURDLE_IRR_DEFAULT_PCT, type Stage } from "@/lib/dealConstants";
import { hasUnderwritingContent, buildCompareCard, bestRiskAdjusted, bestByMetric, type CompareCard } from "@/lib/compare";
import Badge from "@/app/Badge";

export const dynamic = "force-dynamic";

interface DealRow {
  id: string;
  name: string;
  asset_class: string;
  stage: string;
}

function usd(n: number): string {
  return `$${Math.round(n).toLocaleString()}`;
}
function usdCompact(n: number): string {
  return Math.abs(n) >= 1_000_000 ? `$${(n / 1_000_000).toFixed(1)}M` : usd(n);
}
function pct(n: number | null): string {
  return n === null ? "—" : `${n.toFixed(1)}%`;
}
function unitValue(n: number | null): string {
  return n === null ? "—" : Math.abs(n) >= 1000 ? `$${(n / 1000).toFixed(0)}K` : usd(n);
}

function toggleHref(selected: string[], id: string): string {
  let next: string[];
  if (selected.includes(id)) {
    next = selected.filter((x) => x !== id);
  } else {
    next = [...selected, id];
    if (next.length > 3) next = next.slice(1);
  }
  return `/compare?deals=${next.join(",")}`;
}

export default async function ComparePage({ searchParams }: { searchParams?: Promise<{ deals?: string }> }) {
  const params = await searchParams;
  const selectedIds = (params?.deals ?? "").split(",").filter(Boolean).slice(0, 3);

  const currentUser = await getCurrentUser();
  const isAdmin = currentUser?.role === "admin";
  if (!currentUser) {
    return (
      <main className="page">
        <p className="text-danger">You must be signed in to view Compare.</p>
      </main>
    );
  }

  const deals = await query<DealRow>(
    isAdmin
      ? `select id, name, asset_class, stage from deals order by created_at desc`
      : `select id, name, asset_class, stage from deals where owner_id = $1 order by created_at desc`,
    isAdmin ? [] : [currentUser.id]
  );

  const priceRows = await query<{ deal_id: string; value: unknown }>(
    `select deal_id, value from deal_attributes where key = 'purchase_price'`
  );
  const underwrittenIds = new Set(priceRows.filter((r) => typeof r.value === "number").map((r) => r.deal_id));

  const selectableDeals = deals.filter((d) => d.asset_class !== "condo" && underwrittenIds.has(d.id));
  const selectableIds = new Set(selectableDeals.map((d) => d.id));

  const cards: CompareCard[] = [];
  for (const id of selectedIds) {
    if (!selectableIds.has(id)) continue;
    const deal = deals.find((d) => d.id === id);
    if (!deal) continue;

    const attributes = await query<{ key: string; value: unknown }>(
      `select key, value from deal_attributes where deal_id = $1`,
      [id]
    );
    const submarket = attributes.find((a) => a.key === "submarket")?.value;
    const comps = await query<{ price_per_unit: string | null; price_per_sqft: string | null; cap_rate: string | null }>(
      `select price_per_unit, price_per_sqft, cap_rate from comps where deal_id = $1`,
      [id]
    );

    cards.push(
      buildCompareCard(
        { id: deal.id, name: deal.name, submarket: typeof submarket === "string" ? submarket : null, asset_class: deal.asset_class, stage: deal.stage },
        attributes,
        comps.map((c) => ({
          price_per_unit: c.price_per_unit ? Number(c.price_per_unit) : null,
          price_per_sqft: c.price_per_sqft ? Number(c.price_per_sqft) : null,
          cap_rate: c.cap_rate ? Number(c.cap_rate) : null,
        }))
      )
    );
  }

  const crownedId = cards.length >= 2 ? bestRiskAdjusted(cards) : null;
  const best = cards.length >= 2 ? bestByMetric(cards) : null;

  return (
    <main className="page" style={{ maxWidth: 1200 }}>
      <h1>Compare</h1>
      <p className="text-faint" style={{ marginTop: 4 }}>
        Each deal on its own underwriting assumptions, same model. Best figure in each row is marked.
      </p>

      <div className="card" style={{ marginTop: 16, marginBottom: 24 }}>
        <h3>Swap In</h3>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
          {deals.map((d) => {
            const selectable = selectableIds.has(d.id);
            const selected = selectedIds.includes(d.id);
            if (!selectable) {
              return (
                <span
                  key={d.id}
                  className="badge"
                  style={{ background: "transparent", border: "1px solid var(--color-border)", color: "var(--color-text-disabled)" }}
                >
                  {d.name} · not underwritten
                </span>
              );
            }
            return (
              <Link
                key={d.id}
                href={toggleHref(selectedIds, d.id)}
                className="badge"
                style={{
                  textDecoration: "none",
                  cursor: "pointer",
                  border: "1px solid",
                  borderColor: selected ? "rgba(18,128,92,.35)" : "var(--color-border-strong)",
                  background: selected ? "var(--color-accent-bg-2)" : "var(--color-surface)",
                  color: selected ? "var(--color-accent-deep)" : "var(--color-text-muted)",
                }}
              >
                {d.name}
              </Link>
            );
          })}
        </div>
      </div>

      {cards.length < 2 ? (
        <p className="text-muted">Select at least two underwritten deals above to compare them.</p>
      ) : (
        <div style={{ display: "grid", gridTemplateColumns: `repeat(${cards.length}, 1fr)`, gap: 16 }}>
          {cards.map((c) => (
            <CompareCardView key={c.dealId} card={c} isBest={crownedId === c.dealId} best={best!} />
          ))}
        </div>
      )}
    </main>
  );
}

function CompareCardView({ card: c, isBest, best }: { card: CompareCard; isBest: boolean; best: Record<"price" | "irr" | "multiple" | "dscr", string | null> }) {
  const maxRamp = Math.max(1, ...c.noiRamp.map((y) => y.noi));
  const basisPct =
    c.basis.subjectPerUnit !== null && c.basis.low !== null && c.basis.high !== null && c.basis.high > c.basis.low
      ? Math.min(97, Math.max(3, ((c.basis.subjectPerUnit - c.basis.low) / (c.basis.high - c.basis.low)) * 100))
      : null;

  return (
    <div
      className="card"
      style={{
        display: "grid",
        gap: 14,
        borderColor: isBest ? "rgba(18,128,92,.4)" : undefined,
      }}
    >
      <div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
          <span style={{ fontSize: 14, fontWeight: 600, letterSpacing: "-0.008em", lineHeight: 1.25 }}>{c.name}</span>
          {isBest && (
            <span
              className="badge"
              style={{ background: "var(--color-accent-bg)", border: "1px solid var(--color-accent)", color: "var(--color-accent-deep)" }}
            >
              Best Risk-Adj
            </span>
          )}
        </div>
        {c.submarket && <div className="text-faint">{c.submarket}</div>}
        <div style={{ display: "flex", gap: 6, marginTop: 6 }}>
          <Badge variant="neutral">{titleCase(c.assetClass)}</Badge>
          <Badge variant={STAGE_BADGE_VARIANT[c.stage as Stage] ?? "neutral"}>{titleCase(c.stage)}</Badge>
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 1, background: "var(--color-border)" }}>
        <MetricCell label="Price" value={usdCompact(c.results.totalProjectCost)} best={best.price === c.dealId} />
        <MetricCell
          label="Levered IRR"
          value={pct(c.results.leveredIrrPct)}
          best={best.irr === c.dealId}
          tone={c.results.leveredIrrPct !== null ? (c.results.leveredIrrPct >= HURDLE_IRR_DEFAULT_PCT ? "good" : "bad") : undefined}
        />
        <MetricCell label="Equity Multiple" value={`${c.results.equityMultiple.toFixed(2)}x`} best={best.multiple === c.dealId} />
        <MetricCell
          label="DSCR"
          value={c.results.dscr === null ? "—" : `${c.results.dscr.toFixed(2)}x`}
          best={best.dscr === c.dealId}
          tone={c.results.dscr !== null ? (c.results.dscr < 1.25 ? "bad" : undefined) : undefined}
        />
      </div>

      <div>
        <div className="stat-label" style={{ marginBottom: 4 }}>
          NOI Ramp
        </div>
        <div style={{ display: "flex", alignItems: "flex-end", gap: 5, height: 52 }}>
          {c.noiRamp.map((y) => (
            <div
              key={y.year}
              title={usd(y.noi)}
              style={{
                flex: 1,
                height: `${Math.max(4, (y.noi / maxRamp) * 52)}px`,
                background: y.year === 1 ? "var(--color-text-disabled)" : "var(--color-accent-mid)",
                borderRadius: "3px 3px 0 0",
              }}
            />
          ))}
        </div>
        <div className="text-faint" style={{ fontSize: 11, marginTop: 2 }}>
          Y1 {usdCompact(c.noiRamp[0]?.noi ?? 0)} / Y{c.noiRamp.length} {usdCompact(c.noiRamp.at(-1)?.noi ?? 0)}
        </div>
      </div>

      <div>
        <div className="stat-label" style={{ marginBottom: 4 }}>
          Basis vs. Comp Set ({c.basis.unitLabel})
        </div>
        {c.basis.low === null || c.basis.subjectPerUnit === null ? (
          <p className="text-faint" style={{ margin: 0, fontSize: 12 }}>
            Not enough comps or unit data to plot.
          </p>
        ) : (
          <>
            <div style={{ position: "relative", height: 16 }}>
              <div style={{ position: "absolute", top: 6, left: 0, right: 0, height: 5, background: "var(--color-surface-raised)", borderRadius: 3 }} />
              {basisPct !== null && (
                <div
                  style={{
                    position: "absolute",
                    top: 3,
                    left: `${basisPct}%`,
                    width: 11,
                    height: 11,
                    borderRadius: "50%",
                    transform: "translateX(-50%)",
                    background:
                      c.basis.median !== null && c.basis.subjectPerUnit <= c.basis.median ? "var(--color-accent)" : "var(--color-warning)",
                  }}
                />
              )}
            </div>
            <div className="tnum text-faint" style={{ display: "flex", justifyContent: "space-between", fontSize: 10.5 }}>
              <span>{unitValue(c.basis.low)}</span>
              <span>median {unitValue(c.basis.median)}</span>
              <span>{unitValue(c.basis.high)}</span>
            </div>
            {c.basis.median !== null && (
              <p className="text-faint" style={{ fontSize: 11, marginTop: 2 }}>
                {unitValue(c.basis.subjectPerUnit)} —{" "}
                {(((c.basis.subjectPerUnit - c.basis.median) / c.basis.median) * 100).toFixed(1)}% vs. comp median
              </p>
            )}
          </>
        )}
      </div>

      <div>
        <div className="stat-label" style={{ marginBottom: 4 }}>
          Sensitivity at ±50bp Exit
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 4 }}>
          {(["minus50", "base", "plus50"] as const).map((k) => {
            const v = c.sensitivity[k];
            const clears = v !== null && v >= HURDLE_IRR_DEFAULT_PCT;
            return (
              <div
                key={k}
                className="tnum"
                style={{
                  textAlign: "center",
                  padding: "6px 4px",
                  borderRadius: 4,
                  fontSize: 12.5,
                  fontWeight: 600,
                  background: clears ? "var(--color-success-bg)" : "var(--color-danger-bg)",
                  color: clears ? "var(--color-success)" : "var(--color-danger)",
                }}
              >
                {pct(v)}
              </div>
            );
          })}
        </div>
        <div className="text-faint" style={{ display: "flex", justifyContent: "space-between", fontSize: 10, marginTop: 2 }}>
          <span>−50bp</span>
          <span>base</span>
          <span>+50bp</span>
        </div>
      </div>

      {c.flags.length > 0 && (
        <div>
          <div className="stat-label" style={{ marginBottom: 4 }}>
            Flags
          </div>
          <ul style={{ margin: 0, padding: 0, listStyle: "none", display: "grid", gap: 4 }}>
            {c.flags.map((f, i) => (
              <li key={i} style={{ fontSize: 11.5, borderLeft: "3px solid var(--color-warning)", paddingLeft: 6 }}>
                {f}
              </li>
            ))}
          </ul>
        </div>
      )}

      <div style={{ display: "flex", gap: 8 }}>
        <Link href={`/deals/${c.dealId}`} className="btn btn-secondary btn-sm" style={{ flex: 1 }}>
          Open deal
        </Link>
        {c.clearsHurdle ? (
          <Link href={`/deals/${c.dealId}?tab=IC%20Memo`} className="btn btn-primary btn-sm" style={{ flex: 1, textAlign: "center" }}>
            Take to IC
          </Link>
        ) : (
          <span className="btn btn-secondary btn-sm" style={{ flex: 1, textAlign: "center", cursor: "default", opacity: 0.7 }}>
            Park
          </span>
        )}
      </div>
    </div>
  );
}

function MetricCell({ label, value, best, tone }: { label: string; value: string; best: boolean; tone?: "good" | "bad" }) {
  return (
    <div style={{ background: "var(--color-surface)", padding: "8px 10px" }}>
      <div className="stat-label">{label}</div>
      <div className="tnum" style={{ fontSize: 17, fontWeight: 600, color: tone === "good" ? "var(--color-success)" : tone === "bad" ? "var(--color-danger)" : undefined }}>
        {value}
        {best && (
          <span className="tnum" style={{ marginLeft: 6, fontSize: 8.5, fontWeight: 600, color: "var(--color-success)" }}>
            BEST
          </span>
        )}
      </div>
    </div>
  );
}

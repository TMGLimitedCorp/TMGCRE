// Rollup view (feature 2): portfolio-wide exposure, concentration, and debt
// maturity. Dead deals excluded everywhere on this view, per the brief.
//
// Two fields the brief calls for genuinely don't exist anywhere in this
// schema -- deal geography (state/market) and loan maturity date -- and
// adding either as a real `deals` column would mean a migration + backfill
// plan for every existing deal. Rather than block this feature on that,
// both are approximated from data already on file:
//   - Geography: the existing free-text `submarket` deal_attribute
//     (lib/attributeSchemas.ts). Inconsistent/optional today, same
//     caveat the codebase already carries for it elsewhere.
//   - Loan maturity: closing_date + loan_term_years, both already
//     free-text/optional deal_attributes. A deal missing either is
//     simply excluded from the maturity ladder, not guessed at.
// If TMG wants first-class fields for either, that's a real schema
// decision (new deal_attributes keys is the low-risk path, a `deals`
// column the higher-cost one) -- flagging it rather than deciding it here.
import { query } from "@/lib/db";
import { STAGE_WEIGHT_PROBABILITY, type Stage } from "@/lib/dealConstants";

export interface RollupDeal {
  id: string;
  name: string;
  assetClass: string;
  stage: Stage;
  dealCategory: "acquisition" | "development";
  purchasePrice: number | null;
  submarket: string | null;
  closingDate: string | null; // ISO, from closing_date attribute
  loanTermYears: number | null;
}

export async function getRollupDeals(ownerId: string | null): Promise<RollupDeal[]> {
  const deals = await query<{
    id: string;
    name: string;
    asset_class: string;
    stage: Stage;
    deal_category: "acquisition" | "development";
  }>(
    ownerId
      ? `select id, name, asset_class, stage, deal_category from deals where owner_id = $1 and stage != 'dead'`
      : `select id, name, asset_class, stage, deal_category from deals where stage != 'dead'`,
    ownerId ? [ownerId] : []
  );
  if (deals.length === 0) return [];

  const dealIds = deals.map((d) => d.id);
  const attrRows = await query<{ deal_id: string; key: string; value: unknown }>(
    `select deal_id, key, value from deal_attributes
     where deal_id = any($1) and key = any($2)`,
    [dealIds, ["purchase_price", "submarket", "closing_date", "loan_term_years"]]
  );
  const byDeal = new Map<string, Map<string, unknown>>();
  for (const row of attrRows) {
    if (!byDeal.has(row.deal_id)) byDeal.set(row.deal_id, new Map());
    byDeal.get(row.deal_id)!.set(row.key, row.value);
  }

  return deals.map((d) => {
    const attrs = byDeal.get(d.id);
    const purchasePrice = attrs?.get("purchase_price");
    const submarket = attrs?.get("submarket");
    const closingDate = attrs?.get("closing_date");
    const loanTermYears = attrs?.get("loan_term_years");
    return {
      id: d.id,
      name: d.name,
      assetClass: d.asset_class,
      stage: d.stage,
      dealCategory: d.deal_category,
      purchasePrice: typeof purchasePrice === "number" ? purchasePrice : null,
      submarket: typeof submarket === "string" && submarket.trim() ? submarket.trim() : null,
      closingDate: typeof closingDate === "string" ? closingDate : null,
      loanTermYears: typeof loanTermYears === "number" ? loanTermYears : null,
    };
  });
}

export interface RollupStats {
  totalCapitalization: number;
  deployed: number;
  developmentSharePct: number;
  topMarket: { name: string; pct: number } | null;
  exposureByAssetClass: { assetClass: string; acquisition: number; development: number; total: number; sharePct: number }[];
  geographicConcentration: { market: string; total: number; pct: number; dealCount: number }[];
  debtMaturityByYear: { year: string; total: number }[];
  weightedPipelineByQuarter: { quarter: string; gross: number; weighted: number }[];
  unclassifiedGeographyCount: number;
}

const POLICY_CAP_PCT = 30;

export function computeRollupStats(deals: RollupDeal[], today: Date = new Date()): RollupStats {
  const totalCapitalization = deals.reduce((sum, d) => sum + (d.purchasePrice ?? 0), 0);
  const deployed = deals.filter((d) => d.stage === "closed").reduce((sum, d) => sum + (d.purchasePrice ?? 0), 0);
  const developmentTotal = deals
    .filter((d) => d.dealCategory === "development")
    .reduce((sum, d) => sum + (d.purchasePrice ?? 0), 0);
  const developmentSharePct = totalCapitalization > 0 ? (developmentTotal / totalCapitalization) * 100 : 0;

  // Exposure by asset class
  const classMap = new Map<string, { acquisition: number; development: number }>();
  for (const d of deals) {
    const entry = classMap.get(d.assetClass) ?? { acquisition: 0, development: 0 };
    entry[d.dealCategory] += d.purchasePrice ?? 0;
    classMap.set(d.assetClass, entry);
  }
  const exposureByAssetClass = [...classMap.entries()]
    .map(([assetClass, v]) => {
      const total = v.acquisition + v.development;
      return { assetClass, ...v, total, sharePct: totalCapitalization > 0 ? (total / totalCapitalization) * 100 : 0 };
    })
    .sort((a, b) => b.total - a.total);

  // Geographic concentration, by submarket (see module doc for why)
  const geoMap = new Map<string, { total: number; count: number }>();
  let unclassifiedGeographyCount = 0;
  for (const d of deals) {
    if (!d.submarket) {
      unclassifiedGeographyCount++;
      continue;
    }
    const entry = geoMap.get(d.submarket) ?? { total: 0, count: 0 };
    entry.total += d.purchasePrice ?? 0;
    entry.count += 1;
    geoMap.set(d.submarket, entry);
  }
  const geographicConcentration = [...geoMap.entries()]
    .map(([market, v]) => ({ market, total: v.total, pct: totalCapitalization > 0 ? (v.total / totalCapitalization) * 100 : 0, dealCount: v.count }))
    .sort((a, b) => b.total - a.total);
  const topMarket = geographicConcentration[0] ? { name: geographicConcentration[0].market, pct: geographicConcentration[0].pct } : null;

  // Debt maturity ladder: closing_date + loan_term_years, both required
  const thisYear = today.getUTCFullYear();
  const maturityYears = [thisYear + 1, thisYear + 2, thisYear + 3, thisYear + 4, thisYear + 5];
  const maturityTotals = new Map<string, number>(maturityYears.map((y) => [String(y), 0]));
  let beyondTotal = 0;
  for (const d of deals) {
    if (!d.closingDate || d.loanTermYears === null || !d.purchasePrice) continue;
    const closingYear = new Date(`${d.closingDate}T00:00:00Z`).getUTCFullYear();
    if (Number.isNaN(closingYear)) continue;
    const maturityYear = closingYear + Math.round(d.loanTermYears);
    const key = String(maturityYear);
    if (maturityTotals.has(key)) {
      maturityTotals.set(key, (maturityTotals.get(key) ?? 0) + d.purchasePrice);
    } else if (maturityYear > maturityYears[maturityYears.length - 1]) {
      beyondTotal += d.purchasePrice;
    }
  }
  const debtMaturityByYear = [
    ...maturityYears.map((y) => ({ year: String(y), total: maturityTotals.get(String(y)) ?? 0 })),
    { year: `${maturityYears[maturityYears.length - 1] + 1}+`, total: beyondTotal },
  ];

  // Weighted pipeline by quarter, from closing_date on live (non-closed, non-dead) deals
  const quarterMap = new Map<string, { gross: number; weighted: number }>();
  for (const d of deals) {
    if (d.stage === "closed" || !d.closingDate || !d.purchasePrice) continue;
    const date = new Date(`${d.closingDate}T00:00:00Z`);
    if (Number.isNaN(date.getTime())) continue;
    const q = Math.floor(date.getUTCMonth() / 3) + 1;
    const key = `${date.getUTCFullYear()} Q${q}`;
    const weight = STAGE_WEIGHT_PROBABILITY[d.stage] ?? 0;
    const entry = quarterMap.get(key) ?? { gross: 0, weighted: 0 };
    entry.gross += d.purchasePrice;
    entry.weighted += d.purchasePrice * weight;
    quarterMap.set(key, entry);
  }
  const weightedPipelineByQuarter = [...quarterMap.entries()]
    .map(([quarter, v]) => ({ quarter, ...v }))
    .sort((a, b) => a.quarter.localeCompare(b.quarter));

  return {
    totalCapitalization,
    deployed,
    developmentSharePct,
    topMarket,
    exposureByAssetClass,
    geographicConcentration,
    debtMaturityByYear,
    weightedPipelineByQuarter,
    unclassifiedGeographyCount,
  };
}

export { POLICY_CAP_PCT };

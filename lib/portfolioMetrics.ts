// Portfolio-wide aggregation, shared by the Portfolio stat cards (feature 1
// of the build brief) and the Rollup view (feature 2). One batched query
// per data source (deals, then their attributes, then their dated events)
// rather than N+1 per-deal calls -- this runs against every deal in scope
// on every page load.
import { query } from "@/lib/db";
import { STAGES, LIVE_STAGES, STAGE_WEIGHT_PROBABILITY, isLiveStage, HURDLE_IRR_DEFAULT_PCT, type Stage } from "@/lib/dealConstants";
import { mergeTimelineEvents, nextEventByDeal, dealsNeedingAttention, type TimelineEvent } from "@/lib/timeline";
import type { DateAttributeRow } from "@/lib/keyDates";
import type { MilestoneRow } from "@/lib/timeline";

export interface PortfolioDeal {
  id: string;
  name: string;
  asset_class: string;
  stage: Stage;
  deal_category: "acquisition" | "development";
  created_at: string;
  purchase_price: number | null;
  going_in_cap_rate: number | null;
  target_irr: number | null;
  submarket: string | null;
  nextMilestone: { label: string; date: string; daysUntil: number } | null;
}

const NUMERIC_ATTRIBUTE_KEYS = ["purchase_price", "going_in_cap_rate", "target_irr"] as const;
const TEXT_ATTRIBUTE_KEYS = ["submarket"] as const;
const DATE_ATTRIBUTE_KEYS = ["closing_date", "rate_lock_date"] as const;

export interface PortfolioData {
  deals: PortfolioDeal[];
  events: TimelineEvent[];
}

/**
 * Every deal in scope (admin: all; analyst: their own — same access rule as
 * every other portfolio-wide query), with the handful of deal_attributes
 * values these views actually need pivoted onto each row, plus each deal's
 * next upcoming dated event. `null` fields mean "not yet on file," not
 * zero — every consumer must treat them as excluded, never as 0. Also
 * returns the raw merged event list (deadlines + milestones across every
 * deal in scope) since computePortfolioStats' needs-attention count needs
 * every event, not just each deal's single soonest one.
 */
export async function getPortfolioDeals(ownerId: string | null): Promise<PortfolioData> {
  const deals = await query<{
    id: string;
    name: string;
    asset_class: string;
    stage: Stage;
    deal_category: "acquisition" | "development";
    created_at: string;
  }>(
    ownerId
      ? `select id, name, asset_class, stage, deal_category, created_at from deals where owner_id = $1 order by created_at desc`
      : `select id, name, asset_class, stage, deal_category, created_at from deals order by created_at desc`,
    ownerId ? [ownerId] : []
  );
  if (deals.length === 0) return { deals: [], events: [] };

  const dealIds = deals.map((d) => d.id);
  const allKeys = [...NUMERIC_ATTRIBUTE_KEYS, ...TEXT_ATTRIBUTE_KEYS, ...DATE_ATTRIBUTE_KEYS];
  const attrRows = await query<{ deal_id: string; key: string; value: unknown }>(
    `select deal_id, key, value from deal_attributes where deal_id = any($1) and key = any($2)`,
    [dealIds, allKeys]
  );

  const byDeal = new Map<string, Map<string, unknown>>();
  for (const row of attrRows) {
    if (!byDeal.has(row.deal_id)) byDeal.set(row.deal_id, new Map());
    byDeal.get(row.deal_id)!.set(row.key, row.value);
  }

  const dateAttrRows: DateAttributeRow[] = attrRows
    .filter((r) => (DATE_ATTRIBUTE_KEYS as readonly string[]).includes(r.key))
    .map((r) => ({ deal_id: r.deal_id, deal_name: "", key: r.key, value: r.value }));

  const milestoneRows = await query<MilestoneRow>(
    `select deal_id, label, category, milestone_date, target_date, status
     from deal_milestones
     where deal_id = any($1) and status in ('pending', 'delayed', 'at_risk')`,
    [dealIds]
  );

  const events = mergeTimelineEvents(dateAttrRows, milestoneRows);
  const nextByDeal = nextEventByDeal(events);

  function num(dealId: string, key: string): number | null {
    const v = byDeal.get(dealId)?.get(key);
    return typeof v === "number" ? v : null;
  }
  function text(dealId: string, key: string): string | null {
    const v = byDeal.get(dealId)?.get(key);
    return typeof v === "string" && v.trim() ? v : null;
  }

  const enriched = deals.map((d) => {
    const next = nextByDeal.get(d.id);
    return {
      ...d,
      purchase_price: num(d.id, "purchase_price"),
      going_in_cap_rate: num(d.id, "going_in_cap_rate"),
      target_irr: num(d.id, "target_irr"),
      submarket: text(d.id, "submarket"),
      nextMilestone: next ? { label: next.label, date: next.date, daysUntil: next.daysUntil } : null,
    };
  });

  return { deals: enriched, events };
}

export interface PortfolioStats {
  livePipelineTotal: number;
  livePipelineCount: number;
  livePipelineAssetClasses: number;
  stageWeightedTotal: number;
  avgTargetIrr: number | null;
  needsAttentionCount: number;
  pipelineByStage: { stage: Stage; count: number; total: number }[];
}

/** Pure: every number on the Portfolio stat grid, computed from already-fetched rows. */
export function computePortfolioStats(deals: PortfolioDeal[], events: TimelineEvent[]): PortfolioStats {
  const live = deals.filter((d) => isLiveStage(d.stage));

  const livePipelineTotal = live.reduce((sum, d) => sum + (d.purchase_price ?? 0), 0);
  const livePipelineAssetClasses = new Set(live.map((d) => d.asset_class)).size;

  const stageWeightedTotal = live.reduce((sum, d) => {
    const weight = STAGE_WEIGHT_PROBABILITY[d.stage] ?? 0;
    return sum + (d.purchase_price ?? 0) * weight;
  }, 0);

  const irrs = live.map((d) => d.target_irr).filter((v): v is number => v !== null);
  const avgTargetIrr = irrs.length > 0 ? irrs.reduce((a, b) => a + b, 0) / irrs.length : null;

  const needsAttentionCount = dealsNeedingAttention(events, 7).size;

  const pipelineByStage = STAGES.filter((s) => s !== "dead").map((stage) => {
    const stageDeals = deals.filter((d) => d.stage === stage);
    return {
      stage,
      count: stageDeals.length,
      total: stageDeals.reduce((sum, d) => sum + (d.purchase_price ?? 0), 0),
    };
  });

  return {
    livePipelineTotal,
    livePipelineCount: live.length,
    livePipelineAssetClasses,
    stageWeightedTotal,
    avgTargetIrr,
    needsAttentionCount,
    pipelineByStage,
  };
}

export const SORT_KEYS = ["name", "asset_class", "deal_category", "stage", "price", "cap", "irr", "milestone"] as const;
export type SortKey = (typeof SORT_KEYS)[number];
export type SortDir = "asc" | "desc";

const STAGE_ORDER: Record<Stage, number> = Object.fromEntries(STAGES.map((s, i) => [s, i])) as Record<Stage, number>;

/**
 * Pure: sorts a already-filtered deal list by any Portfolio table column.
 * Nulls (no price/cap/IRR/milestone on file yet) always sort last
 * regardless of direction — an unset value isn't "lowest," it's unknown,
 * and burying unknowns at the bottom is more useful than having them
 * jump to the top on a descending sort.
 */
export function sortPortfolioDeals(deals: PortfolioDeal[], key: SortKey, dir: SortDir): PortfolioDeal[] {
  const sign = dir === "asc" ? 1 : -1;

  function value(d: PortfolioDeal): number | string | null {
    switch (key) {
      case "name":
        return d.name.toLowerCase();
      case "asset_class":
        return d.asset_class;
      case "deal_category":
        return d.deal_category;
      case "stage":
        return STAGE_ORDER[d.stage] ?? 0;
      case "price":
        return d.purchase_price;
      case "cap":
        return d.going_in_cap_rate;
      case "irr":
        return d.target_irr;
      case "milestone":
        return d.nextMilestone?.daysUntil ?? null;
    }
  }

  return [...deals].sort((a, b) => {
    const va = value(a);
    const vb = value(b);
    if (va === null && vb === null) return 0;
    if (va === null) return 1; // nulls last, always
    if (vb === null) return -1;
    if (typeof va === "string" && typeof vb === "string") return sign * va.localeCompare(vb);
    return sign * ((va as number) - (vb as number));
  });
}

export { HURDLE_IRR_DEFAULT_PCT, LIVE_STAGES };

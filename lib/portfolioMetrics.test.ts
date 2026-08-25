import { describe, it, expect } from "vitest";
import { computePortfolioStats, sortPortfolioDeals, type PortfolioDeal } from "./portfolioMetrics";
import type { TimelineEvent } from "./timeline";

function deal(overrides: Partial<PortfolioDeal>): PortfolioDeal {
  return {
    id: "id",
    name: "Deal",
    asset_class: "office",
    stage: "sourcing",
    deal_category: "acquisition",
    created_at: "2026-01-01",
    purchase_price: null,
    going_in_cap_rate: null,
    target_irr: null,
    submarket: null,
    nextMilestone: null,
    ...overrides,
  };
}

describe("computePortfolioStats", () => {
  it("excludes closed/dead deals from live pipeline and stage-weighted totals", () => {
    const deals = [
      deal({ id: "1", stage: "underwriting", purchase_price: 1_000_000, asset_class: "office" }),
      deal({ id: "2", stage: "closed", purchase_price: 5_000_000, asset_class: "retail" }),
      deal({ id: "3", stage: "dead", purchase_price: 9_000_000, asset_class: "land" }),
    ];
    const stats = computePortfolioStats(deals, []);
    expect(stats.livePipelineTotal).toBe(1_000_000);
    expect(stats.livePipelineCount).toBe(1);
    expect(stats.livePipelineAssetClasses).toBe(1);
    // underwriting weight is 0.3
    expect(stats.stageWeightedTotal).toBeCloseTo(300_000);
  });

  it("averages target IRR only across live deals that have one on file", () => {
    const deals = [
      deal({ id: "1", stage: "underwriting", target_irr: 20 }),
      deal({ id: "2", stage: "diligence", target_irr: 10 }),
      deal({ id: "3", stage: "underwriting", target_irr: null }),
      deal({ id: "4", stage: "closed", target_irr: 99 }), // excluded: not live
    ];
    const stats = computePortfolioStats(deals, []);
    expect(stats.avgTargetIrr).toBe(15);
  });

  it("counts needs-attention from the merged event list, not per-deal duplicates", () => {
    const events: TimelineEvent[] = [
      { dealId: "1", label: "A", date: "x", daysUntil: 3, kind: "deadline" },
      { dealId: "1", label: "B", date: "x", daysUntil: 5, kind: "milestone", status: "pending" },
      { dealId: "2", label: "C", date: "x", daysUntil: 30, kind: "deadline" },
    ];
    const stats = computePortfolioStats([deal({ id: "1" }), deal({ id: "2" })], events);
    expect(stats.needsAttentionCount).toBe(1);
  });

  it("builds a pipeline-by-stage row for every non-dead stage, including empty ones", () => {
    const stats = computePortfolioStats([deal({ id: "1", stage: "sourcing", purchase_price: 100 })], []);
    const stageKeys = stats.pipelineByStage.map((r) => r.stage);
    expect(stageKeys).not.toContain("dead");
    expect(stageKeys).toContain("closed"); // present even with 0 deals
    const sourcingRow = stats.pipelineByStage.find((r) => r.stage === "sourcing");
    expect(sourcingRow).toEqual({ stage: "sourcing", count: 1, total: 100 });
  });
});

describe("sortPortfolioDeals", () => {
  it("sorts nulls last regardless of direction", () => {
    const deals = [deal({ id: "1", purchase_price: null }), deal({ id: "2", purchase_price: 50 }), deal({ id: "3", purchase_price: 10 })];
    const asc = sortPortfolioDeals(deals, "price", "asc").map((d) => d.id);
    expect(asc).toEqual(["3", "2", "1"]);
    const desc = sortPortfolioDeals(deals, "price", "desc").map((d) => d.id);
    expect(desc).toEqual(["2", "3", "1"]);
  });

  it("sorts stage by pipeline order, not alphabetically", () => {
    const deals = [deal({ id: "1", stage: "closing" }), deal({ id: "2", stage: "sourcing" }), deal({ id: "3", stage: "diligence" })];
    const asc = sortPortfolioDeals(deals, "stage", "asc").map((d) => d.id);
    expect(asc).toEqual(["2", "3", "1"]); // sourcing < diligence < closing
  });

  it("sorts milestone by days remaining, blank last", () => {
    const deals = [
      deal({ id: "1", nextMilestone: null }),
      deal({ id: "2", nextMilestone: { label: "x", date: "x", daysUntil: 10 } }),
      deal({ id: "3", nextMilestone: { label: "x", date: "x", daysUntil: 2 } }),
    ];
    const asc = sortPortfolioDeals(deals, "milestone", "asc").map((d) => d.id);
    expect(asc).toEqual(["3", "2", "1"]);
  });
});

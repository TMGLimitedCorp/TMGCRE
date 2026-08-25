import { describe, it, expect } from "vitest";
import { computeRollupStats, type RollupDeal } from "./rollup";

const today = new Date("2026-08-25T00:00:00Z");

function deal(overrides: Partial<RollupDeal>): RollupDeal {
  return {
    id: "id",
    name: "Deal",
    assetClass: "office",
    stage: "underwriting",
    dealCategory: "acquisition",
    purchasePrice: null,
    submarket: null,
    closingDate: null,
    loanTermYears: null,
    ...overrides,
  };
}

describe("computeRollupStats", () => {
  it("computes total capitalization, deployed, and development share", () => {
    const deals = [
      deal({ id: "1", stage: "underwriting", purchasePrice: 10_000_000, dealCategory: "acquisition" }),
      deal({ id: "2", stage: "closed", purchasePrice: 20_000_000, dealCategory: "development" }),
    ];
    const stats = computeRollupStats(deals, today);
    expect(stats.totalCapitalization).toBe(30_000_000);
    expect(stats.deployed).toBe(20_000_000);
    expect(stats.developmentSharePct).toBeCloseTo((20_000_000 / 30_000_000) * 100);
  });

  it("flags the top market and counts unclassified deals separately", () => {
    const deals = [
      deal({ id: "1", purchasePrice: 7_000_000, submarket: "Honolulu" }),
      deal({ id: "2", purchasePrice: 3_000_000, submarket: "Honolulu" }),
      deal({ id: "3", purchasePrice: 1_000_000, submarket: null }),
    ];
    const stats = computeRollupStats(deals, today);
    expect(stats.topMarket?.name).toBe("Honolulu");
    expect(stats.topMarket?.pct).toBeCloseTo((10_000_000 / 11_000_000) * 100);
    expect(stats.unclassifiedGeographyCount).toBe(1);
  });

  it("only buckets a deal into the maturity ladder when both closing date and loan term are on file", () => {
    const deals = [
      deal({ id: "1", purchasePrice: 5_000_000, closingDate: "2026-01-01", loanTermYears: 3 }), // matures 2029
      deal({ id: "2", purchasePrice: 5_000_000, closingDate: "2026-01-01", loanTermYears: null }), // excluded
      deal({ id: "3", purchasePrice: 5_000_000, closingDate: null, loanTermYears: 5 }), // excluded
    ];
    const stats = computeRollupStats(deals, today);
    const row2029 = stats.debtMaturityByYear.find((r) => r.year === "2029");
    expect(row2029?.total).toBe(5_000_000);
    const totalBucketed = stats.debtMaturityByYear.reduce((sum, r) => sum + r.total, 0);
    expect(totalBucketed).toBe(5_000_000);
  });

  it("weights pipeline by quarter using stage probability, excluding closed deals", () => {
    const deals = [
      deal({ id: "1", stage: "diligence", purchasePrice: 10_000_000, closingDate: "2026-11-15" }), // Q4, weight .6
      deal({ id: "2", stage: "closed", purchasePrice: 99_000_000, closingDate: "2026-11-01" }), // excluded
    ];
    const stats = computeRollupStats(deals, today);
    expect(stats.weightedPipelineByQuarter).toEqual([{ quarter: "2026 Q4", gross: 10_000_000, weighted: 6_000_000 }]);
  });
});

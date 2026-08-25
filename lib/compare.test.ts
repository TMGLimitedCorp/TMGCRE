import { describe, it, expect } from "vitest";
import { hasUnderwritingContent, buildCompareCard, bestRiskAdjusted, bestByMetric, type CompareCard } from "./compare";

describe("hasUnderwritingContent", () => {
  it("requires a numeric purchase_price", () => {
    expect(hasUnderwritingContent([{ key: "purchase_price", value: 1_000_000 }])).toBe(true);
    expect(hasUnderwritingContent([{ key: "purchase_price", value: "1000000" }])).toBe(false);
    expect(hasUnderwritingContent([{ key: "submarket", value: "Downtown" }])).toBe(false);
    expect(hasUnderwritingContent([])).toBe(false);
  });
});

describe("buildCompareCard", () => {
  it("runs the same underwriting model the Underwriting tab uses, from attributes alone", () => {
    const card = buildCompareCard(
      { id: "d1", name: "Deal One", submarket: "Downtown", asset_class: "multifamily", stage: "underwriting" },
      [
        { key: "purchase_price", value: 10_000_000 },
        { key: "noi", value: 700_000 },
        { key: "unit_count", value: 100 },
      ],
      [{ price_per_unit: 90_000, price_per_sqft: null, cap_rate: 6 }, { price_per_unit: 110_000, price_per_sqft: null, cap_rate: 6.5 }]
    );
    expect(card.results.goingInCapRate).toBeCloseTo(7);
    expect(card.basis.subjectPerUnit).toBe(100_000); // 10M / 100 units
    expect(card.basis.median).toBe(100_000);
    expect(card.basis.unitLabel).toBe("$/unit");
  });

  it("flags a stated cap rate that doesn't reconcile with NOI / price", () => {
    const card = buildCompareCard(
      { id: "d1", name: "Deal", submarket: null, asset_class: "office", stage: "sourcing" },
      [
        { key: "purchase_price", value: 10_000_000 },
        { key: "noi", value: 700_000 },
        { key: "going_in_cap_rate", value: 5 }, // stated 5%, implied is 7%
      ],
      []
    );
    expect(card.flags.some((f) => f.includes("doesn't reconcile"))).toBe(true);
  });
});

function fakeCard(overrides: Partial<CompareCard>): CompareCard {
  return {
    dealId: "id",
    name: "name",
    submarket: null,
    assetClass: "office",
    stage: "sourcing",
    results: {
      totalProjectCost: 1,
      loanAmount: 0,
      equityRequired: 1,
      goingInCapRate: 0,
      annualDebtService: 0,
      dscr: null,
      yearlyProjections: [],
      exitNoi: 0,
      exitSalePrice: 0,
      loanPayoffAtExit: 0,
      netSaleProceeds: 0,
      averageCashOnCashPct: 0,
      unleveredIrrPct: null,
      leveredIrrPct: null,
      equityMultiple: 0,
    },
    sensitivity: { minus50: null, base: null, plus50: null },
    noiRamp: [],
    basis: { subjectPerUnit: null, low: null, median: null, high: null, unitLabel: "$/unit" },
    flags: [],
    clearsHurdle: false,
    ...overrides,
  };
}

describe("bestRiskAdjusted", () => {
  it("crowns the highest IRR among cards that clear the hurdle", () => {
    const cards = [
      fakeCard({ dealId: "a", clearsHurdle: true, results: { ...fakeCard({}).results, leveredIrrPct: 18 } }),
      fakeCard({ dealId: "b", clearsHurdle: true, results: { ...fakeCard({}).results, leveredIrrPct: 22 } }),
      fakeCard({ dealId: "c", clearsHurdle: false, results: { ...fakeCard({}).results, leveredIrrPct: 40 } }), // higher but doesn't clear
    ];
    expect(bestRiskAdjusted(cards)).toBe("b");
  });

  it("crowns nobody when no card clears the hurdle", () => {
    const cards = [fakeCard({ dealId: "a", clearsHurdle: false }), fakeCard({ dealId: "b", clearsHurdle: false })];
    expect(bestRiskAdjusted(cards)).toBeNull();
  });
});

describe("bestByMetric", () => {
  it("picks lowest price but highest IRR/multiple/DSCR", () => {
    const cards = [
      fakeCard({
        dealId: "a",
        results: { ...fakeCard({}).results, totalProjectCost: 10_000_000, leveredIrrPct: 15, equityMultiple: 1.8, dscr: 1.3 },
      }),
      fakeCard({
        dealId: "b",
        results: { ...fakeCard({}).results, totalProjectCost: 8_000_000, leveredIrrPct: 20, equityMultiple: 2.1, dscr: 1.5 },
      }),
    ];
    const best = bestByMetric(cards);
    expect(best.price).toBe("b"); // cheaper
    expect(best.irr).toBe("b");
    expect(best.multiple).toBe("b");
    expect(best.dscr).toBe("b");
  });
});

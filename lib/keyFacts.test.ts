import { describe, it, expect } from "vitest";
import { selectKeyFacts, keyFactCoverage } from "./keyFacts";
import { FIELD_META } from "./attributeSchemas";
import { ASSET_CLASSES } from "./dealConstants";

const attr = (key: string, value: unknown, extra: Partial<{ source: string; locked: boolean }> = {}) => ({
  key,
  value,
  source: extra.source ?? null,
  locked: extra.locked ?? false,
});

describe("selectKeyFacts", () => {
  it("returns nothing for a deal with no attributes", () => {
    expect(selectKeyFacts("multifamily", [])).toEqual([]);
  });

  it("leads with the asset-class fact, not the shared core", () => {
    const facts = selectKeyFacts("multifamily", [
      attr("purchase_price", 12_000_000),
      attr("unit_count", 84),
    ]);
    expect(facts[0].key).toBe("unit_count");
    expect(facts.map((f) => f.key)).toContain("purchase_price");
  });

  it("orders hospitality by rooms, not units", () => {
    const facts = selectKeyFacts("hospitality", [
      attr("purchase_price", 30_000_000),
      attr("room_count", 120),
      attr("revpar", 145.2),
    ]);
    expect(facts[0].key).toBe("room_count");
  });

  it("drops absent facts rather than rendering a dash", () => {
    const facts = selectKeyFacts("multifamily", [
      attr("unit_count", 84),
      attr("purchase_price", null),
      attr("noi", undefined),
    ]);
    expect(facts).toHaveLength(1);
    expect(facts.every((f) => f.value !== "—")).toBe(true);
  });

  it("skips row-shaped attributes — a rent roll is not a headline figure", () => {
    const facts = selectKeyFacts("multifamily", [
      attr("unit_mix", [{ type: "1BR", count: 40 }]),
      attr("unit_count", 84),
    ]);
    expect(facts.map((f) => f.key)).not.toContain("unit_mix");
    expect(facts).toHaveLength(1);
  });

  it("carries provenance through", () => {
    const [fact] = selectKeyFacts("multifamily", [
      attr("unit_count", 84, { source: "OM.pdf", locked: true }),
    ]);
    expect(fact.source).toBeTruthy();
    expect(fact.locked).toBe(true);
  });

  it("never repeats a key that is in both the class list and the core", () => {
    const facts = selectKeyFacts("condo", [
      attr("total_units", 40),
      attr("purchase_price", 9_000_000),
      attr("total_development_cost", 22_000_000),
    ]);
    expect(new Set(facts.map((f) => f.key)).size).toBe(facts.length);
  });

  it("respects the limit", () => {
    const many = [
      "unit_count", "price_per_unit", "avg_in_place_rent", "occupancy_pct",
      "purchase_price", "going_in_cap_rate", "noi", "total_equity_required",
      "target_irr", "equity_multiple", "loan_amount", "ltv", "dscr",
    ].map((k) => attr(k, 1));
    expect(selectKeyFacts("multifamily", many).length).toBeLessThanOrEqual(8);
    expect(selectKeyFacts("multifamily", many, 4)).toHaveLength(4);
  });

  it("falls back to the shared core for an unknown asset class", () => {
    const facts = selectKeyFacts("spaceport", [attr("purchase_price", 5_000_000)]);
    expect(facts.map((f) => f.key)).toEqual(["purchase_price"]);
  });

  it("uses FIELD_META labels so the two can never drift", () => {
    const [fact] = selectKeyFacts("multifamily", [attr("purchase_price", 12_000_000)]);
    expect(fact.label).toBe(FIELD_META.purchase_price.label);
  });
});

describe("every configured key is a real field", () => {
  it("no asset class references a key FIELD_META does not define", () => {
    // A typo here would silently render a raw snake_case key as a label.
    for (const cls of ASSET_CLASSES) {
      const facts = selectKeyFacts(
        cls,
        Object.keys(FIELD_META).map((k) => attr(k, 1)),
        99,
      );
      for (const f of facts) {
        expect(FIELD_META[f.key], `${cls} references unknown key ${f.key}`).toBeDefined();
        expect(f.label).not.toBe(f.key);
      }
    }
  });
});

describe("keyFactCoverage", () => {
  it("counts known against the shortlist, never exceeding it", () => {
    const facts = selectKeyFacts("multifamily", [attr("unit_count", 84), attr("noi", 900_000)]);
    const c = keyFactCoverage("multifamily", facts);
    expect(c.known).toBe(2);
    expect(c.expected).toBeGreaterThanOrEqual(c.known);
  });

  it("is zero-known but non-zero-expected for an empty deal", () => {
    const c = keyFactCoverage("hospitality", selectKeyFacts("hospitality", []));
    expect(c.known).toBe(0);
    expect(c.expected).toBeGreaterThan(0);
  });
});

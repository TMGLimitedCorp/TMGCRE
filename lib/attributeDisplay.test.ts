import { describe, expect, it } from "vitest";
import { formatScalar, formatSource, groupAttributesForDisplay } from "@/lib/attributeDisplay";

describe("formatSource", () => {
  it("maps known source values to a short caption", () => {
    expect(formatSource("manual")).toBe("entered manually");
    expect(formatSource("chat agent")).toBe("confirmed via chat");
    expect(formatSource("Rent_Roll.pdf")).toBe("from Rent_Roll.pdf");
  });

  it("returns null for a missing source rather than an empty caption", () => {
    expect(formatSource(null)).toBeNull();
    expect(formatSource(undefined)).toBeNull();
    expect(formatSource("")).toBeNull();
  });
});

describe("groupAttributesForDisplay", () => {
  it("carries the source field through onto each display item", () => {
    const groups = groupAttributesForDisplay([{ key: "purchase_price", value: 1_000_000, source: "OM.pdf" }]);
    expect(groups[0].items[0].source).toBe("OM.pdf");
  });

  it("leaves source undefined when not provided, rather than throwing", () => {
    const groups = groupAttributesForDisplay([{ key: "purchase_price", value: 1_000_000 }]);
    expect(groups[0].items[0].source).toBeUndefined();
  });
});

describe("formatScalar number units", () => {
  it("separates thousands for every unit, not only currency", () => {
    expect(formatScalar(285000, "$")).toBe("$285,000");
    expect(formatScalar(42000, "sqft")).toBe("42,000 sqft");
    expect(formatScalar(1200000, "units")).toBe("1,200,000 units");
  });

  it("leaves percentages and multiples alone", () => {
    expect(formatScalar(5.4, "%")).toBe("5.4%");
    expect(formatScalar(1.28, "x")).toBe("1.28x");
  });

  it("still renders an em dash for nothing", () => {
    expect(formatScalar(null)).toBe("—");
    expect(formatScalar("")).toBe("—");
  });
});

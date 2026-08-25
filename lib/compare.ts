// Compare view math (feature 3) -- one deal's underwriting run through
// lib/underwritingModel.ts (the same model the Underwriting tab uses, per
// the brief's "one model, one source of truth" rule) plus a comps basis
// check and the flag lines lib/underwriting.ts already computes.
//
// Condo deals are excluded from Compare entirely: they use a structurally
// different model (lib/condoUnderwritingModel.ts -- unit-by-unit sellout,
// not a hold-period IRR) whose outputs don't share a shape with
// runUnderwritingModel's. They render as inert "not underwritten" chips,
// same as a deal with no purchase price on file, rather than forcing an
// incompatible model into this view's metrics grid.
import {
  runUnderwritingModel,
  deriveInputsFromAttributes,
  DEFAULT_UNDERWRITING_INPUTS,
  type UnderwritingResults,
} from "@/lib/underwritingModel";
import { computeUnderwritingChecks } from "@/lib/underwriting";
import { HURDLE_IRR_DEFAULT_PCT } from "@/lib/dealConstants";

export interface CompsBasis {
  subjectPerUnit: number | null;
  low: number | null;
  median: number | null;
  high: number | null;
  unitLabel: "$/unit" | "$/SF" | "$/key";
}

export interface CompareCard {
  dealId: string;
  name: string;
  submarket: string | null;
  assetClass: string;
  stage: string;
  results: UnderwritingResults;
  sensitivity: { minus50: number | null; base: number | null; plus50: number | null };
  noiRamp: { year: number; noi: number }[];
  basis: CompsBasis;
  flags: string[];
  clearsHurdle: boolean;
}

/** A deal qualifies for Compare once it has a purchase price on file — the one input every underwriting run needs. */
export function hasUnderwritingContent(attributes: { key: string; value: unknown }[]): boolean {
  return attributes.some((a) => a.key === "purchase_price" && typeof a.value === "number");
}

function num(attributes: { key: string; value: unknown }[], key: string): number | null {
  const v = attributes.find((a) => a.key === key)?.value;
  return typeof v === "number" ? v : null;
}

function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function computeBasis(
  assetClass: string,
  purchasePrice: number | null,
  attributes: { key: string; value: unknown }[],
  comps: { price_per_unit: number | null; price_per_sqft: number | null }[]
): CompsBasis {
  const unitLabel: CompsBasis["unitLabel"] = assetClass === "hospitality" ? "$/key" : assetClass === "office" || assetClass === "industrial" || assetClass === "retail" ? "$/SF" : "$/unit";

  const compValues = (unitLabel === "$/SF" ? comps.map((c) => c.price_per_sqft) : comps.map((c) => c.price_per_unit)).filter(
    (v): v is number => typeof v === "number"
  );

  let subjectPerUnit: number | null = null;
  if (purchasePrice) {
    if (unitLabel === "$/SF") {
      const sqft = num(attributes, "total_rentable_sqft") ?? num(attributes, "total_building_sqft") ?? num(attributes, "total_gla_sqft");
      if (sqft) subjectPerUnit = purchasePrice / sqft;
    } else if (unitLabel === "$/key") {
      const rooms = num(attributes, "room_count");
      if (rooms) subjectPerUnit = purchasePrice / rooms;
    } else {
      const units = num(attributes, "unit_count");
      if (units) subjectPerUnit = purchasePrice / units;
    }
  }

  return {
    subjectPerUnit,
    low: compValues.length ? Math.min(...compValues) : null,
    median: median(compValues),
    high: compValues.length ? Math.max(...compValues) : null,
    unitLabel,
  };
}

export function buildCompareCard(
  deal: { id: string; name: string; submarket: string | null; asset_class: string; stage: string },
  attributes: { key: string; value: unknown }[],
  comps: { price_per_unit: number | null; price_per_sqft: number | null; cap_rate: number | null }[]
): CompareCard {
  const inputs = { ...DEFAULT_UNDERWRITING_INPUTS, ...deriveInputsFromAttributes(attributes) };
  const results = runUnderwritingModel(inputs);

  const sensitivity = {
    minus50: runUnderwritingModel({ ...inputs, exitCapRate: inputs.exitCapRate - 0.5 }).leveredIrrPct,
    base: results.leveredIrrPct,
    plus50: runUnderwritingModel({ ...inputs, exitCapRate: inputs.exitCapRate + 0.5 }).leveredIrrPct,
  };

  const noiRamp = results.yearlyProjections.slice(0, 5).map((y) => ({ year: y.year, noi: y.noi }));

  const purchasePrice = num(attributes, "purchase_price");
  const basis = computeBasis(deal.asset_class, purchasePrice, attributes, comps);

  const flags = computeUnderwritingChecks(attributes)
    .map((c) => c.flag)
    .filter((f): f is string => Boolean(f));

  const clearsHurdle = results.leveredIrrPct !== null && results.leveredIrrPct >= HURDLE_IRR_DEFAULT_PCT;

  return {
    dealId: deal.id,
    name: deal.name,
    submarket: deal.submarket,
    assetClass: deal.asset_class,
    stage: deal.stage,
    results,
    sensitivity,
    noiRamp,
    basis,
    flags,
    clearsHurdle,
  };
}

/** The card with the highest levered IRR that ALSO clears the hurdle -- null (no crown) if none clears. */
export function bestRiskAdjusted(cards: CompareCard[]): string | null {
  const clearing = cards.filter((c) => c.clearsHurdle);
  if (clearing.length === 0) return null;
  return clearing.reduce((best, c) => ((c.results.leveredIrrPct ?? -Infinity) > (best.results.leveredIrrPct ?? -Infinity) ? c : best)).dealId;
}

/** Per-metric "best" dealId: higher wins for IRR/multiple/DSCR, lower wins for price (cheaper basis favored). */
export function bestByMetric(cards: CompareCard[]): Record<"price" | "irr" | "multiple" | "dscr", string | null> {
  function bestOf(pick: (c: CompareCard) => number | null, lowerIsBetter = false): string | null {
    const withValues = cards.map((c) => ({ id: c.dealId, v: pick(c) })).filter((x): x is { id: string; v: number } => x.v !== null);
    if (withValues.length === 0) return null;
    return withValues.reduce((best, x) => ((lowerIsBetter ? x.v < best.v : x.v > best.v) ? x : best)).id;
  }
  return {
    price: bestOf((c) => c.results.totalProjectCost, true),
    irr: bestOf((c) => c.results.leveredIrrPct),
    multiple: bestOf((c) => c.results.equityMultiple),
    dscr: bestOf((c) => c.results.dscr),
  };
}

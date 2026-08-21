import { FIELD_META } from "./attributeSchemas";
import { formatScalar, formatSource } from "./attributeDisplay";
import type { AssetClass } from "./dealConstants";

/* ------------------------------------------------------------------ *
 * Key facts — the handful of numbers you'd say out loud about a deal.
 *
 * The Attributes section already shows everything, grouped. That is the
 * right thing when you are working the deal and the wrong thing when you
 * are re-orienting on one you last opened three weeks ago: forty rows in
 * eleven groups answers "what do we know" but not "what is this deal".
 *
 * So this is deliberately a short, ordered, per-asset-class list. Labels
 * and units are not restated here — they come from FIELD_META, so a label
 * change lands in both places and they cannot drift.
 *
 * A fact with no value is dropped rather than rendered as a dash. This
 * section is a summary; an empty slot in it says nothing useful, and the
 * full Attributes list below is where "what is missing" is answerable.
 * ------------------------------------------------------------------ */

/** Shown for every asset class, in this order, when present. */
const CORE: string[] = [
  "purchase_price",
  "going_in_cap_rate",
  "noi",
  "total_equity_required",
  "target_irr",
  "equity_multiple",
  "loan_amount",
  "ltv",
  "dscr",
];

/** Prepended per asset class — the thing you'd name the deal by. */
const BY_ASSET_CLASS: Record<AssetClass, string[]> = {
  multifamily: ["unit_count", "price_per_unit", "avg_in_place_rent", "occupancy_pct"],
  hospitality: ["room_count", "price_per_key", "revpar", "adr", "flag_brand"],
  land: ["acreage", "zoning", "entitlement_status", "planned_use"],
  office: ["total_rentable_sqft", "price_per_sqft", "wault_years", "anchor_tenant"],
  retail: ["total_gla_sqft", "price_per_sqft", "anchor_tenants", "center_type"],
  industrial: ["total_building_sqft", "price_per_sqft", "clear_height_ft", "tenant_industry"],
  condo: ["total_units", "avg_price_per_unit", "gross_sellout", "total_development_cost"],
};

export type KeyFact = {
  key: string;
  label: string;
  value: string;
  /** Where the number came from — a filename, "manual", or the chat agent. */
  source: string | null;
  /** Human-entered or human-confirmed, so a later extraction can't overwrite it. */
  locked: boolean;
};

type AttributeRow = {
  key: string;
  value: unknown;
  source?: string | null;
  locked?: boolean;
};

/**
 * Pick the key facts for a deal, in display order.
 *
 * Row-shaped attributes (rent rolls, unit sales) are skipped — a table
 * cannot be a headline figure, and those already render in full below.
 */
export function selectKeyFacts(
  assetClass: string,
  attributes: AttributeRow[],
  limit = 8,
): KeyFact[] {
  const byKey = new Map(attributes.map((a) => [a.key, a]));
  const ordered = [...(BY_ASSET_CLASS[assetClass as AssetClass] ?? []), ...CORE];

  const facts: KeyFact[] = [];
  const seen = new Set<string>();

  for (const key of ordered) {
    if (facts.length >= limit) break;
    if (seen.has(key)) continue;
    seen.add(key);

    const row = byKey.get(key);
    if (!row || row.value === null || row.value === undefined) continue;
    if (Array.isArray(row.value)) continue; // a table is not a headline

    const meta = FIELD_META[key];
    const value = formatScalar(row.value, meta?.unit);
    if (!value || value === "—") continue;

    facts.push({
      key,
      label: meta?.label ?? key,
      value,
      source: formatSource(row.source),
      locked: Boolean(row.locked),
    });
  }

  return facts;
}

/**
 * How much of the deal's key picture is filled in.
 *
 * Takes the already-selected facts rather than re-running the selection —
 * every caller needs both, and doing the work twice buys nothing.
 *
 * Reported as "n of m known" rather than a percentage, because the
 * denominator is a curated shortlist, not a measurement, and a percentage
 * would imply a precision this does not have.
 */
export function keyFactCoverage(assetClass: string, facts: KeyFact[], limit = 8) {
  const candidates = new Set([...(BY_ASSET_CLASS[assetClass as AssetClass] ?? []), ...CORE]);
  return { known: facts.length, expected: Math.min(limit, candidates.size) };
}

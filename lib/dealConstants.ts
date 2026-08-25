// Must match the check constraints in schema.sql exactly — these aren't
// re-derived from the database at runtime, so a schema change means
// updating both places.
export const ASSET_CLASSES = ["multifamily", "hospitality", "land", "office", "retail", "industrial", "condo"] as const;
export const STAGES = ["sourcing", "underwriting", "diligence", "closing", "closed", "dead"] as const;
export const DEAL_CATEGORIES = ["acquisition", "development"] as const;
export const DEVELOPMENT_STAGES = [
  "site_control_diligence",
  "entitlement",
  "design_permitting",
  "construction",
  "lease_up_sellout_stabilization",
] as const;
// Asset classes with a dedicated development detail table (lib/development.ts).
// Land intentionally has none -- its existing deal_attributes land_scalars/
// land_planning sections already cover entitlement_status/planned_use/far/
// acreage, so a development deal on raw land uses only the shared
// deal_development_details + deal_milestones tables.
export const DEVELOPMENT_DETAIL_ASSET_CLASSES = ["industrial", "hospitality", "condo", "retail"] as const;

export type AssetClass = (typeof ASSET_CLASSES)[number];
export type Stage = (typeof STAGES)[number];
export type DealCategory = (typeof DEAL_CATEGORIES)[number];
export type DevelopmentStage = (typeof DEVELOPMENT_STAGES)[number];

// A deal in these stages counts toward "live pipeline" everywhere (Portfolio
// stat cards, Rollup) — closed deals are capital already deployed, dead
// deals never happened. Named so this rule lives in one place.
export const LIVE_STAGES: readonly Stage[] = ["sourcing", "underwriting", "diligence", "closing"];
export function isLiveStage(stage: string): boolean {
  return (LIVE_STAGES as readonly string[]).includes(stage);
}

// Likelihood a deal in this stage actually closes — used only for the
// portfolio's "stage-weighted pipeline" stat (Σ price × probability), never
// for anything that looks like a real forecast. closed/dead aren't listed:
// closed is 100% realized capital, not pipeline; dead is 0% and excluded
// from live-pipeline sums entirely.
export const STAGE_WEIGHT_PROBABILITY: Partial<Record<Stage, number>> = {
  sourcing: 0.1,
  underwriting: 0.3,
  diligence: 0.6,
  closing: 0.9,
};

// Every "does this IRR clear the bar" judgment (Portfolio, Compare,
// Underwriting sensitivity shading, IC memo language) reads this one
// constant rather than a scattered 15 literal. Settings UI to make this
// configurable is a documented follow-up, not built yet.
export const HURDLE_IRR_DEFAULT_PCT = 15;

// Which badge color reads a stage at a glance — a quick visual signal of
// where a deal sits in the pipeline (active/blue, caution/amber,
// won/green, lost/red) rather than one flat color for every stage.
export const STAGE_BADGE_VARIANT: Record<Stage, "neutral" | "info" | "warning" | "success" | "danger"> = {
  sourcing: "neutral",
  underwriting: "info",
  diligence: "warning",
  closing: "info",
  closed: "success",
  dead: "danger",
};

export const MILESTONE_STATUSES = ["pending", "complete", "delayed", "at_risk"] as const;
export type MilestoneStatus = (typeof MILESTONE_STATUSES)[number];

// Same idea as STAGE_BADGE_VARIANT, and shared for the same reason: two
// places render milestone status, and a private copy in each is how the same
// milestone ends up amber on one screen and red on the other.
export const MILESTONE_STATUS_VARIANT: Record<
  MilestoneStatus,
  "neutral" | "info" | "warning" | "success" | "danger"
> = {
  pending: "neutral",
  complete: "success",
  delayed: "warning",
  at_risk: "danger",
};

// titleCase() alone renders "Lease Up Sellout Stabilization" -- readable but
// not how anyone would say it. Explicit labels for the development-stage
// slugs specifically, same idea as STAGE_BADGE_VARIANT above.
export const DEVELOPMENT_STAGE_LABELS: Record<DevelopmentStage, string> = {
  site_control_diligence: "Site Control / Diligence",
  entitlement: "Entitlement",
  design_permitting: "Design / Permitting",
  construction: "Construction",
  lease_up_sellout_stabilization: "Lease-Up / Sellout / Stabilization",
};

export const DEVELOPMENT_STAGE_BADGE_VARIANT: Record<DevelopmentStage, "neutral" | "info" | "warning" | "success" | "danger"> = {
  site_control_diligence: "neutral",
  entitlement: "warning",
  design_permitting: "info",
  construction: "info",
  lease_up_sellout_stabilization: "success",
};

export function titleCase(value: string): string {
  return value
    .split(/[_\s]+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

// Mime types the direct-upload pipeline (lib/documents.ts) can extract text
// from. Client-safe (no Node-only deps) so both the upload UI's `accept`
// attribute and the server-side extractor validate against the same list.
// Google Docs aren't here — that mime type only ever appears via the Drive
// ingest path (lib/gdrive.ts), never from a browser file picker.
export const DOCUMENT_MIME_TYPES = {
  pdf: "application/pdf",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  txt: "text/plain",
} as const;

export const UPLOADABLE_MIME_TYPES = Object.values(DOCUMENT_MIME_TYPES);

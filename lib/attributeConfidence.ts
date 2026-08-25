// Feature 6: attribute confidence states. The brief asks for four --
// stated / derived / override / conflict -- but this codebase's real
// deal_attributes model only ever stores extracted-from-a-document or
// human-entered values (source + locked), never a separately-tagged
// "derived by the model" row: computed figures (IRR, DSCR, ...) are never
// written back to deal_attributes at all (see lib/underwritingModel.ts's
// header comment on "one model, one source of truth" -- they're computed
// at render, every time, from whichever inputs ARE stored attributes).
// So only three states apply to a stored attribute here; "derived" is a
// display-only label used where a computed figure is shown, not something
// this module produces.
//
// Conflict detection reuses audit_log (see lib/extractAttributes.ts's
// writeNewAttributes) instead of a new table: extraction logs an
// attribute.conflict_detected entry instead of silently dropping a
// candidate value that disagrees with a locked one. A conflict is "live"
// only if it was logged after the attribute's current value was last
// written -- an older conflict describes a disagreement already resolved
// by a later edit.
export type ConfidenceState = "stated" | "override" | "conflict";

export interface ConflictInfo {
  existingValue: unknown;
  candidateValue: unknown;
  source: string | null;
  detectedAt: string;
}

export interface AttributeConfidence {
  state: ConfidenceState;
  conflict?: ConflictInfo;
}

export interface ConflictLogRow {
  key: string;
  details: Record<string, unknown>;
  created_at: string;
}

/** Reduces a deal's conflict-detection log to the single most recent entry per key. */
export function latestConflictsByKey(entries: ConflictLogRow[]): Map<string, ConflictLogRow> {
  const map = new Map<string, ConflictLogRow>();
  for (const entry of entries) {
    const existing = map.get(entry.key);
    if (!existing || new Date(entry.created_at) > new Date(existing.created_at)) {
      map.set(entry.key, entry);
    }
  }
  return map;
}

export function deriveConfidenceState(
  attribute: { key: string; locked: boolean; updated_at: string },
  conflictsByKey: Map<string, ConflictLogRow>
): AttributeConfidence {
  const conflict = conflictsByKey.get(attribute.key);
  if (conflict && new Date(conflict.created_at) > new Date(attribute.updated_at)) {
    return {
      state: "conflict",
      conflict: {
        existingValue: conflict.details.existingValue,
        candidateValue: conflict.details.candidateValue,
        source: typeof conflict.details.source === "string" ? conflict.details.source : null,
        detectedAt: conflict.created_at,
      },
    };
  }
  return { state: attribute.locked ? "override" : "stated" };
}

export const CONFIDENCE_LABEL: Record<ConfidenceState, string> = {
  stated: "Stated",
  override: "Override",
  conflict: "Conflict",
};

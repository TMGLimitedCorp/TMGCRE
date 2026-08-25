import { describe, it, expect } from "vitest";
import { deriveConfidenceState, latestConflictsByKey } from "./attributeConfidence";

describe("deriveConfidenceState", () => {
  it("is stated for an unlocked attribute with no conflict", () => {
    const state = deriveConfidenceState({ key: "purchase_price", locked: false, updated_at: "2026-01-01T00:00:00Z" }, new Map());
    expect(state.state).toBe("stated");
  });

  it("is override for a locked attribute with no conflict", () => {
    const state = deriveConfidenceState({ key: "purchase_price", locked: true, updated_at: "2026-01-01T00:00:00Z" }, new Map());
    expect(state.state).toBe("override");
  });

  it("is conflict when a conflict log entry is newer than the attribute's last write", () => {
    const conflicts = latestConflictsByKey([
      { key: "purchase_price", details: { existingValue: 100, candidateValue: 120, source: "om.pdf" }, created_at: "2026-02-01T00:00:00Z" },
    ]);
    const state = deriveConfidenceState({ key: "purchase_price", locked: true, updated_at: "2026-01-01T00:00:00Z" }, conflicts);
    expect(state.state).toBe("conflict");
    expect(state.conflict?.candidateValue).toBe(120);
  });

  it("treats a conflict older than the attribute's last write as resolved", () => {
    const conflicts = latestConflictsByKey([
      { key: "purchase_price", details: { existingValue: 100, candidateValue: 120, source: "om.pdf" }, created_at: "2026-01-01T00:00:00Z" },
    ]);
    // Attribute was written again (e.g. a later override) after the conflict was logged.
    const state = deriveConfidenceState({ key: "purchase_price", locked: true, updated_at: "2026-03-01T00:00:00Z" }, conflicts);
    expect(state.state).toBe("override");
  });
});

describe("latestConflictsByKey", () => {
  it("keeps only the most recent entry per key", () => {
    const map = latestConflictsByKey([
      { key: "k", details: { candidateValue: 1 }, created_at: "2026-01-01T00:00:00Z" },
      { key: "k", details: { candidateValue: 2 }, created_at: "2026-03-01T00:00:00Z" },
      { key: "k", details: { candidateValue: 3 }, created_at: "2026-02-01T00:00:00Z" },
    ]);
    expect(map.get("k")?.details.candidateValue).toBe(2);
  });
});

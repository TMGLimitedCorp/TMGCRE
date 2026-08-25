import { describe, it, expect } from "vitest";
import { mergeTimelineEvents, nextEventByDeal, dealsNeedingAttention } from "./timeline";

const today = new Date("2026-08-25T00:00:00Z");

describe("mergeTimelineEvents", () => {
  it("merges deadline attributes and pending milestones into one sorted list", () => {
    const events = mergeTimelineEvents(
      [{ deal_id: "d1", deal_name: "Deal 1", key: "closing_date", value: "2026-09-01" }],
      [{ deal_id: "d2", label: "Entitlement hearing", category: "entitlement_approval", milestone_date: null, target_date: "2026-08-27", status: "pending" }],
      today
    );
    expect(events).toHaveLength(2);
    expect(events[0].dealId).toBe("d2"); // sooner event first
    expect(events[0].kind).toBe("milestone");
    expect(events[1].kind).toBe("deadline");
  });

  it("skips milestones with no usable date and completed milestones without a milestone_date", () => {
    const events = mergeTimelineEvents(
      [],
      [
        { deal_id: "d1", label: "No date", category: "other", milestone_date: null, target_date: null, status: "pending" },
        { deal_id: "d2", label: "Done, no date", category: "other", milestone_date: null, target_date: "2026-09-01", status: "complete" },
      ],
      today
    );
    expect(events).toHaveLength(0);
  });
});

describe("nextEventByDeal", () => {
  it("picks each deal's single soonest upcoming (non-complete) event", () => {
    const events = mergeTimelineEvents(
      [],
      [
        { deal_id: "d1", label: "Far", category: "other", milestone_date: null, target_date: "2026-10-01", status: "pending" },
        { deal_id: "d1", label: "Near", category: "other", milestone_date: null, target_date: "2026-08-28", status: "pending" },
        { deal_id: "d1", label: "Past", category: "other", milestone_date: null, target_date: "2026-08-01", status: "pending" },
      ],
      today
    );
    const next = nextEventByDeal(events);
    expect(next.get("d1")?.label).toBe("Near");
  });
});

describe("dealsNeedingAttention", () => {
  it("counts distinct deals with an incomplete event inside the window", () => {
    const events = mergeTimelineEvents(
      [],
      [
        { deal_id: "d1", label: "Soon", category: "other", milestone_date: null, target_date: "2026-08-28", status: "pending" },
        { deal_id: "d1", label: "Also soon", category: "other", milestone_date: null, target_date: "2026-08-29", status: "pending" },
        { deal_id: "d2", label: "Far", category: "other", milestone_date: null, target_date: "2026-12-01", status: "pending" },
        { deal_id: "d3", label: "Overdue", category: "other", milestone_date: null, target_date: "2026-08-20", status: "at_risk" },
      ],
      today
    );
    const ids = dealsNeedingAttention(events, 7);
    expect(ids.has("d1")).toBe(true);
    expect(ids.has("d2")).toBe(false);
    expect(ids.has("d3")).toBe(false); // overdue, not "inside 7 days" ahead
    expect(ids.size).toBe(1);
  });
});

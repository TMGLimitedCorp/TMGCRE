// Merges the two disjoint "dated thing" systems this app has -- acquisition
// deadlines (deal_attributes: closing_date/rate_lock_date, via
// lib/keyDates.ts) and development milestones (deal_milestones, development
// deals only) -- onto one per-deal timeline. Feeds the Portfolio "next
// milestone" column/needs-attention count and the deal workspace Timeline
// tab.
import { buildKeyDates, type DateAttributeRow } from "@/lib/keyDates";

export interface MilestoneRow {
  deal_id: string;
  label: string;
  category: string;
  milestone_date: string | null;
  target_date: string | null;
  status: "pending" | "complete" | "delayed" | "at_risk";
}

export interface TimelineEvent {
  dealId: string;
  label: string;
  date: string; // ISO
  daysUntil: number;
  kind: "deadline" | "milestone";
  status?: "pending" | "complete" | "delayed" | "at_risk";
}

/** Pure: merges deadline attributes + pending/at-risk/delayed milestones into one sorted list. */
export function mergeTimelineEvents(
  dateAttrRows: DateAttributeRow[],
  milestoneRows: MilestoneRow[],
  today: Date = new Date()
): TimelineEvent[] {
  const events: TimelineEvent[] = buildKeyDates(dateAttrRows, today).map((d) => ({
    dealId: d.dealId,
    label: d.label,
    date: d.date,
    daysUntil: d.daysUntil,
    kind: "deadline" as const,
  }));

  for (const m of milestoneRows) {
    // Completed milestones aren't "upcoming" anything; they still matter
    // for the workspace Timeline tab's full history, so kind stays
    // "milestone" for those too — only pending/delayed/at_risk ones with a
    // target_date feed the portfolio-wide next-milestone/needs-attention
    // computations below.
    const date = m.status === "complete" ? m.milestone_date : (m.target_date ?? m.milestone_date);
    if (!date) continue;
    const daysUntil = Math.round((new Date(`${date}T00:00:00Z`).getTime() - today.getTime()) / 86_400_000);
    events.push({ dealId: m.deal_id, label: m.label, date, daysUntil, kind: "milestone", status: m.status });
  }

  return events.sort((a, b) => a.daysUntil - b.daysUntil);
}

/** The single soonest not-yet-happened event per deal — null for a deal with nothing pending. */
export function nextEventByDeal(events: TimelineEvent[]): Map<string, TimelineEvent> {
  const upcoming = events.filter((e) => e.daysUntil >= 0 && e.status !== "complete");
  const map = new Map<string, TimelineEvent>();
  for (const e of upcoming) {
    const existing = map.get(e.dealId);
    if (!existing || e.daysUntil < existing.daysUntil) map.set(e.dealId, e);
  }
  return map;
}

/** Deal ids with an upcoming event inside `days` days — the Portfolio "needs attention" stat. */
export function dealsNeedingAttention(events: TimelineEvent[], days = 7): Set<string> {
  const ids = new Set<string>();
  for (const e of events) {
    if (e.status === "complete") continue;
    if (e.daysUntil >= 0 && e.daysUntil <= days) ids.add(e.dealId);
  }
  return ids;
}

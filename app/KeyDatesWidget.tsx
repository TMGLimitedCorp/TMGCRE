import Link from "next/link";
import type { TimelineEvent } from "@/lib/timeline";

export default function KeyDatesWidget({
  events,
  dealNames,
}: {
  events: TimelineEvent[];
  dealNames: Map<string, string>;
}) {
  const entries = events.filter((e) => e.status !== "complete" && e.daysUntil <= 60);
  if (entries.length === 0) return null;

  return (
    <div className="card" style={{ marginBottom: 24 }}>
      <h3>Key Dates</h3>
      <ul style={{ margin: 0, padding: 0, listStyle: "none", display: "grid", gap: 8 }}>
        {entries.slice(0, 8).map((entry, i) => {
          const urgent = entry.daysUntil <= 7;
          const soon = entry.daysUntil <= 30;
          const color = urgent ? "var(--color-danger)" : soon ? "var(--color-warning)" : "var(--color-text-muted)";
          return (
            <li key={i} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 14 }}>
              <span>
                <Link href={`/deals/${entry.dealId}`} style={{ fontWeight: 500 }}>
                  {dealNames.get(entry.dealId) ?? "Deal"}
                </Link>
                <span className="text-muted"> — {entry.label}</span>
              </span>
              <span style={{ color, fontWeight: 600 }}>
                {entry.daysUntil < 0
                  ? `${Math.abs(entry.daysUntil)}d overdue`
                  : entry.daysUntil === 0
                    ? "today"
                    : `in ${entry.daysUntil}d`}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

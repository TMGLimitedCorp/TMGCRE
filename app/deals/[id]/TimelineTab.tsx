import type { TimelineEvent } from "@/lib/timeline";

const STATUS_COLOR: Record<string, { text: string; bg: string }> = {
  complete: { text: "var(--color-success)", bg: "var(--color-success-bg)" },
  pending: { text: "var(--color-text-muted)", bg: "var(--color-surface-raised)" },
  delayed: { text: "var(--color-warning)", bg: "var(--color-warning-bg)" },
  at_risk: { text: "var(--color-danger)", bg: "var(--color-danger-bg)" },
};

function formatDate(iso: string): string {
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

export default function TimelineTab({ events }: { events: TimelineEvent[] }) {
  if (events.length === 0) {
    return <p className="text-muted">No deadlines or milestones recorded for this deal yet.</p>;
  }

  const dates = events.map((e) => new Date(`${e.date}T00:00:00Z`).getTime());
  const todayMs = Date.now();
  const rangeStart = Math.min(...dates, todayMs);
  const rangeEnd = Math.max(...dates, todayMs);
  const span = Math.max(1, rangeEnd - rangeStart);
  const pad = span * 0.06;

  function positionPct(ms: number): number {
    return Math.min(97, Math.max(3, ((ms - (rangeStart - pad)) / (span + pad * 2)) * 100));
  }

  const sorted = [...events].sort((a, b) => a.daysUntil - b.daysUntil);
  const upcoming = sorted.filter((e) => e.status !== "complete" && e.daysUntil >= 0);
  const atRisk = sorted.filter((e) => e.status === "at_risk" || e.status === "delayed" || (e.status !== "complete" && e.daysUntil < 0));

  return (
    <div>
      <div className="card" style={{ overflowX: "auto", marginBottom: 20 }}>
        <h3>Axis</h3>
        <div style={{ position: "relative", height: 90, minWidth: 600 }}>
          {/* base rule */}
          <div style={{ position: "absolute", top: 40, left: 0, right: 0, height: 2, background: "var(--color-border-strong)" }} />
          {/* today line */}
          <div
            style={{
              position: "absolute",
              top: 20,
              bottom: 20,
              left: `${positionPct(todayMs)}%`,
              width: 2,
              background: "var(--color-danger)",
            }}
          >
            <span
              className="tnum"
              style={{
                position: "absolute",
                top: -18,
                left: -14,
                fontSize: 9.5,
                fontWeight: 600,
                letterSpacing: "0.06em",
                textTransform: "uppercase",
                color: "var(--color-danger)",
                whiteSpace: "nowrap",
              }}
            >
              Today
            </span>
          </div>
          {events.map((e, i) => {
            const ms = new Date(`${e.date}T00:00:00Z`).getTime();
            const color = STATUS_COLOR[e.status ?? (e.daysUntil < 0 ? "delayed" : "pending")] ?? STATUS_COLOR.pending;
            const row = i % 2 === 0 ? 8 : 60;
            return (
              <div
                key={`${e.dealId}-${e.label}-${i}`}
                style={{ position: "absolute", left: `${positionPct(ms)}%`, top: row, transform: "translateX(-50%)", textAlign: "center", width: 120 }}
              >
                <div
                  style={{
                    width: 10,
                    height: 10,
                    borderRadius: "50%",
                    margin: "0 auto 3px",
                    background: color.text,
                    border: "2px solid var(--color-surface)",
                  }}
                />
                <div style={{ fontSize: 11, fontWeight: 500 }}>{e.label}</div>
                <div className="text-faint tnum" style={{ fontSize: 10 }}>
                  {formatDate(e.date)}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: 16 }}>
        <div className="card">
          <h3>Upcoming</h3>
          {upcoming.length === 0 ? (
            <p className="text-muted" style={{ margin: 0 }}>
              Nothing upcoming.
            </p>
          ) : (
            <ul style={{ margin: 0, padding: 0, listStyle: "none", display: "grid", gap: 8 }}>
              {upcoming.map((e, i) => (
                <li
                  key={i}
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    fontSize: 13,
                    borderLeft: "3px solid var(--color-accent)",
                    paddingLeft: 8,
                  }}
                >
                  <span>
                    {e.label} <span className="text-faint">— {formatDate(e.date)}</span>
                  </span>
                  <span className="tnum text-muted">{e.daysUntil === 0 ? "today" : `in ${e.daysUntil}d`}</span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="card">
          <h3>Slipped or at Risk</h3>
          {atRisk.length === 0 ? (
            <p className="text-muted" style={{ margin: 0 }}>
              Nothing flagged.
            </p>
          ) : (
            <ul style={{ margin: 0, padding: 0, listStyle: "none", display: "grid", gap: 8 }}>
              {atRisk.map((e, i) => (
                <li key={i} style={{ fontSize: 13, borderLeft: "3px solid var(--color-danger)", paddingLeft: 8 }}>
                  <div>{e.label}</div>
                  <div className="text-faint">
                    {e.daysUntil < 0 ? `${Math.abs(e.daysUntil)}d overdue` : formatDate(e.date)}
                    {e.status && ` · ${e.status.replace(/_/g, " ")}`}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}

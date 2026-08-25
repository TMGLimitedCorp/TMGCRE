import { groupAttributesForDisplay, isRowShaped, rowTableColumns, formatScalar } from "@/lib/attributeDisplay";
import { deriveConfidenceState, latestConflictsByKey, CONFIDENCE_LABEL, type ConflictLogRow } from "@/lib/attributeConfidence";
import AttributeTile from "./AttributeTile";

export default function AttributesSection({
  dealId,
  attributes,
  conflictLog,
}: {
  dealId: string;
  attributes: { key: string; value: unknown; source?: string | null; locked: boolean; updated_at: string }[];
  conflictLog: ConflictLogRow[];
}) {
  if (attributes.length === 0) {
    return <p className="text-muted">No type-specific attributes recorded yet.</p>;
  }

  const groups = groupAttributesForDisplay(attributes);
  const conflictsByKey = latestConflictsByKey(conflictLog);
  const byKey = new Map(attributes.map((a) => [a.key, a]));

  return (
    <div style={{ display: "grid", gap: 20 }}>
      <div className="text-faint" style={{ fontSize: 11, display: "flex", gap: 14 }}>
        {(["stated", "override", "conflict"] as const).map((s) => (
          <span key={s}>{CONFIDENCE_LABEL[s]}</span>
        ))}
      </div>
      {groups.map((g) => (
        <div key={g.group} className="card">
          <h3>{g.group}</h3>
          <div style={{ display: "grid", gap: 10 }}>
            {g.items.map((item) =>
              isRowShaped(item.value) ? (
                <div key={item.key}>
                  <div style={{ fontWeight: 600, marginBottom: 6, fontSize: 14 }}>{item.label}</div>
                  <div style={{ overflowX: "auto" }}>
                    <RowTable rows={item.value} />
                  </div>
                </div>
              ) : (
                <AttributeTile
                  key={item.key}
                  dealId={dealId}
                  itemKey={item.key}
                  label={item.label}
                  value={item.value}
                  unit={item.unit}
                  source={item.source}
                  confidence={
                    byKey.has(item.key)
                      ? deriveConfidenceState(byKey.get(item.key)!, conflictsByKey)
                      : { state: "stated" as const }
                  }
                />
              )
            )}
          </div>
        </div>
      ))}
    </div>
  );
}

function RowTable({ rows }: { rows: Record<string, unknown>[] }) {
  const columns = rowTableColumns(rows);
  return (
    <table className="table table-compact">
      <thead>
        <tr>
          {columns.map((c) => (
            <th key={c}>{c.replace(/_/g, " ")}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row, i) => (
          <tr key={i}>
            {columns.map((c) => (
              <td key={c}>{formatScalar(row[c])}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

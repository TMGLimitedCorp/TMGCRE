"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { formatScalar, formatSource } from "@/lib/attributeDisplay";
import { CONFIDENCE_LABEL, type AttributeConfidence } from "@/lib/attributeConfidence";
import type { FieldMeta } from "@/lib/attributeSchemas";

const STATE_COLOR: Record<AttributeConfidence["state"], { border: string; bg: string; text: string }> = {
  stated: { border: "var(--color-border-strong)", bg: "var(--color-surface-raised)", text: "var(--color-text-muted)" },
  override: { border: "var(--color-accent-mid)", bg: "var(--color-success-bg)", text: "var(--color-accent)" },
  conflict: { border: "var(--color-warning)", bg: "var(--color-warning-bg)", text: "var(--color-warning)" },
};

export default function AttributeTile({
  dealId,
  itemKey,
  label,
  value,
  unit,
  source,
  confidence,
}: {
  dealId: string;
  itemKey: string;
  label: string;
  value: unknown;
  unit?: FieldMeta["unit"];
  source?: string | null;
  confidence: AttributeConfidence;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [newValue, setNewValue] = useState(typeof value === "number" || typeof value === "string" ? String(value) : "");
  const [reason, setReason] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const color = STATE_COLOR[confidence.state];

  async function save() {
    if (!reason.trim()) {
      setError("A reason is required — it shows in the audit log and the IC memo footnotes.");
      return;
    }
    setPending(true);
    setError(null);
    const parsed = newValue.trim() !== "" && !Number.isNaN(Number(newValue)) ? Number(newValue) : newValue;
    const res = await fetch(`/api/deals/${dealId}/attributes/override`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ key: itemKey, value: parsed, reason: reason.trim() }),
    });
    setPending(false);
    if (res.ok) {
      setOpen(false);
      setReason("");
      router.refresh();
    } else {
      setError("Failed to save.");
    }
  }

  return (
    <div style={{ borderLeft: `2px solid ${color.border}`, paddingLeft: 10 }}>
      <div
        onClick={() => setOpen((o) => !o)}
        style={{ cursor: "pointer", fontSize: 14, padding: "4px 6px", marginLeft: -6, borderRadius: 4 }}
      >
        <span
          className="badge"
          style={{ background: color.bg, color: color.text, marginRight: 8, fontSize: 9 }}
        >
          {CONFIDENCE_LABEL[confidence.state]}
        </span>
        <span style={{ fontWeight: 600 }}>{label}: </span>
        <span>{formatScalar(value, unit)}</span>
        {formatSource(source) && <span className="text-faint" style={{ marginLeft: 6 }}>({formatSource(source)})</span>}
      </div>

      {confidence.state === "conflict" && confidence.conflict && (
        <div
          style={{
            marginTop: 4,
            marginLeft: -6,
            padding: "8px 10px",
            borderRadius: 6,
            background: "var(--color-warning-bg)",
            fontSize: 12,
          }}
        >
          <div style={{ color: "var(--color-warning)", fontWeight: 600, marginBottom: 4 }}>
            Documents disagree
          </div>
          <div>Current: {formatScalar(confidence.conflict.existingValue, unit)}</div>
          <div>
            {confidence.conflict.source ?? "a re-ingested document"} says: {formatScalar(confidence.conflict.candidateValue, unit)}
          </div>
        </div>
      )}

      {open && (
        <div style={{ marginTop: 6, marginLeft: -6, padding: 10, borderRadius: 6, background: "var(--color-surface-2)", display: "grid", gap: 6 }}>
          <label style={{ fontSize: 12 }}>
            New value
            <input className="field" value={newValue} onChange={(e) => setNewValue(e.target.value)} style={{ marginTop: 3 }} />
          </label>
          <label style={{ fontSize: 12 }}>
            Reason (required)
            <input className="field" value={reason} onChange={(e) => setReason(e.target.value)} style={{ marginTop: 3 }} />
          </label>
          {error && <p className="text-danger" style={{ margin: 0, fontSize: 12 }}>{error}</p>}
          <p className="text-faint" style={{ margin: 0, fontSize: 11 }}>
            Extraction never overwrites an override. A later ingest of the same document leaves this value alone.
          </p>
          <div style={{ display: "flex", gap: 6 }}>
            <button onClick={save} disabled={pending} className="btn btn-primary btn-sm">
              {pending ? "Saving…" : "Save override"}
            </button>
            <button onClick={() => setOpen(false)} className="btn btn-secondary btn-sm">
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

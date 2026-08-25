"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { UPLOADABLE_MIME_TYPES, DEVELOPMENT_STAGES, DEVELOPMENT_STAGE_LABELS } from "@/lib/dealConstants";
import { collectFilesFromDataTransfer } from "@/app/dropFiles";
import { uploadDocumentToDeal, type UploadResult } from "@/app/uploadDocument";

const DOCUMENT_TYPES = [
  "entitlement",
  "gc_contract",
  "franchise_agreement",
  "psa",
  "cost_report",
  "lease",
  "financing_memo",
  "other",
];

const UPLOADABLE_MIME_SET = new Set<string>(UPLOADABLE_MIME_TYPES);

export default function DealDocumentUpload({ dealId, isDevelopment = false }: { dealId: string; isDevelopment?: boolean }) {
  const router = useRouter();
  const [status, setStatus] = useState<"idle" | "processing">("idle");
  const [error, setError] = useState<string | null>(null);
  const [results, setResults] = useState<UploadResult[]>([]);
  const [documentType, setDocumentType] = useState("");
  const [developmentStage, setDevelopmentStage] = useState("");
  const [dragActive, setDragActive] = useState(false);
  const [skippedCount, setSkippedCount] = useState(0);

  async function handleFiles(incoming: File[] | FileList) {
    setError(null);
    setSkippedCount(0);

    // A dropped folder often carries files this app can't extract from at
    // all (images, .DS_Store, spreadsheets in formats we don't parse) —
    // skip those quietly rather than erroring the whole batch out over one
    // unsupported file, and just report the count.
    const all = Array.from(incoming);
    const uploadable = all.filter((f) => UPLOADABLE_MIME_SET.has(f.type));
    if (uploadable.length < all.length) setSkippedCount(all.length - uploadable.length);

    setStatus("processing");
    for (const file of uploadable) {
      try {
        const result = await uploadDocumentToDeal(dealId, file, { documentType, developmentStage });
        setResults((prev) => [result, ...prev]);
        // Re-fetch the server-rendered document list + attributes below —
        // this component's own state (the results list above) is untouched.
        router.refresh();
      } catch (err) {
        setError(err instanceof Error ? err.message : `Failed to upload ${file.name}`);
      }
    }
    setStatus("idle");
  }

  return (
    <div>
      {isDevelopment && (
        <div style={{ display: "flex", gap: 8, marginBottom: 8, flexWrap: "wrap" }}>
          <label style={{ fontSize: 13 }}>
            Document Type
            <select className="field" value={documentType} onChange={(e) => setDocumentType(e.target.value)} style={{ marginTop: 4 }}>
              <option value="">—</option>
              {DOCUMENT_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t.replace(/_/g, " ")}
                </option>
              ))}
            </select>
          </label>
          <label style={{ fontSize: 13 }}>
            Development Stage
            <select
              className="field"
              value={developmentStage}
              onChange={(e) => setDevelopmentStage(e.target.value)}
              style={{ marginTop: 4 }}
            >
              <option value="">—</option>
              {DEVELOPMENT_STAGES.map((s) => (
                <option key={s} value={s}>
                  {DEVELOPMENT_STAGE_LABELS[s]}
                </option>
              ))}
            </select>
          </label>
        </div>
      )}

      <div
        onDragOver={(e) => {
          e.preventDefault();
          if (status === "idle") setDragActive(true);
        }}
        onDragLeave={() => setDragActive(false)}
        onDrop={async (e) => {
          e.preventDefault();
          setDragActive(false);
          if (status !== "idle") return;
          const files = await collectFilesFromDataTransfer(e.dataTransfer);
          if (files.length > 0) void handleFiles(files);
        }}
        style={{
          border: `1.5px dashed ${dragActive ? "var(--color-accent)" : "var(--color-border-strong)"}`,
          borderRadius: "var(--radius-md)",
          padding: "20px 16px",
          textAlign: "center",
          background: dragActive ? "var(--color-accent-bg)" : "var(--color-surface-2)",
          transition: "background-color 0.12s ease, border-color 0.12s ease",
        }}
      >
        <p style={{ margin: "0 0 8px", fontSize: 13, color: "var(--color-text-secondary)" }}>
          Drop files or a whole folder here to upload — every file gets indexed and its attributes extracted
          automatically.
        </p>
        <div style={{ display: "flex", gap: 8, justifyContent: "center", flexWrap: "wrap" }}>
          <label className="btn btn-secondary btn-sm" style={{ cursor: "pointer" }}>
            Choose files
            <input
              type="file"
              multiple
              accept={UPLOADABLE_MIME_TYPES.join(",")}
              disabled={status !== "idle"}
              onChange={(e) => {
                if (e.target.files && e.target.files.length > 0) {
                  void handleFiles(e.target.files);
                  e.target.value = "";
                }
              }}
              style={{ display: "none" }}
            />
          </label>
          <label className="btn btn-secondary btn-sm" style={{ cursor: "pointer" }}>
            Choose a folder
            <input
              type="file"
              multiple
              disabled={status !== "idle"}
              // webkitdirectory (+ its non-webkit alias) is non-standard but
              // universally supported in Chromium/Edge/Firefox for exactly
              // this — letting a click-based picker select a whole folder's
              // contents instead of individual files.
              // @ts-expect-error -- not in the DOM lib's input attribute types
              webkitdirectory=""
              directory=""
              onChange={(e) => {
                if (e.target.files && e.target.files.length > 0) {
                  void handleFiles(e.target.files);
                  e.target.value = "";
                }
              }}
              style={{ display: "none" }}
            />
          </label>
        </div>
        <p className="text-faint" style={{ marginTop: 8, marginBottom: 0 }}>
          PDF, Word (.docx), or plain text. Max 50MB per file.
        </p>
      </div>

      {status === "processing" && <p className="text-muted">Uploading and indexing…</p>}
      {skippedCount > 0 && (
        <p className="text-faint">
          Skipped {skippedCount} file(s) of a type this app can&rsquo;t extract from (images, spreadsheets, etc.).
        </p>
      )}
      {error && <p className="text-danger">{error}</p>}

      {results.length > 0 && (
        <ul style={{ marginTop: 8, paddingLeft: 20 }}>
          {results.map((r, i) => (
            <li key={i}>
              <strong>{r.filename}</strong>
              {r.warning ? (
                <span style={{ color: "var(--color-warning)" }}> — {r.warning}</span>
              ) : (
                <>
                  {" "}
                  — {r.chunkCount} chunk(s) indexed
                  {r.attributesAdded.length > 0 &&
                    `, ${r.attributesAdded.length} attribute(s) added (${r.attributesAdded.join(", ")})`}
                </>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

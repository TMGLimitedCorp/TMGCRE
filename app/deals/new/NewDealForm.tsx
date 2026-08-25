"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createDealAction, type CreateDealState } from "./actions";
import { ASSET_CLASSES, STAGES, DEAL_CATEGORIES, DEVELOPMENT_STAGES, DEVELOPMENT_STAGE_LABELS, UPLOADABLE_MIME_TYPES, titleCase } from "@/lib/dealConstants";
import { collectFilesFromDataTransfer } from "@/app/dropFiles";
import { uploadDocumentToDeal } from "@/app/uploadDocument";

const initialState: CreateDealState = {};
const UPLOADABLE_MIME_SET = new Set<string>(UPLOADABLE_MIME_TYPES);

export default function NewDealForm({
  isAdmin,
  users,
  currentUserId,
}: {
  isAdmin: boolean;
  /** Only populated for admins — used to reassign a new deal's owner instead of defaulting to self. */
  users: { id: string; name: string }[];
  currentUserId: string;
}) {
  const router = useRouter();
  const [state, formAction, pending] = useActionState(createDealAction, initialState);

  // Files are staged here, not uploaded — there's no deal to attach them to
  // until the create action returns an id. Uploaded (and only then
  // navigated away) once state.dealId shows up below.
  const [stagedFiles, setStagedFiles] = useState<File[]>([]);
  const [dragActive, setDragActive] = useState(false);
  const [uploadingLabel, setUploadingLabel] = useState<string | null>(null);
  // useActionState re-invokes this effect on every render where state is
  // the same object reference, but the upload must run exactly once per
  // successful create — this ref is the guard.
  const uploadedForDealId = useRef<string | null>(null);

  useEffect(() => {
    if (!state.dealId || uploadedForDealId.current === state.dealId) return;
    uploadedForDealId.current = state.dealId;
    const dealId = state.dealId;

    (async () => {
      for (const file of stagedFiles) {
        setUploadingLabel(file.name);
        try {
          await uploadDocumentToDeal(dealId, file);
        } catch {
          // Pre-fill is best-effort — a failed upload here shouldn't strand
          // the user on the New Deal form when the deal itself was created
          // fine. They can retry the upload from the deal's own page.
        }
      }
      router.push(`/deals/${dealId}`);
    })();
  }, [state.dealId, stagedFiles, router]);

  // Controlled inputs — React resets uncontrolled fields after a form action
  // runs, which would otherwise wipe everything the user typed on a failed
  // submit (e.g. the DB being unreachable) instead of letting them retry.
  const [name, setName] = useState("");
  const [assetClass, setAssetClass] = useState("");
  const [stage, setStage] = useState<string>("sourcing");
  const [ownerId, setOwnerId] = useState(currentUserId);
  const [dealCategory, setDealCategory] = useState<string>("acquisition");
  const [developmentStage, setDevelopmentStage] = useState<string>("");

  function stageFiles(incoming: File[] | FileList) {
    const uploadable = Array.from(incoming).filter((f) => UPLOADABLE_MIME_SET.has(f.type));
    setStagedFiles((prev) => [...prev, ...uploadable]);
  }

  return (
    <form action={formAction} className="card" style={{ display: "grid", gap: 16 }}>
      <label>
        Name
        <input
          className="field"
          name="name"
          required
          value={name}
          onChange={(e) => setName(e.target.value)}
          style={{ marginTop: 4 }}
        />
      </label>
      <div>
        <label style={{ display: "block", marginBottom: 6 }}>Asset Class</label>
        <input type="hidden" name="asset_class" value={assetClass} required />
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
          {ASSET_CLASSES.map((ac) => {
            const selected = assetClass === ac;
            return (
              <button
                key={ac}
                type="button"
                onClick={() => setAssetClass(ac)}
                className="badge"
                style={{
                  cursor: "pointer",
                  border: "1px solid",
                  borderColor: selected ? "rgba(95,220,164,.35)" : "var(--color-border-strong)",
                  background: selected ? "var(--color-accent-bg-2)" : "var(--color-surface-raised)",
                  color: selected ? "var(--color-accent-bright)" : "var(--color-text-muted)",
                }}
              >
                {titleCase(ac)}
              </button>
            );
          })}
        </div>
      </div>
      <label>
        Stage
        <select
          className="field"
          name="stage"
          value={stage}
          onChange={(e) => setStage(e.target.value)}
          style={{ marginTop: 4 }}
        >
          {STAGES.map((s) => (
            <option key={s} value={s}>
              {titleCase(s)}
            </option>
          ))}
        </select>
      </label>
      <label>
        Deal Type
        <select
          className="field"
          name="deal_category"
          value={dealCategory}
          onChange={(e) => setDealCategory(e.target.value)}
          style={{ marginTop: 4 }}
        >
          {DEAL_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {titleCase(c)}
            </option>
          ))}
        </select>
      </label>
      {dealCategory === "development" && (
        <label>
          Development Stage
          <select
            className="field"
            name="development_stage"
            required
            value={developmentStage}
            onChange={(e) => setDevelopmentStage(e.target.value)}
            style={{ marginTop: 4 }}
          >
            <option value="" disabled>
              Select development stage…
            </option>
            {DEVELOPMENT_STAGES.map((s) => (
              <option key={s} value={s}>
                {DEVELOPMENT_STAGE_LABELS[s]}
              </option>
            ))}
          </select>
        </label>
      )}
      {isAdmin ? (
        <label>
          Owner
          <select
            className="field"
            name="owner_id"
            required
            value={ownerId}
            onChange={(e) => setOwnerId(e.target.value)}
            style={{ marginTop: 4 }}
          >
            {users.map((u) => (
              <option key={u.id} value={u.id}>
                {u.name}
              </option>
            ))}
          </select>
        </label>
      ) : (
        <p className="text-faint" style={{ margin: 0 }}>
          This deal will be owned by you.
        </p>
      )}

      <div>
        <label style={{ display: "block", marginBottom: 6 }}>Documents (optional)</label>
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragActive(true);
          }}
          onDragLeave={() => setDragActive(false)}
          onDrop={async (e) => {
            e.preventDefault();
            setDragActive(false);
            const files = await collectFilesFromDataTransfer(e.dataTransfer);
            if (files.length > 0) stageFiles(files);
          }}
          style={{
            border: `1.5px dashed ${dragActive ? "var(--color-accent)" : "var(--color-border-strong)"}`,
            borderRadius: "var(--radius-md)",
            padding: "16px",
            textAlign: "center",
            background: dragActive ? "var(--color-accent-bg)" : "var(--color-surface-2)",
            transition: "background-color 0.12s ease, border-color 0.12s ease",
          }}
        >
          <p style={{ margin: "0 0 8px", fontSize: 13, color: "var(--color-text-secondary)" }}>
            Drop the OM (or a whole deal-room folder) to pre-fill — attributes extract on ingest, right after the
            deal is created.
          </p>
          <label className="btn btn-secondary btn-sm" style={{ cursor: "pointer" }}>
            Choose files or a folder
            <input
              type="file"
              multiple
              accept={UPLOADABLE_MIME_TYPES.join(",")}
              onChange={(e) => {
                if (e.target.files && e.target.files.length > 0) {
                  stageFiles(e.target.files);
                  e.target.value = "";
                }
              }}
              style={{ display: "none" }}
            />
          </label>
        </div>
        {stagedFiles.length > 0 && (
          <ul style={{ margin: "8px 0 0", padding: 0, listStyle: "none", display: "grid", gap: 4 }}>
            {stagedFiles.map((f, i) => (
              <li key={i} style={{ display: "flex", justifyContent: "space-between", fontSize: 12.5 }}>
                <span>{f.name}</span>
                <button
                  type="button"
                  onClick={() => setStagedFiles((prev) => prev.filter((_, idx) => idx !== i))}
                  className="text-faint"
                  style={{ background: "none", border: "none", cursor: "pointer", padding: 0 }}
                >
                  remove
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {state.error && <p className="text-danger" style={{ margin: 0, fontSize: 14 }}>{state.error}</p>}

      <button type="submit" disabled={pending || uploadingLabel !== null} className="btn btn-primary">
        {uploadingLabel
          ? `Uploading ${uploadingLabel}…`
          : pending
            ? "Creating…"
            : stagedFiles.length > 0
              ? `Create deal & upload ${stagedFiles.length} file(s)`
              : "Create deal"}
      </button>
    </form>
  );
}

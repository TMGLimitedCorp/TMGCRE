// Shared client-side upload logic for app/deals/[id]/DealDocumentUpload.tsx
// and app/deals/new/NewDealForm.tsx's OM drop zone — same two-path
// small/large file handling either way, so there's one place that knows
// about the 4.5MB serverless body limit and the chunked-upload fallback.
export interface UploadResult {
  filename: string;
  chunkCount: number;
  attributesAdded: string[];
  warning?: string;
}

// Vercel's serverless function request-body ceiling — a file under this
// goes straight through documents/route.ts in one POST. A file over it is
// sliced client-side into pieces under this size and uploaded via
// upload-chunk/route.ts + finish-chunked-upload/route.ts instead.
// Deliberately NOT @vercel/blob/client's upload()/handleUpload() token-
// exchange flow — that was tried twice and failed both times with
// different SDK-internal fetch errors; see README. This chunking only
// ever calls the plain server-side put()/get(), the same calls the
// small-file path already uses reliably.
export const SERVER_UPLOAD_LIMIT_BYTES = 4.5 * 1024 * 1024;
export const CHUNK_SIZE_BYTES = 4 * 1024 * 1024;
// Absolute ceiling, purely a sanity cap on how many chunks one upload can
// produce — not itself a hard platform limit like the ones above.
export const MAX_UPLOAD_BYTES = 50 * 1024 * 1024;

export interface UploadOptions {
  documentType?: string;
  developmentStage?: string;
}

async function uploadSmallFile(dealId: string, file: File, opts: UploadOptions): Promise<UploadResult> {
  const formData = new FormData();
  formData.append("file", file);
  if (opts.documentType) formData.append("document_type", opts.documentType);
  if (opts.developmentStage) formData.append("development_stage", opts.developmentStage);

  const res = await fetch(`/api/deals/${dealId}/documents`, { method: "POST", body: formData });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error ?? `Failed to process ${file.name}`);
  }
  return data as UploadResult;
}

async function uploadLargeFile(dealId: string, file: File, opts: UploadOptions): Promise<UploadResult> {
  const uploadId = crypto.randomUUID();
  const totalChunks = Math.ceil(file.size / CHUNK_SIZE_BYTES);

  for (let i = 0; i < totalChunks; i++) {
    const chunk = file.slice(i * CHUNK_SIZE_BYTES, (i + 1) * CHUNK_SIZE_BYTES);
    const formData = new FormData();
    formData.append("chunk", chunk, String(i));
    formData.append("uploadId", uploadId);
    formData.append("chunkIndex", String(i));

    const res = await fetch(`/api/deals/${dealId}/documents/upload-chunk`, { method: "POST", body: formData });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      throw new Error(data.error ?? `Failed to upload part ${i + 1}/${totalChunks} of ${file.name}`);
    }
  }

  const res = await fetch(`/api/deals/${dealId}/documents/finish-chunked-upload`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      uploadId,
      totalChunks,
      filename: file.name,
      mimeType: file.type,
      document_type: opts.documentType || undefined,
      development_stage: opts.developmentStage || undefined,
    }),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error ?? `Failed to process ${file.name}`);
  }
  return data as UploadResult;
}

/** Picks the small- or large-file path by size and uploads one file to a deal, indexing + extracting attributes. */
export async function uploadDocumentToDeal(dealId: string, file: File, opts: UploadOptions = {}): Promise<UploadResult> {
  if (file.size > MAX_UPLOAD_BYTES) {
    throw new Error(`${file.name} is too large (${(file.size / 1024 / 1024).toFixed(1)}MB) — the upload limit is 50MB.`);
  }
  return file.size > SERVER_UPLOAD_LIMIT_BYTES ? uploadLargeFile(dealId, file, opts) : uploadSmallFile(dealId, file, opts);
}

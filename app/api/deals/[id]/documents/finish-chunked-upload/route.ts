import { NextRequest, NextResponse } from "next/server";
import { get, del } from "@vercel/blob";
import { query } from "@/lib/db";
import { requireDealAccess } from "@/lib/dealAccess";
import { processUploadedDocument } from "@/lib/documents";
import { recordAuditLog } from "@/lib/auditLog";

// Same reasoning as documents/route.ts's POST — embedding + attribute
// extraction can run long on a real document.
export const maxDuration = 300;

interface Deal {
  asset_class: string;
}

// Second half of the chunked large-file path (see upload-chunk/route.ts):
// fetches every chunk back (each written by a plain server-side put(), no
// client SDK involved), concatenates them, and runs the result through the
// same extraction pipeline the direct-POST path uses.
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id: dealId } = await params;

  const access = await requireDealAccess(dealId);
  if (!access.ok) return access.response;

  const [deal] = await query<Deal>(`select asset_class from deals where id = $1`, [dealId]);
  if (!deal) {
    return NextResponse.json({ error: "deal not found" }, { status: 404 });
  }

  const body = await req.json();
  const { uploadId, totalChunks, filename, mimeType, document_type, development_stage } = body;
  if (!uploadId || !totalChunks || !filename || !mimeType) {
    return NextResponse.json({ error: "uploadId, totalChunks, filename, and mimeType are required" }, { status: 400 });
  }

  const chunkPathnames: string[] = [];
  for (let i = 0; i < totalChunks; i++) {
    chunkPathnames.push(`deals/${dealId}/_chunks/${uploadId}/${i}`);
  }

  try {
    const buffers: Buffer[] = [];
    for (const pathname of chunkPathnames) {
      const result = await get(pathname, { access: "private" });
      if (!result || result.statusCode !== 200) {
        throw new Error("A piece of the upload is missing — please try uploading again.");
      }
      buffers.push(Buffer.from(await new Response(result.stream).arrayBuffer()));
    }
    const buffer = Buffer.concat(buffers);

    const processed = await processUploadedDocument({
      dealId,
      assetClass: deal.asset_class,
      buffer,
      pathname: `deals/${dealId}/${uploadId}-${filename}`,
      filename,
      mimeType,
      documentType: document_type ?? null,
      developmentStage: development_stage ?? null,
    });

    await recordAuditLog(access.user, {
      dealId,
      action: "document.uploaded",
      details: { filename, attributesAdded: processed.attributesAdded },
    });

    return NextResponse.json(processed, { status: 201 });
  } catch (error) {
    console.error("finish-chunked-upload failed:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to process the uploaded document." },
      { status: 500 }
    );
  } finally {
    // Best-effort cleanup of the temporary per-chunk blobs — not the
    // document itself, just the scratch pieces used to reassemble it.
    await del(chunkPathnames).catch(() => {});
  }
}

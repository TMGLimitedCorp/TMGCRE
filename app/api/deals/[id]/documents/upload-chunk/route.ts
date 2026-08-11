import { NextRequest, NextResponse } from "next/server";
import { put } from "@vercel/blob";
import { requireDealAccess } from "@/lib/dealAccess";

// Without this, a ~4MB put() sometimes doesn't finish inside Vercel's
// Hobby-plan default function duration, which drops the connection before
// the blob write completes — the request fails silently (no clean error
// response, the client just sees a network failure) and the chunk never
// actually lands, so finish-chunked-upload later reports it missing.
// Same class of issue documents/route.ts's maxDuration comment describes.
export const maxDuration = 60;

// Large-file path, one piece: a file over Vercel's ~4.5MB serverless
// request-body ceiling can't go through documents/route.ts's single POST.
// The browser slices it into chunks well under that ceiling and PUTs each
// one here; finish-chunked-upload/route.ts reassembles them once all have
// landed. This deliberately does NOT use @vercel/blob/client's upload()/
// handleUpload() token-exchange flow — that was tried twice (see README)
// and failed both times with different SDK-internal fetch errors. This
// only ever calls the plain server-side put(), the same call the small-
// file path already uses successfully.
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id: dealId } = await params;

  const access = await requireDealAccess(dealId);
  if (!access.ok) return access.response;

  const formData = await req.formData();
  const chunk = formData.get("chunk");
  const uploadId = formData.get("uploadId")?.toString();
  const chunkIndex = formData.get("chunkIndex")?.toString();

  if (!(chunk instanceof File) || !uploadId || chunkIndex === undefined) {
    return NextResponse.json({ error: "chunk, uploadId, and chunkIndex are required" }, { status: 400 });
  }

  try {
    const buffer = Buffer.from(await chunk.arrayBuffer());
    await put(`deals/${dealId}/_chunks/${uploadId}/${chunkIndex}`, buffer, {
      access: "private",
      addRandomSuffix: false,
      allowOverwrite: true,
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("upload-chunk failed:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to upload this piece of the file." },
      { status: 500 }
    );
  }
}

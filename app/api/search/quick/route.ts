import { NextRequest, NextResponse } from "next/server";
import { searchPortfolio } from "@/lib/portfolioSearch";
import { getCurrentUser } from "@/lib/session";

// Backs the ⌘K palette's "ask across portfolio" answer -- same retrieval as
// /search, just a small topK and JSON instead of a full page, and only
// called on explicit submit (Shift+Enter in the palette), never per
// keystroke: this hits the embeddings API, which per-keystroke would be
// both slow and needlessly expensive.
export async function GET(req: NextRequest) {
  const currentUser = await getCurrentUser();
  if (!currentUser) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const q = req.nextUrl.searchParams.get("q")?.trim() ?? "";
  if (!q) return NextResponse.json({ results: [] });

  try {
    const results = await searchPortfolio(q, currentUser.role === "admin" ? null : currentUser.id, 5);
    return NextResponse.json({ results });
  } catch {
    return NextResponse.json({ error: "Search is unavailable right now." }, { status: 503 });
  }
}

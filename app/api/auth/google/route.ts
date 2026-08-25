import { NextRequest, NextResponse } from "next/server";
import { googleAuthConfigured, googleAuthorizeUrl } from "@/lib/googleAuth";

const STATE_COOKIE = "google_oauth_state";
const NEXT_COOKIE = "google_oauth_next";

export async function GET(req: NextRequest) {
  if (!googleAuthConfigured()) {
    return NextResponse.json({ error: "Google sign-in is not configured" }, { status: 503 });
  }

  const next = req.nextUrl.searchParams.get("next") || "/";
  const state = crypto.randomUUID();

  const res = NextResponse.redirect(googleAuthorizeUrl(req, state));
  res.cookies.set(STATE_COOKIE, state, {
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    path: "/",
    maxAge: 600,
  });
  res.cookies.set(NEXT_COOKIE, next, {
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    path: "/",
    maxAge: 600,
  });
  return res;
}

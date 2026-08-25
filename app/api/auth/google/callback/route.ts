import { NextRequest, NextResponse } from "next/server";
import { query } from "@/lib/db";
import { createSessionToken, SESSION_COOKIE, SESSION_DURATION_SECONDS } from "@/lib/auth";
import { exchangeCodeForProfile } from "@/lib/googleAuth";

const STATE_COOKIE = "google_oauth_state";
const NEXT_COOKIE = "google_oauth_next";

interface UserRow {
  id: string;
  email: string;
  name: string;
  role: "admin" | "analyst";
}

function loginError(req: NextRequest, reason: string) {
  const url = new URL("/login", req.url);
  url.searchParams.set("error", reason);
  const res = NextResponse.redirect(url);
  res.cookies.delete(STATE_COOKIE);
  res.cookies.delete(NEXT_COOKIE);
  return res;
}

export async function GET(req: NextRequest) {
  const code = req.nextUrl.searchParams.get("code");
  const state = req.nextUrl.searchParams.get("state");
  const savedState = req.cookies.get(STATE_COOKIE)?.value;
  const next = req.cookies.get(NEXT_COOKIE)?.value || "/";

  if (!code || !state || !savedState || state !== savedState) {
    return loginError(req, "state_mismatch");
  }

  let profile;
  try {
    profile = await exchangeCodeForProfile(req, code);
  } catch (error) {
    console.error("Google OAuth exchange failed", error);
    return loginError(req, "google_error");
  }

  if (!profile.email_verified) {
    return loginError(req, "email_not_verified");
  }

  // query(), not queryOrThrow — same reasoning as the password login
  // action: an unauthenticated request must not be able to distinguish
  // "no account for this email" from "database unreachable".
  const [user] = await query<UserRow>(`select id, email, name, role from users where email = $1`, [
    profile.email,
  ]);

  if (!user) {
    return loginError(req, "no_account");
  }

  const token = await createSessionToken({ id: user.id, email: user.email, name: user.name, role: user.role });

  const res = NextResponse.redirect(new URL(next, req.url));
  res.cookies.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_DURATION_SECONDS,
  });
  res.cookies.delete(STATE_COOKIE);
  res.cookies.delete(NEXT_COOKIE);
  return res;
}

// Extends Playwright's test with a `page` that's already logged in.
//
// Login is Google-only now (see app/api/auth/google) — there's no password
// form left to drive, and scripting a real Google OAuth consent flow in a
// headless test isn't practical. Instead this mints a session token exactly
// the way the app itself does (lib/auth.ts's createSessionToken) for a real
// row in `users`, and sets it as a cookie before the first navigation.
//
// Requires E2E_TEST_EMAIL for an existing account (create one via the
// app's /admin/users page — the account doesn't need a working Google
// login for this, since the test bypasses the OAuth flow entirely) plus
// AUTH_SECRET and DATABASE_URL in the environment running the tests,
// matching whatever the target deployment (E2E_BASE_URL) actually uses.
import { test as base, expect } from "@playwright/test";
import { query } from "../lib/db";
import { createSessionToken, SESSION_COOKIE, SESSION_DURATION_SECONDS, type UserRole } from "../lib/auth";

export const test = base.extend({
  page: async ({ page, baseURL }, use) => {
    const email = process.env.E2E_TEST_EMAIL;
    if (!email) {
      throw new Error("E2E_TEST_EMAIL must be set (a real users.email) to run authenticated E2E tests.");
    }

    const [user] = await query<{ id: string; name: string; role: UserRole }>(
      `select id, name, role from users where email = $1`,
      [email.toLowerCase()]
    );
    if (!user) {
      throw new Error(`No user found for E2E_TEST_EMAIL=${email}. Create one under /admin/users first.`);
    }

    const token = await createSessionToken({ id: user.id, email: email.toLowerCase(), name: user.name, role: user.role });
    const url = new URL(baseURL ?? "https://tmgcre.vercel.app");
    await page.context().addCookies([
      {
        name: SESSION_COOKIE,
        value: token,
        domain: url.hostname,
        path: "/",
        httpOnly: true,
        secure: true,
        sameSite: "Lax",
        expires: Math.floor(Date.now() / 1000) + SESSION_DURATION_SECONDS,
      },
    ]);

    await page.goto("/");
    await use(page);
  },
});

export { expect };

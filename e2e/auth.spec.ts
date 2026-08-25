import { test, expect } from "@playwright/test";

test.describe("authentication", () => {
  test("redirects an unauthenticated request to login", async ({ page }) => {
    await page.goto("/");
    await page.waitForURL(/\/login/);
    await expect(page.locator("h1")).toHaveText("Deal Tracker");
  });

  test("login page offers Google sign-in, pointed at the real OAuth start route", async ({ page }) => {
    await page.goto("/login");
    const googleLink = page.getByRole("link", { name: "Sign in with Google" });
    await expect(googleLink).toBeVisible();
    await expect(googleLink).toHaveAttribute("href", /^\/api\/auth\/google/);
  });

  test("shows a clear message when Google auth reports no matching account", async ({ page }) => {
    await page.goto("/login?error=no_account");
    await expect(page.getByText(/No Deal Tracker account exists/)).toBeVisible();
  });

  test("unauthenticated API requests get 401, not a silent empty result", async ({ request }) => {
    const res = await request.get("/api/deals");
    expect(res.status()).toBe(401);
  });
});

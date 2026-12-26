import { expect, test } from "@playwright/test";

test("new student registers, reaches profile, survives refresh, navigates to dashboard, logs out, and logs back in via same-origin proxy", async ({
  page,
}) => {
  const apiRequests = [];
  page.on("request", (req) => {
    const url = new URL(req.url());
    if (url.pathname.startsWith("/api/v1")) {
      apiRequests.push(url.origin);
    }
  });

  const uniqueSuffix = Date.now();
  const student = {
    name: "E2E Registered Student",
    username: `e2e_reg_${uniqueSuffix}`,
    email: `e2e_reg_${uniqueSuffix}@svit.edu.in`,
    password: "Password123!",
  };

  await page.goto("/register");
  await page.getByLabel(/full name/i).fill(student.name);
  await page.getByLabel(/username/i).fill(student.username);
  await page.getByLabel(/email address/i).fill(student.email);
  await page.getByLabel(/^password/i).fill(student.password);
  await page.getByLabel(/confirm password/i).fill(student.password);

  await page.getByRole("button", { name: /create account/i }).click();

  // Redirects directly to /student/profile and stays authenticated
  await page.waitForURL((url) => url.pathname === "/student/profile");
  await expect(page.getByRole("heading", { name: /my profile/i })).toBeVisible();

  // Refreshing the browser preserves the httpOnly cookie session
  await page.reload();
  await page.waitForURL((url) => url.pathname === "/student/profile");
  await expect(page.getByRole("heading", { name: /my profile/i })).toBeVisible();

  // Navigating to student dashboard succeeds
  await page.goto("/student");
  await page.waitForURL((url) => url.pathname === "/student");
  await expect(page.getByRole("heading", { name: /hi, e2e/i })).toBeVisible();

  // Logout clears the session and redirects to /login
  await page.getByRole("button", { name: /sign out|logout/i }).click();
  await page.waitForURL((url) => url.pathname === "/login");

  // Re-authenticating with the newly registered credentials succeeds
  await page.getByLabel(/username or email/i).fill(student.email);
  await page.getByLabel(/password/i).fill(student.password);
  await page.getByRole("button", { name: /sign in/i }).click();

  await page.waitForURL((url) => url.pathname === "/student");
  await expect(page.getByRole("heading", { name: /hi, e2e/i })).toBeVisible();

  // Refreshing after login preserves the authenticated session
  await page.reload();
  await page.waitForURL((url) => url.pathname === "/student");
  await expect(page.getByRole("heading", { name: /hi, e2e/i })).toBeVisible();

  // Every browser-facing API request must target the frontend origin
  expect(apiRequests.length).toBeGreaterThan(0);
  for (const origin of apiRequests) {
    expect(origin).toBe("http://127.0.0.1:5173");
  }
});

test("security and admin authentication work through the same-origin proxy", async ({
  browser,
}) => {
  const securityContext = await browser.newContext();
  const securityPage = await securityContext.newPage();

  await securityPage.goto("/login");
  await securityPage.getByLabel(/username or email/i).fill("security@e2e.local");
  await securityPage.getByLabel(/password/i).fill("Security123!");
  await securityPage.getByRole("button", { name: /sign in/i }).click();

  await securityPage.waitForURL((url) => url.pathname === "/security");
  await securityPage.reload();
  await securityPage.waitForURL((url) => url.pathname === "/security");
  await securityContext.close();

  const adminContext = await browser.newContext();
  const adminPage = await adminContext.newPage();

  await adminPage.goto("/login");
  await adminPage.getByLabel(/username or email/i).fill("admin@e2e.local");
  await adminPage.getByLabel(/password/i).fill("Admin123!");
  await adminPage.getByRole("button", { name: /sign in/i }).click();

  await adminPage.waitForURL((url) => url.pathname === "/admin");
  await adminPage.reload();
  await adminPage.waitForURL((url) => url.pathname === "/admin");
  await adminContext.close();
});

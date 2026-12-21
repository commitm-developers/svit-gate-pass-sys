import { expect, test } from "@playwright/test";

test("new student registers, reaches profile, survives refresh, navigates to dashboard, logs out, and logs back in", async ({
  page,
}) => {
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
  await expect(page.getByText(/student dashboard/i)).toBeVisible();

  // Logout clears the session and redirects to /login
  await page.getByRole("button", { name: /sign out|logout/i }).click();
  await page.waitForURL((url) => url.pathname === "/login");

  // Re-authenticating with the newly registered credentials succeeds
  await page.getByLabel(/username or email/i).fill(student.email);
  await page.getByLabel(/password/i).fill(student.password);
  await page.getByRole("button", { name: /sign in/i }).click();

  await page.waitForURL((url) => url.pathname === "/student");
  await expect(page.getByText(/student dashboard/i)).toBeVisible();
});

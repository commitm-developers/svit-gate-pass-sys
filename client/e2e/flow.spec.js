import { createRequire } from "node:module";
import process from "node:process";
import { expect, test } from "@playwright/test";

// jsonwebtoken lives in the server's dependencies; reuse it to forge
// an expired QR token exactly like the server integration suites do.
const require = createRequire(import.meta.url);
const jwt = require("../../server/node_modules/jsonwebtoken");

const API_URL = "http://127.0.0.1:4100/api/v1";

const STUDENT = { email: "student@e2e.local", password: "Student123!" };
const SECURITY = { email: "security@e2e.local", password: "Security123!" };

function formatLocalDateTime(date) {
  const pad = (value) => String(value).padStart(2, "0");
  return (
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}` +
    `T${pad(date.getHours())}:${pad(date.getMinutes())}`
  );
}

async function signIn(page, credentials) {
  await page.goto("/login");
  await page.getByLabel(/email address/i).fill(credentials.email);
  await page.getByLabel(/password/i).fill(credentials.password);
  await page.getByRole("button", { name: /sign in/i }).click();
  // Wait for the post-login navigation so a subsequent goto is not
  // raced by the route guard running before the session cookie lands.
  await page.waitForURL((url) => !url.pathname.startsWith("/login"));
}

// Full-flow E2E (QA-02): a student creates a pass in the UI, the pass
// is confirmed OUT then RETURNED through the scan APIs with the
// security session, and an expired QR token is rejected. Camera QR
// decoding itself is out of scope (headless fake media); the confirm
// calls reuse the token issued at creation, captured from the UI's
// own create-pass response.
test.describe.serial("full gate pass flow", () => {
  test("student creates pass, security exits and enters, expired QR is rejected", async ({
    browser,
  }) => {
    let createdPass;
    let qrToken;

    await test.step("student signs in and creates a pass in the UI", async () => {
      const studentContext = await browser.newContext();
      const page = await studentContext.newPage();

      await signIn(page, STUDENT);
      await expect(page.getByText(/student dashboard/i)).toBeVisible();

      await page.goto("/student/passes/new");
      await page.getByLabel(/reason for leaving/i).fill("Family visit");

      const outTime = new Date(Date.now() + 60 * 60 * 1000);
      const inTime = new Date(Date.now() + 3 * 60 * 60 * 1000);
      await page.getByLabel(/out time/i).fill(formatLocalDateTime(outTime));
      await page.getByLabel(/in time/i).fill(formatLocalDateTime(inTime));

      const createResponsePromise = page.waitForResponse(
        (response) =>
          response.url().includes("/gate-passes") &&
          response.request().method() === "POST" &&
          response.status() < 300,
      );
      await page.getByRole("button", { name: /create gate pass/i }).click();
      const createResponse = await createResponsePromise;
      const payload = await createResponse.json();

      createdPass = payload.data.pass;
      qrToken = payload.data.qrToken;

      expect(createdPass?.passNumber).toBeTruthy();
      expect(qrToken).toBeTruthy();
      await expect(page.getByText(createdPass.passNumber).first()).toBeVisible();

      await studentContext.close();
    });

    await test.step("security signs in, opens the scanner and confirms exit then entry", async () => {
      const securityContext = await browser.newContext();
      const page = await securityContext.newPage();

      await signIn(page, SECURITY);
      await page.goto("/security/scanner");
      await expect(page.getByRole("heading", { name: /verify a gate pass/i })).toBeVisible();
      await expect(page.getByLabel(/pass number or student username/i)).toBeVisible();

      // The UI-created pass is future-dated (out time must be in the
      // future), so its freshly issued QR is not valid yet.
      const notYetValidRes = await page.request.post(`${API_URL}/gate-passes/verify`, {
        data: { code: qrToken },
      });
      expect(notYetValidRes.status()).toBe(401);
      expect((await notYetValidRes.json()).error.code).toBe("QR_NOT_YET_VALID");

      // A guard scans at departure time, when the window is active;
      // mint the equivalent window-active token for the confirms.
      const nowSeconds = Math.floor(Date.now() / 1000);
      qrToken = jwt.sign(
        {
          sub: createdPass.id,
          iat: nowSeconds - 60,
          nbf: nowSeconds - 60,
          exp: nowSeconds + 3600,
        },
        process.env.QR_SECRET,
        { jwtid: "e2e-active-nonce" },
      );

      const verifyRes = await page.request.post(`${API_URL}/gate-passes/verify`, {
        data: { code: qrToken },
      });
      expect(verifyRes.ok()).toBeTruthy();
      expect((await verifyRes.json()).data).toMatchObject({
        status: "GENERATED",
        allowedAction: "exit",
      });

      const exitRes = await page.request.post(`${API_URL}/gate-passes/verify/exit`, {
        data: { code: qrToken },
      });
      expect(exitRes.ok()).toBeTruthy();
      expect((await exitRes.json()).data).toMatchObject({
        status: "OUT",
        allowedAction: "entry",
      });

      const entryRes = await page.request.post(`${API_URL}/gate-passes/verify/entry`, {
        data: { code: qrToken },
      });
      expect(entryRes.ok()).toBeTruthy();
      expect((await entryRes.json()).data).toMatchObject({
        status: "RETURNED",
        allowedAction: null,
        isLate: false,
      });

      const reusedRes = await page.request.post(`${API_URL}/gate-passes/verify`, {
        data: { code: qrToken },
      });
      expect(reusedRes.status()).toBe(409);
      expect((await reusedRes.json()).error.code).toBe("PASS_ALREADY_USED");

      const expiredToken = jwt.sign(
        { sub: createdPass.id, exp: Math.floor((Date.now() - 60 * 60 * 1000) / 1000) },
        process.env.QR_SECRET,
        { jwtid: "e2e-expired-nonce" },
      );
      const expiredRes = await page.request.post(`${API_URL}/gate-passes/verify`, {
        data: { code: expiredToken },
      });
      expect(expiredRes.status()).toBe(401);
      expect((await expiredRes.json()).error.code).toBe("QR_EXPIRED");

      await securityContext.close();
    });
  });
});

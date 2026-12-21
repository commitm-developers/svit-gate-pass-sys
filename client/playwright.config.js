import { defineConfig, devices } from "@playwright/test";

// Secrets/env for the E2E API launcher (see server/e2e/launch-api.mjs).
// Values are test-only constants, never real secrets.
process.env.NODE_ENV = "test";
process.env.MONGODB_URI = "mongodb://127.0.0.1:27017/svit-e2e";
process.env.JWT_SECRET = "e2e-jwt-secret-for-playwright-only!!";
process.env.QR_SECRET = "e2e-qr-secret-for-playwright-only!!";

const API_URL = "http://127.0.0.1:4100/api/v1";
const API_ORIGIN = "http://127.0.0.1:4100";
const CLIENT_URL = "http://127.0.0.1:5173";

export default defineConfig({
  testDir: "./e2e",
  timeout: 120_000,
  expect: { timeout: 15_000 },
  workers: 1,
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL: CLIENT_URL,
    screenshot: "only-on-failure",
    trace: "retain-on-failure",
  },
  projects: [
    {
      name: "chromium",
      use: {
        ...devices["Desktop Chrome"],
        launchOptions: {
          ...(process.env.PLAYWRIGHT_EXECUTABLE_PATH
            ? { executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH }
            : {}),
          args: [
            "--use-fake-device-for-media-stream",
            "--use-fake-ui-for-media-stream",
            "--test-third-party-cookie-phaseout",
          ],
        },
      },
    },
  ],
  webServer: [
    {
      command: "node e2e/launch-api.mjs",
      cwd: "../server",
      url: `${API_URL}/health`,
      reuseExistingServer: !process.env.CI,
      timeout: 180_000,
    },
    {
      command: "npm run dev -- --host 127.0.0.1 --port 5173",
      cwd: ".",
      url: CLIENT_URL,
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
      env: {
        VITE_API_URL: "/api/v1",
        API_PROXY_TARGET: API_ORIGIN,
      },
    },
  ],
});

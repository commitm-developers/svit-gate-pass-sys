import { describe, it, expect, vi } from "vitest";
import { resolveSmokeConfig, runSmokeChecks } from "../../../scripts/smoke-test.mjs";

describe("resolveSmokeConfig", () => {
  it("defaults to local dev URLs", () => {
    expect(resolveSmokeConfig({})).toEqual({
      apiUrl: "http://127.0.0.1:5000/api/v1",
      webUrl: "http://127.0.0.1:5173",
    });
  });

  it("uses env overrides and trims trailing slashes", () => {
    expect(
      resolveSmokeConfig({
        SMOKE_API_URL: "https://api.example.com/api/v1/",
        SMOKE_WEB_URL: "https://app.example.com/",
      }),
    ).toEqual({
      apiUrl: "https://api.example.com/api/v1",
      webUrl: "https://app.example.com",
    });
  });

  it("rejects non-http(s) URLs", () => {
    expect(() => resolveSmokeConfig({ SMOKE_API_URL: "ftp://x" })).toThrow(/http\(s\)/);
  });
});

function stubFetch(responses) {
  return vi.fn(async (url) => {
    const entry = responses.get(url);
    if (!entry) throw new Error(`unexpected fetch: ${url}`);
    return {
      status: entry.status,
      json: async () => entry.body,
      text: async () => entry.text || "",
    };
  });
}

describe("runSmokeChecks", () => {
  const config = {
    apiUrl: "https://api.example.com/api/v1",
    webUrl: "https://app.example.com",
  };

  it("passes all checks against a healthy deployment shape", async () => {
    const fetchImpl = stubFetch(
      new Map([
        [
          "https://api.example.com/api/v1/health",
          { status: 200, body: { status: "ok", database: "connected" } },
        ],
        ["https://api.example.com/api/v1/gate-passes", { status: 401, body: {} }],
        [
          "https://app.example.com",
          {
            status: 200,
            text: "<html><head><title>SVIT Gate Pass</title></head><body></body></html>",
          },
        ],
      ]),
    );

    const checks = await runSmokeChecks({ ...config, fetchImpl });

    expect(checks).toHaveLength(3);
    expect(checks.every((check) => check.ok)).toBe(true);
  });

  it("reports failures per check instead of throwing", async () => {
    const fetchImpl = stubFetch(
      new Map([
        [
          "https://api.example.com/api/v1/health",
          { status: 200, body: { status: "unavailable", database: "disconnected" } },
        ],
        ["https://api.example.com/api/v1/gate-passes", { status: 200, body: {} }],
        ["https://app.example.com", { status: 500, text: "oops" }],
      ]),
    );

    const checks = await runSmokeChecks({ ...config, fetchImpl });

    expect(checks.every((check) => !check.ok)).toBe(true);
    expect(checks[0].detail).toMatch(/database=disconnected/);
    expect(checks[1].detail).toMatch(/expected 401/);
    expect(checks[2].detail).toMatch(/500/);
  });
});

import { describe, it, expect } from "vitest";
import {
  normalizeBaseUrl,
  verifyHealthResponse,
  runSmokeTest,
} from "../../../scripts/smoke-test.mjs";

describe("normalizeBaseUrl", () => {
  it("accepts https URLs and strips trailing slashes", () => {
    expect(normalizeBaseUrl("https://api.example.com/")).toBe("https://api.example.com");
  });

  it("allows http for localhost but rejects http for remote hosts", () => {
    expect(normalizeBaseUrl("http://localhost:5000/")).toBe("http://localhost:5000");
    expect(() => normalizeBaseUrl("http://api.example.com")).toThrow(/https/);
  });

  it("rejects missing or invalid URLs", () => {
    expect(() => normalizeBaseUrl("")).toThrow(/required/);
    expect(() => normalizeBaseUrl("not-a-url")).toThrow(/Invalid URL/);
  });
});

describe("verifyHealthResponse", () => {
  it("passes when status is 200 and database is connected", () => {
    expect(() => verifyHealthResponse(200, { status: "ok", database: "connected" })).not.toThrow();
  });

  it("throws when status is not 200 or database is disconnected", () => {
    expect(() => verifyHealthResponse(503, { status: "unavailable" })).toThrow(/503/);
    expect(() => verifyHealthResponse(200, { status: "ok", database: "disconnected" })).toThrow(
      /Unexpected health payload/,
    );
  });
});

describe("runSmokeTest", () => {
  it("verifies API health, web root, and CORS preflight", async () => {
    const calls = [];
    const fakeFetch = async (url, options = {}) => {
      calls.push({ url, method: options.method || "GET" });
      if (url === "https://api.example.com/api/v1/health" && options.method === "OPTIONS") {
        return {
          status: 204,
          headers: new Headers({
            "access-control-allow-origin": "https://web.pages.dev",
            "access-control-allow-credentials": "true",
          }),
        };
      }
      if (url === "https://api.example.com/api/v1/health") {
        return {
          status: 200,
          json: async () => ({ status: "ok", database: "connected" }),
        };
      }
      return { ok: true, status: 200 };
    };

    const results = await runSmokeTest({
      apiUrl: "https://api.example.com/",
      webUrl: "https://web.pages.dev/",
      fetchFn: fakeFetch,
    });

    expect(results).toHaveLength(3);
    expect(calls).toEqual([
      { url: "https://api.example.com/api/v1/health", method: "GET" },
      { url: "https://web.pages.dev", method: "GET" },
      { url: "https://api.example.com/api/v1/health", method: "OPTIONS" },
    ]);
  });

  it("fails when CORS headers do not allow the web origin", async () => {
    const fakeFetch = async (url, options = {}) => {
      if (options.method === "OPTIONS") {
        return { status: 204, headers: new Headers() };
      }
      if (url.endsWith("/api/v1/health")) {
        return {
          status: 200,
          json: async () => ({ status: "ok", database: "connected" }),
        };
      }
      return { ok: true, status: 200 };
    };

    await expect(
      runSmokeTest({
        apiUrl: "https://api.example.com",
        webUrl: "https://web.pages.dev",
        fetchFn: fakeFetch,
      }),
    ).rejects.toThrow(/CORS check failed/);
  });
});

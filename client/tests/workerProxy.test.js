// @vitest-environment node
import { describe, it, expect, vi } from "vitest";
import {
  extractAuthCookieHeader,
  handleProxyRequest,
  isApiPath,
  resolveTrustedUpstreamOrigin,
  sanitizeSetCookieHeader,
} from "../worker/proxy.js";

const PROD_ENV = {
  API_UPSTREAM_ORIGIN: "https://sgps.onrender.com",
  ASSETS: {
    fetch: vi.fn(
      async (req) => new Response(`asset:${new URL(req.url).pathname}`, { status: 200 }),
    ),
  },
};

function createMockFetch(responder) {
  return vi.fn(async (url, init) => responder(url, init));
}

describe("Cloudflare Worker API reverse proxy", () => {
  it("matches /api/v1 and /api/v1/* routes only", () => {
    expect(isApiPath("/api/v1")).toBe(true);
    expect(isApiPath("/api/v1/auth/login")).toBe(true);
    expect(isApiPath("/api/v10/auth/login")).toBe(false);
    expect(isApiPath("/login")).toBe(false);
    expect(isApiPath("/student/profile")).toBe(false);
  });

  it("delegates non-API routes and SPA routes to static ASSETS", async () => {
    const assetsFetch = vi.fn(async () => new Response("<html>SPA</html>", { status: 200 }));
    const env = { ...PROD_ENV, ASSETS: { fetch: assetsFetch } };

    for (const path of [
      "/",
      "/login",
      "/register",
      "/student",
      "/student/profile",
      "/admin",
      "/security",
    ]) {
      const req = new Request(`https://sgps.commitmdevelopers.workers.dev${path}`);
      const res = await handleProxyRequest(req, env);
      expect(res.status).toBe(200);
      expect(await res.text()).toBe("<html>SPA</html>");
    }

    expect(assetsFetch).toHaveBeenCalledTimes(7);
  });

  it("forwards GET requests with query parameters and enforces no-store cache headers", async () => {
    const fetchImpl = createMockFetch(
      async () =>
        new Response(JSON.stringify({ success: true, data: { passes: [] } }), {
          status: 200,
          headers: {
            "Content-Type": "application/json",
            "Cache-Control": "public, max-age=3600",
          },
        }),
    );

    const req = new Request(
      "https://sgps.commitmdevelopers.workers.dev/api/v1/gate-passes?page=2&status=OUT",
      {
        method: "GET",
        headers: {
          Cookie: "other=ignored; token=jwt-secret-value; tracking=abc",
          "CF-Connecting-IP": "1.2.3.4",
          "X-Forwarded-For": "9.9.9.9",
          "X-Real-IP": "9.9.9.9",
          Origin: "https://sgps.commitmdevelopers.workers.dev",
        },
      },
    );

    const res = await handleProxyRequest(req, PROD_ENV, { fetchImpl });
    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toBe("no-store, no-cache, must-revalidate, private");
    expect(res.headers.get("Pragma")).toBe("no-cache");
    expect(res.headers.get("Expires")).toBe("0");

    const [calledUrl, init] = fetchImpl.mock.calls[0];
    expect(calledUrl).toBe("https://sgps.onrender.com/api/v1/gate-passes?page=2&status=OUT");
    expect(init.method).toBe("GET");
    expect(init.body).toBeUndefined();
    expect(init.redirect).toBe("manual");

    const forwardedHeaders = new Headers(init.headers);
    expect(forwardedHeaders.get("Cookie")).toBe("token=jwt-secret-value");
    expect(forwardedHeaders.get("Origin")).toBe("https://sgps.commitmdevelopers.workers.dev");
    expect(forwardedHeaders.get("CF-Connecting-IP")).toBeNull();
    expect(forwardedHeaders.get("X-Forwarded-For")).toBeNull();
    expect(forwardedHeaders.get("X-Real-IP")).toBeNull();
  });

  it("forwards POST, PUT, PATCH, and DELETE methods and bodies", async () => {
    for (const method of ["POST", "PUT", "PATCH", "DELETE"]) {
      const fetchImpl = createMockFetch(async (_url, init) => {
        const bodyText = init.body ? await new Response(init.body).text() : "";
        return new Response(JSON.stringify({ method, bodyText }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      });

      const req = new Request("https://sgps.commitmdevelopers.workers.dev/api/v1/gate-passes/123", {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: "Medical" }),
      });

      const res = await handleProxyRequest(req, PROD_ENV, { fetchImpl });
      const data = await res.json();
      expect(data.method).toBe(method);
      expect(data.bodyText).toBe(JSON.stringify({ reason: "Medical" }));
    }
  });

  it("preserves multipart/form-data uploads and binary bodies", async () => {
    const fetchImpl = createMockFetch(async (_url, init) => {
      const contentType = new Headers(init.headers).get("Content-Type");
      const received = await new Response(init.body).text();
      return new Response(JSON.stringify({ contentType, received }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    });

    const formData = new FormData();
    formData.append("photo", new Blob(["binary-png-bytes"], { type: "image/png" }), "photo.png");

    const req = new Request("https://sgps.commitmdevelopers.workers.dev/api/v1/profile/photo", {
      method: "POST",
      body: formData,
    });

    const res = await handleProxyRequest(req, PROD_ENV, { fetchImpl });
    const data = await res.json();
    expect(data.contentType).toContain("multipart/form-data; boundary=");
    expect(data.received).toContain("binary-png-bytes");
  });

  it("preserves multiple Set-Cookie headers individually and strips Domain for host-only cookies", async () => {
    const upstreamHeaders = new Headers({ "Content-Type": "application/json" });
    upstreamHeaders.append(
      "Set-Cookie",
      "token=abc.def.ghi; Domain=sgps.onrender.com; Path=/; HttpOnly; Secure; SameSite=None; Max-Age=86400",
    );
    upstreamHeaders.append("Set-Cookie", "prefs=dark; Path=/; SameSite=Lax");

    const fetchImpl = createMockFetch(
      async () =>
        new Response(JSON.stringify({ success: true }), { status: 200, headers: upstreamHeaders }),
    );

    const req = new Request("https://sgps.commitmdevelopers.workers.dev/api/v1/auth/login", {
      method: "POST",
      body: JSON.stringify({ identifier: "a@b.com", password: "pw" }),
    });

    const res = await handleProxyRequest(req, PROD_ENV, { fetchImpl });
    const cookies = res.headers.getSetCookie();
    expect(cookies).toHaveLength(2);
    expect(cookies[0]).toBe(
      "token=abc.def.ghi; Path=/; HttpOnly; Secure; SameSite=None; Max-Age=86400",
    );
    expect(cookies[0]).not.toMatch(/Domain=/i);
    expect(cookies[1]).toBe("prefs=dark; Path=/; SameSite=Lax");
  });

  it("preserves logout Set-Cookie clearing headers", async () => {
    const upstreamHeaders = new Headers({ "Content-Type": "application/json" });
    upstreamHeaders.append(
      "Set-Cookie",
      "token=; Path=/; Expires=Thu, 01 Jan 1970 00:00:00 GMT; HttpOnly; Secure; SameSite=None",
    );

    const fetchImpl = createMockFetch(
      async () =>
        new Response(JSON.stringify({ success: true, data: {} }), {
          status: 200,
          headers: upstreamHeaders,
        }),
    );

    const req = new Request("https://sgps.commitmdevelopers.workers.dev/api/v1/auth/logout", {
      method: "POST",
      headers: { Cookie: "token=old-jwt" },
    });

    const res = await handleProxyRequest(req, PROD_ENV, { fetchImpl });
    expect(res.status).toBe(200);
    const cookies = res.headers.getSetCookie();
    expect(cookies).toHaveLength(1);
    expect(cookies[0]).toContain("token=;");
    expect(cookies[0]).toContain("Expires=Thu, 01 Jan 1970 00:00:00 GMT");
  });

  it("returns backend 404 JSON for unknown API endpoints instead of SPA index.html", async () => {
    const fetchImpl = createMockFetch(
      async () =>
        new Response(
          JSON.stringify({
            success: false,
            error: { code: "NOT_FOUND", message: "Route not found" },
          }),
          { status: 404, headers: { "Content-Type": "application/json" } },
        ),
    );

    const req = new Request("https://sgps.commitmdevelopers.workers.dev/api/v1/does-not-exist");
    const res = await handleProxyRequest(req, PROD_ENV, { fetchImpl });
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({
      success: false,
      error: { code: "NOT_FOUND", message: "Route not found" },
    });
  });

  it("returns 502 JSON when upstream is unreachable and 504 JSON on timeout", async () => {
    const failingFetch = createMockFetch(async () => {
      throw new TypeError("fetch failed");
    });

    const req = new Request("https://sgps.commitmdevelopers.workers.dev/api/v1/health");
    const res502 = await handleProxyRequest(req, PROD_ENV, { fetchImpl: failingFetch });
    expect(res502.status).toBe(502);
    expect((await res502.json()).error.code).toBe("UPSTREAM_UNAVAILABLE");

    const timeoutFetch = createMockFetch(async () => {
      const err = new Error("Aborted");
      err.name = "AbortError";
      throw err;
    });
    const res504 = await handleProxyRequest(req, PROD_ENV, { fetchImpl: timeoutFetch });
    expect(res504.status).toBe(504);
    expect((await res504.json()).error.code).toBe("UPSTREAM_TIMEOUT");
  });

  it("rejects untrusted or non-HTTPS upstreams in production", async () => {
    const untrustedEnvs = [
      {},
      { API_UPSTREAM_ORIGIN: "" },
      { API_UPSTREAM_ORIGIN: "http://sgps.onrender.com" },
      { API_UPSTREAM_ORIGIN: "http://localhost:5000" },
      { API_UPSTREAM_ORIGIN: "https://user:pass@sgps.onrender.com" },
      { API_UPSTREAM_ORIGIN: "https://sgps.onrender.com/api/v1" },
      { API_UPSTREAM_ORIGIN: "http://evil.com", ALLOW_LOCALHOST_HTTP: "true" },
    ];

    const fetchImpl = vi.fn();
    for (const badEnv of untrustedEnvs) {
      expect(resolveTrustedUpstreamOrigin(badEnv)).toBeNull();
      const req = new Request("https://sgps.commitmdevelopers.workers.dev/api/v1/health");
      const res = await handleProxyRequest(req, badEnv, { fetchImpl });
      expect(res.status).toBe(502);
      expect((await res.json()).error.code).toBe("UNTRUSTED_UPSTREAM");
    }

    expect(fetchImpl).not.toHaveBeenCalled();
    expect(
      resolveTrustedUpstreamOrigin({
        API_UPSTREAM_ORIGIN: "http://localhost:5000",
        ALLOW_LOCALHOST_HTTP: "true",
      }),
    ).toBe("http://localhost:5000");
  });

  it("ignores user-supplied Host or query param upstream attempts", async () => {
    const fetchImpl = createMockFetch(async () => new Response("{}", { status: 200 }));
    const req = new Request(
      "https://sgps.commitmdevelopers.workers.dev/api/v1/health?target=https://evil.com",
      { headers: { Host: "evil.com", "X-Forwarded-Host": "evil.com" } },
    );

    await handleProxyRequest(req, PROD_ENV, { fetchImpl });
    const [calledUrl, init] = fetchImpl.mock.calls[0];
    expect(calledUrl).toBe("https://sgps.onrender.com/api/v1/health?target=https://evil.com");
    expect(new Headers(init.headers).get("X-Forwarded-Host")).toBeNull();
  });

  it("extracts only the auth cookie and sanitizes Set-Cookie", () => {
    expect(extractAuthCookieHeader("a=1; token=jwt123; b=2")).toBe("token=jwt123");
    expect(extractAuthCookieHeader("a=1; b=2")).toBeNull();
    expect(sanitizeSetCookieHeader("token=abc; Domain=example.com; Path=/; HttpOnly")).toBe(
      "token=abc; Path=/; HttpOnly",
    );
  });
});

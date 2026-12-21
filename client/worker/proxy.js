export const API_PREFIX = "/api/v1";
export const AUTH_COOKIE_NAME = "token";
export const DEFAULT_UPSTREAM_TIMEOUT_MS = 25_000;

const HOP_BY_HOP_HEADERS = new Set([
  "connection",
  "keep-alive",
  "proxy-authenticate",
  "proxy-authorization",
  "te",
  "trailer",
  "transfer-encoding",
  "upgrade",
  "host",
  "content-length",
]);

const STRIPPED_FORWARDING_HEADERS = new Set([
  "x-forwarded-for",
  "x-forwarded-host",
  "x-forwarded-proto",
  "x-real-ip",
  "forwarded",
  "true-client-ip",
]);

const STRIPPED_RESPONSE_HEADERS = new Set([
  "connection",
  "keep-alive",
  "proxy-authenticate",
  "proxy-authorization",
  "te",
  "trailer",
  "transfer-encoding",
  "upgrade",
  "content-encoding",
  "content-length",
]);

function jsonErrorResponse(status, code, message) {
  return new Response(
    JSON.stringify({
      success: false,
      error: { code, message },
    }),
    {
      status,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "no-store, no-cache, must-revalidate, private",
        Pragma: "no-cache",
        Expires: "0",
      },
    },
  );
}

export function isApiPath(pathname) {
  return pathname === API_PREFIX || pathname.startsWith(`${API_PREFIX}/`);
}

function isLocalhostHostname(hostname) {
  return hostname === "localhost" || hostname === "127.0.0.1";
}

/**
 * Validates and normalizes the fixed server-side upstream origin.
 * Production only permits HTTPS origins; local dev/E2E explicitly opts
 * into HTTP for localhost/127.0.0.1 via ALLOW_LOCALHOST_HTTP="true".
 */
export function resolveTrustedUpstreamOrigin(env) {
  const raw = typeof env?.API_UPSTREAM_ORIGIN === "string" ? env.API_UPSTREAM_ORIGIN.trim() : "";
  if (!raw) {
    return null;
  }

  let parsed;
  try {
    parsed = new URL(raw);
  } catch {
    return null;
  }

  if (parsed.username || parsed.password) {
    return null;
  }

  if (parsed.pathname !== "/" || parsed.search || parsed.hash) {
    return null;
  }

  if (parsed.protocol === "https:") {
    return parsed.origin;
  }

  const allowLocalHttp = env?.ALLOW_LOCALHOST_HTTP === "true";
  if (allowLocalHttp && parsed.protocol === "http:" && isLocalhostHostname(parsed.hostname)) {
    return parsed.origin;
  }

  return null;
}

/**
 * Extracts only the auth cookie from an incoming Cookie header so
 * unrelated browser cookies are never forwarded to the API upstream.
 */
export function extractAuthCookieHeader(cookieHeader, cookieName = AUTH_COOKIE_NAME) {
  if (!cookieHeader || typeof cookieHeader !== "string") {
    return null;
  }

  const prefix = `${cookieName}=`;
  const parts = cookieHeader.split(";");
  for (const part of parts) {
    const trimmed = part.trim();
    if (trimmed.startsWith(prefix)) {
      return trimmed;
    }
  }

  return null;
}

/**
 * Strips any Domain attribute so Set-Cookie remains host-only for the
 * browser-facing frontend origin, while preserving Path, HttpOnly,
 * Secure, SameSite, Max-Age, and Expires.
 */
export function sanitizeSetCookieHeader(setCookieValue) {
  if (!setCookieValue || typeof setCookieValue !== "string") {
    return setCookieValue;
  }

  const segments = setCookieValue.split(";").map((segment) => segment.trim());
  const filtered = segments.filter((segment, index) => {
    if (index === 0) return true;
    return !/^domain=/i.test(segment);
  });

  return filtered.join("; ");
}

function getSetCookieList(headers) {
  if (typeof headers.getSetCookie === "function") {
    return headers.getSetCookie();
  }
  const single = headers.get("set-cookie");
  return single ? [single] : [];
}

function buildUpstreamRequestHeaders(incomingHeaders) {
  const headers = new Headers();

  for (const [rawKey, value] of incomingHeaders.entries()) {
    const key = rawKey.toLowerCase();
    if (
      HOP_BY_HOP_HEADERS.has(key) ||
      STRIPPED_FORWARDING_HEADERS.has(key) ||
      key.startsWith("cf-") ||
      key === "cookie"
    ) {
      continue;
    }
    headers.append(rawKey, value);
  }

  const authCookie = extractAuthCookieHeader(incomingHeaders.get("cookie"));
  if (authCookie) {
    headers.set("Cookie", authCookie);
  }

  return headers;
}

function buildClientResponseHeaders(upstreamHeaders) {
  const headers = new Headers();

  for (const [rawKey, value] of upstreamHeaders.entries()) {
    const key = rawKey.toLowerCase();
    if (STRIPPED_RESPONSE_HEADERS.has(key) || key === "set-cookie") {
      continue;
    }
    headers.append(rawKey, value);
  }

  for (const setCookie of getSetCookieList(upstreamHeaders)) {
    headers.append("Set-Cookie", sanitizeSetCookieHeader(setCookie));
  }

  // Prevent caching of authenticated API responses and student data.
  headers.set("Cache-Control", "no-store, no-cache, must-revalidate, private");
  headers.set("Pragma", "no-cache");
  headers.set("Expires", "0");

  return headers;
}

export async function handleProxyRequest(request, env, options = {}) {
  const requestUrl = new URL(request.url);

  if (!isApiPath(requestUrl.pathname)) {
    if (env?.ASSETS && typeof env.ASSETS.fetch === "function") {
      return env.ASSETS.fetch(request);
    }
    return new Response("Not Found", { status: 404 });
  }

  const upstreamOrigin = resolveTrustedUpstreamOrigin(env);
  if (!upstreamOrigin) {
    return jsonErrorResponse(
      502,
      "UNTRUSTED_UPSTREAM",
      "API proxy upstream is not configured with a trusted origin.",
    );
  }

  const upstreamUrl = new URL(upstreamOrigin);
  upstreamUrl.pathname = requestUrl.pathname;
  upstreamUrl.search = requestUrl.search;

  const fetchImpl = options.fetchImpl ?? fetch;
  const timeoutMs = options.timeoutMs ?? DEFAULT_UPSTREAM_TIMEOUT_MS;
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  const method = request.method.toUpperCase();
  const hasBody = method !== "GET" && method !== "HEAD";

  try {
    const upstreamResponse = await fetchImpl(upstreamUrl.toString(), {
      method,
      headers: buildUpstreamRequestHeaders(request.headers),
      body: hasBody ? request.body : undefined,
      redirect: "manual",
      signal: controller.signal,
    });

    const responseHeaders = buildClientResponseHeaders(upstreamResponse.headers);

    return new Response(upstreamResponse.body, {
      status: upstreamResponse.status,
      statusText: upstreamResponse.statusText,
      headers: responseHeaders,
    });
  } catch (error) {
    if (error?.name === "AbortError") {
      return jsonErrorResponse(
        504,
        "UPSTREAM_TIMEOUT",
        "The API server took too long to respond. Please try again.",
      );
    }

    return jsonErrorResponse(
      502,
      "UPSTREAM_UNAVAILABLE",
      "Unable to reach the API server. Please try again later.",
    );
  } finally {
    clearTimeout(timeoutId);
  }
}

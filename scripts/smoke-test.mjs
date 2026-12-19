import { pathToFileURL } from "node:url";

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1"]);

/**
 * Validates and normalizes a deployment base URL.
 * Requires HTTPS for remote hosts; allows HTTP only for localhost testing.
 */
export function normalizeBaseUrl(rawUrl, { allowHttpLocalhost = true } = {}) {
  if (!rawUrl || typeof rawUrl !== "string") {
    throw new Error("URL is required");
  }

  let parsed;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error(`Invalid URL: ${rawUrl}`);
  }

  const isLocal = LOCAL_HOSTS.has(parsed.hostname);
  if (
    parsed.protocol !== "https:" &&
    !(allowHttpLocalhost && isLocal && parsed.protocol === "http:")
  ) {
    throw new Error(`URL must use https:// (got ${parsed.protocol}) for ${parsed.hostname}`);
  }

  return parsed.origin + parsed.pathname.replace(/\/+$/, "");
}

/**
 * Validates the JSON payload returned by GET /api/v1/health.
 */
export function verifyHealthResponse(status, body) {
  if (status !== 200) {
    throw new Error(`Health check failed with HTTP ${status}`);
  }
  if (!body || body.status !== "ok" || body.database !== "connected") {
    throw new Error(`Unexpected health payload: ${JSON.stringify(body)}`);
  }
}

/**
 * Runs staging smoke checks against the API and optional web frontend.
 */
export async function runSmokeTest({ apiUrl, webUrl, fetchFn = fetch } = {}) {
  const apiBase = normalizeBaseUrl(apiUrl);
  const results = [];

  const healthRes = await fetchFn(`${apiBase}/api/v1/health`);
  const healthBody = await healthRes.json();
  verifyHealthResponse(healthRes.status, healthBody);
  results.push(`API health OK (${apiBase}/api/v1/health)`);

  if (webUrl) {
    const webBase = normalizeBaseUrl(webUrl);
    const webRes = await fetchFn(webBase);
    if (!webRes.ok) {
      throw new Error(`Web frontend returned HTTP ${webRes.status} at ${webBase}`);
    }
    results.push(`Web frontend OK (${webBase})`);

    const corsRes = await fetchFn(`${apiBase}/api/v1/health`, {
      method: "OPTIONS",
      headers: {
        Origin: webBase,
        "Access-Control-Request-Method": "GET",
      },
    });
    const allowOrigin = corsRes.headers.get("access-control-allow-origin");
    const allowCreds = corsRes.headers.get("access-control-allow-credentials");
    if (allowOrigin !== webBase || allowCreds !== "true") {
      throw new Error(
        `CORS check failed for origin ${webBase}: allow-origin=${allowOrigin}, allow-credentials=${allowCreds}`,
      );
    }
    results.push(`CORS preflight OK (${webBase} -> ${apiBase})`);
  }

  return results;
}

function parseCliArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === "--api" && argv[i + 1]) {
      args.apiUrl = argv[++i];
    } else if (argv[i] === "--web" && argv[i + 1]) {
      args.webUrl = argv[++i];
    }
  }
  return args;
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isMain) {
  const cli = parseCliArgs(process.argv.slice(2));
  const apiUrl = cli.apiUrl || process.env.STAGING_API_URL;
  const webUrl = cli.webUrl || process.env.STAGING_WEB_URL;

  runSmokeTest({ apiUrl, webUrl })
    .then((results) => {
      for (const line of results) {
        process.stdout.write(`PASS: ${line}\n`);
      }
    })
    .catch((err) => {
      process.stderr.write(`FAIL: ${err.message}\n`);
      process.exit(1);
    });
}

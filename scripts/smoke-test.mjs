import { pathToFileURL } from "node:url";

// QA-05 smoke checks for a deployed environment (staging or prod).
// Usage: SMOKE_API_URL=https://api.example.com/api/v1 \
//          SMOKE_WEB_URL=https://app.example.com \
//          npm run smoke

function trimTrailingSlash(value) {
  return value.endsWith("/") ? value.slice(0, -1) : value;
}

export function resolveSmokeConfig(sourceEnv = process.env) {
  const apiUrl = trimTrailingSlash(sourceEnv.SMOKE_API_URL || "http://127.0.0.1:5000/api/v1");
  const webUrl = trimTrailingSlash(sourceEnv.SMOKE_WEB_URL || "http://127.0.0.1:5173");

  for (const [name, value] of [
    ["SMOKE_API_URL", apiUrl],
    ["SMOKE_WEB_URL", webUrl],
  ]) {
    const parsed = new URL(value);
    if (!["http:", "https:"].includes(parsed.protocol)) {
      throw new Error(`${name} must be an http(s) URL, got: ${value}`);
    }
  }

  return { apiUrl, webUrl };
}

export async function runSmokeChecks({ apiUrl, webUrl, fetchImpl = fetch }) {
  const checks = [];

  async function check(name, run) {
    try {
      const detail = await run();
      checks.push({ name, ok: true, detail });
    } catch (error) {
      checks.push({ name, ok: false, detail: error.message });
    }
  }

  await check("api health reports database connected", async () => {
    const response = await fetchImpl(`${apiUrl}/health`);
    if (response.status !== 200) {
      throw new Error(`health returned ${response.status}`);
    }
    const body = await response.json();
    if (body.database !== "connected") {
      throw new Error(`health database=${body.database}`);
    }
    return "GET /health -> 200, database connected";
  });

  await check("api rejects unauthenticated requests", async () => {
    const response = await fetchImpl(`${apiUrl}/gate-passes`);
    if (response.status !== 401) {
      throw new Error(`expected 401, got ${response.status}`);
    }
    return "GET /gate-passes without session -> 401";
  });

  await check("web serves the SPA shell", async () => {
    const response = await fetchImpl(webUrl);
    if (response.status !== 200) {
      throw new Error(`web root returned ${response.status}`);
    }
    const html = await response.text();
    if (!html.includes("<title>SVIT Gate Pass</title>")) {
      throw new Error("web root did not contain the SVIT Gate Pass title");
    }
    return "GET / -> 200 with SVIT Gate Pass title";
  });

  return checks;
}

export async function main(sourceEnv = process.env, fetchImpl = fetch) {
  const { apiUrl, webUrl } = resolveSmokeConfig(sourceEnv);
  const checks = await runSmokeChecks({ apiUrl, webUrl, fetchImpl });

  let failed = 0;
  for (const result of checks) {
    const status = result.ok ? "PASS" : "FAIL";
    if (!result.ok) failed += 1;
    console.log(`${status} ${result.name} — ${result.detail}`);
  }

  if (failed > 0) {
    process.exitCode = 1;
  }

  return checks;
}

const isDirectExecution =
  process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isDirectExecution) {
  main().catch((error) => {
    console.error(`FAIL smoke test could not run — ${error.message}`);
    process.exitCode = 1;
  });
}

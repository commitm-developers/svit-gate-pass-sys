import { defineConfig } from "vitest/config";
import { loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

import { cloudflare } from "@cloudflare/vite-plugin";

const DEFAULT_API_PROXY_TARGET = "https://sgps.onrender.com";

export default defineConfig(({ command, mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const isDevServe = command === "serve" && mode !== "test";
  const apiProxyTarget = (
    process.env.API_PROXY_TARGET ||
    env.API_PROXY_TARGET ||
    DEFAULT_API_PROXY_TARGET
  ).trim();

  return {
    plugins: [
      react(),
      tailwindcss(),
      cloudflare(
        isDevServe
          ? {
              config: (workerConfig) => ({
                vars: {
                  ...workerConfig.vars,
                  API_UPSTREAM_ORIGIN: apiProxyTarget,
                  ALLOW_LOCALHOST_HTTP: "true",
                },
              }),
            }
          : undefined,
      ),
    ],
    server: { port: 5173 },
    test: {
      environment: "jsdom",
      globals: true,
      setupFiles: "./tests/setup.js",
      include: ["tests/**/*.test.{js,jsx}", "src/**/*.test.{js,jsx}"],
      css: false,
    },
  };
});

import axios from "axios";

export const DEFAULT_API_BASE_URL = "/api/v1";

/**
 * Ensures the browser always uses a relative same-origin API path so stale
 * absolute VITE_API_URL values cannot bypass the Vite/Cloudflare proxy.
 */
export function resolveApiBaseUrl(rawUrl) {
  if (typeof rawUrl !== "string") {
    return DEFAULT_API_BASE_URL;
  }

  const trimmed = rawUrl.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//")) {
    return DEFAULT_API_BASE_URL;
  }

  return trimmed.replace(/\/+$/, "") || DEFAULT_API_BASE_URL;
}

const api = axios.create({
  baseURL: resolveApiBaseUrl(import.meta.env.VITE_API_URL),
  withCredentials: true,
  headers: { "Content-Type": "application/json" },
});

// No request interceptor: authentication is the server's httpOnly
// cookie (sent via withCredentials above), never a JS-readable token.
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      const errorCode = error.response?.data?.error?.code;
      const requestUrl = error.config?.url || "";
      const isAuthLifecycleRequest =
        /\/auth\/(login|register|forgot-password|reset-password|me|logout)(\?|$)/.test(requestUrl);
      const isDomainQrError = typeof errorCode === "string" && errorCode.startsWith("QR_");

      if (!isAuthLifecycleRequest && !isDomainQrError) {
        window.dispatchEvent(new Event("auth:expired"));
      }
    }
    return Promise.reject(error);
  },
);

export default api;

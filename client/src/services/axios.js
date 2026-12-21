import axios from "axios";

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || "/api/v1",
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

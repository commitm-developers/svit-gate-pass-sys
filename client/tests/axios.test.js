import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import api from "../src/services/axios.js";

describe("Axios instance", () => {
  it("enables withCredentials to send cookies with requests", () => {
    expect(api.defaults.withCredentials).toBe(true);
  });

  it("sets the base URL from env or falls back to /api/v1", () => {
    const expectedBaseUrl = import.meta.env.VITE_API_URL || "/api/v1";
    expect(api.defaults.baseURL).toBe(expectedBaseUrl);
  });

  it("sets application/json content-type header", () => {
    expect(api.defaults.headers["Content-Type"]).toBe("application/json");
  });

  describe("401 response interceptor", () => {
    const rejectedInterceptor = api.interceptors.response.handlers[0].rejected;
    let dispatchSpy;

    beforeEach(() => {
      dispatchSpy = vi.spyOn(window, "dispatchEvent");
    });

    afterEach(() => {
      dispatchSpy.mockRestore();
    });

    it("dispatches auth:expired on 401 session errors", async () => {
      const err = {
        config: { url: "/gate-passes" },
        response: { status: 401, data: { error: { code: "TOKEN_EXPIRED" } } },
      };

      await expect(rejectedInterceptor(err)).rejects.toBe(err);
      expect(dispatchSpy).toHaveBeenCalledTimes(1);
      expect(dispatchSpy.mock.calls[0][0].type).toBe("auth:expired");
    });

    it("does not dispatch auth:expired on 401 QR domain errors", async () => {
      for (const code of ["QR_INVALID", "QR_EXPIRED", "QR_NOT_YET_VALID"]) {
        const err = {
          config: { url: "/gate-passes/verify" },
          response: { status: 401, data: { error: { code } } },
        };

        await expect(rejectedInterceptor(err)).rejects.toBe(err);
      }

      expect(dispatchSpy).not.toHaveBeenCalled();
    });

    it("does not dispatch auth:expired on 401 from auth lifecycle endpoints", async () => {
      for (const url of [
        "/auth/login",
        "/auth/register",
        "/auth/forgot-password",
        "/auth/reset-password",
        "/auth/me",
        "/auth/logout",
      ]) {
        const err = {
          config: { url },
          response: { status: 401, data: { error: { code: "UNAUTHORIZED" } } },
        };

        await expect(rejectedInterceptor(err)).rejects.toBe(err);
      }

      expect(dispatchSpy).not.toHaveBeenCalled();
    });
  });
});

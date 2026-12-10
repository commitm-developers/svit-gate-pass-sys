import { describe, it, expect } from "vitest";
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
});

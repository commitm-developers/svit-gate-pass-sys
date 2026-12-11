import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getCurrentlyOut } from "../src/features/dashboard/api.js";
import {
  CURRENTLY_OUT_REFETCH_INTERVAL_MS,
  useCurrentlyOut,
} from "../src/features/dashboard/hooks/useDashboardStats.js";

vi.mock("../src/features/dashboard/api.js", () => ({
  getDashboardStats: vi.fn(),
  getAdminSummary: vi.fn(),
  getCurrentlyOut: vi.fn(),
}));

function createWrapper() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return function Wrapper({ children }) {
    return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
  };
}

async function flushPromises() {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
}

describe("useCurrentlyOut", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.clearAllMocks();
    getCurrentlyOut.mockResolvedValue({ count: 0, overdueCount: 0, outCount: 0, students: [] });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("refetches every 30 seconds", async () => {
    expect(CURRENTLY_OUT_REFETCH_INTERVAL_MS).toBe(30000);

    renderHook(() => useCurrentlyOut(), { wrapper: createWrapper() });
    await flushPromises();

    expect(getCurrentlyOut).toHaveBeenCalledTimes(1);

    await act(async () => {
      vi.advanceTimersByTime(CURRENTLY_OUT_REFETCH_INTERVAL_MS);
    });
    await flushPromises();

    expect(getCurrentlyOut.mock.calls.length).toBeGreaterThan(1);
  });
});

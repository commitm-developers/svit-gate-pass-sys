import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { toast } from "sonner";
import { beforeEach, describe, expect, it, vi } from "vitest";
import PassHistory from "../src/features/gatepass/components/PassHistory.jsx";
import { useProfile } from "../src/features/profile/hooks/useProfile.js";
import { cancelPass, getPasses } from "../src/features/gatepass/api.js";

vi.mock("../src/features/gatepass/api.js", () => ({
  getPasses: vi.fn(),
  createPass: vi.fn(),
  cancelPass: vi.fn(),
}));

vi.mock("../src/features/profile/hooks/useProfile.js", () => ({
  useProfile: vi.fn(),
}));

vi.mock("qrcode", () => ({
  default: { toDataURL: vi.fn().mockResolvedValue("data:image/png;base64,QRDATA") },
}));

vi.mock("sonner", () => ({
  toast: { error: vi.fn(), success: vi.fn() },
}));

function makePass(overrides = {}) {
  return {
    id: "pass-1",
    passNumber: "GP-2601-0001",
    purpose: "Home visit",
    status: "GENERATED",
    validFrom: "2026-01-15T04:30:00.000Z",
    expectedReturnAt: "2026-01-15T10:30:00.000Z",
    validTo: "2026-01-15T11:00:00.000Z",
    createdAt: "2026-01-15T03:00:00.000Z",
    ...overrides,
  };
}

function listPayload(passes, paginationOverrides = {}) {
  return {
    passes,
    pagination: { page: 1, limit: 20, total: passes.length, totalPages: 1, ...paginationOverrides },
  };
}

function renderHistory() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <PassHistory />
    </QueryClientProvider>,
  );
}

describe("PassHistory", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useProfile.mockReturnValue({
      data: {
        profile: {
          fullName: "Aarav Patel",
          photoUrl: "https://example.com/photo.jpg",
          isComplete: true,
        },
      },
      isLoading: false,
      isError: false,
    });
  });

  it("shows a loader while loading, then the empty state", async () => {
    let resolveList;
    getPasses.mockReturnValue(
      new Promise((resolve) => {
        resolveList = resolve;
      }),
    );

    renderHistory();
    expect(await screen.findByText(/loading passes/i)).toBeInTheDocument();

    resolveList(listPayload([]));
    expect(await screen.findByText(/no gate passes yet/i)).toBeInTheDocument();
  });

  it("renders passes and refetches with the chosen status filter", async () => {
    const generatedPass = makePass();
    const cancelledPass = makePass({
      id: "pass-2",
      passNumber: "GP-2601-0002",
      status: "CANCELLED",
    });
    getPasses.mockImplementation(async (params) =>
      params?.status === "CANCELLED" ? listPayload([cancelledPass]) : listPayload([generatedPass]),
    );

    renderHistory();
    expect(await screen.findByText(/GP-2601-0001/)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/^status$/i), {
      target: { value: "CANCELLED" },
    });

    expect(await screen.findByText(/GP-2601-0002/)).toBeInTheDocument();
    const lastCall = getPasses.mock.calls.at(-1)[0];
    expect(lastCall).toMatchObject({ status: "CANCELLED" });
  });

  it("passes the chosen date range (start/end of day) to the API", async () => {
    getPasses.mockResolvedValue(listPayload([]));
    renderHistory();
    await screen.findByText(/no gate passes yet/i);

    fireEvent.change(screen.getByLabelText(/from date/i), {
      target: { value: "2026-01-15" },
    });
    fireEvent.change(screen.getByLabelText(/to date/i), {
      target: { value: "2026-01-20" },
    });

    await waitFor(() => {
      const lastCall = getPasses.mock.calls.at(-1)[0];
      // Date filters are IST calendar days regardless of the device timezone.
      expect(new Date(lastCall.from).toISOString()).toBe("2026-01-14T18:30:00.000Z");
      expect(new Date(lastCall.to).toISOString()).toBe("2026-01-20T18:29:59.999Z");
    });
  });

  it("paginates with previous/next controls", async () => {
    const first = makePass();
    const second = makePass({ id: "pass-2", passNumber: "GP-2601-0002" });
    getPasses.mockImplementation(async (params) =>
      params?.page === 2
        ? listPayload([second], { page: 2, total: 2, totalPages: 2 })
        : listPayload([first], { page: 1, total: 2, totalPages: 2 }),
    );

    renderHistory();
    expect(await screen.findByText(/page 1 of 2/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /next page/i }));

    expect(await screen.findByText(/page 2 of 2/i)).toBeInTheDocument();
    expect(await screen.findByText(/GP-2601-0002/)).toBeInTheDocument();
  });

  it("cancels a GENERATED pass only after confirmation, then refreshes the list", async () => {
    const generatedPass = makePass();
    const cancelledPass = makePass({ status: "CANCELLED" });
    getPasses
      .mockResolvedValueOnce(listPayload([generatedPass]))
      .mockResolvedValue(listPayload([cancelledPass]));
    cancelPass.mockResolvedValue({ pass: cancelledPass });

    renderHistory();
    expect(await screen.findByText(/GP-2601-0001/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /cancel pass/i }));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.getByText(/cannot be undone/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Confirm" }));

    // React Query passes (variables, context) to the mutation fn.
    await waitFor(() => expect(cancelPass.mock.calls[0]?.[0]).toBe(generatedPass.id));
    await waitFor(() => expect(toast.success).toHaveBeenCalled());
    await waitFor(() => {
      expect(screen.queryByRole("button", { name: /cancel pass/i })).not.toBeInTheDocument();
    });
  });

  it("does not call the cancel API when the dialog is dismissed", async () => {
    getPasses.mockResolvedValue(listPayload([makePass()]));
    renderHistory();
    await screen.findByText(/GP-2601-0001/);

    fireEvent.click(screen.getByRole("button", { name: /cancel pass/i }));
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));

    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
    expect(cancelPass).not.toHaveBeenCalled();
  });

  it("shows no cancel button for a non-GENERATED pass", async () => {
    getPasses.mockResolvedValue(listPayload([makePass({ status: "OUT" })]));
    renderHistory();
    await screen.findByText(/GP-2601-0001/);

    expect(screen.queryByRole("button", { name: /cancel pass/i })).not.toBeInTheDocument();
  });

  it("shows the error state and retries on demand", async () => {
    getPasses
      .mockRejectedValueOnce(new Error("network down"))
      .mockResolvedValue(listPayload([makePass()]));

    renderHistory();
    expect(await screen.findByText(/passes could not be loaded/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /try again/i }));

    expect(await screen.findByText(/GP-2601-0001/)).toBeInTheDocument();
  });
});

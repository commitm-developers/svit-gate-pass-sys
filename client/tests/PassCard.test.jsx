import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import PassCard from "../src/features/gatepass/components/PassCard.jsx";
import QrView from "../src/features/gatepass/components/QrView.jsx";
import { createPass } from "../src/features/gatepass/api.js";
import CreatePassPage from "../src/pages/student/CreatePassPage.jsx";
import { useProfile } from "../src/features/profile/hooks/useProfile.js";
import { useAuth } from "../src/features/auth/hooks/useAuth.js";

vi.mock("qrcode", () => ({
  default: {
    toDataURL: vi.fn().mockResolvedValue("data:image/png;base64,QRDATA"),
  },
}));

vi.mock("../src/features/gatepass/api.js", () => ({
  createPass: vi.fn(),
  getPasses: vi.fn(),
  getPassById: vi.fn(),
}));

vi.mock("../src/features/profile/hooks/useProfile.js", () => ({
  useProfile: vi.fn(),
}));

vi.mock("../src/features/auth/hooks/useAuth.js", () => ({
  useAuth: vi.fn(),
}));

vi.mock("sonner", () => ({
  toast: { error: vi.fn(), success: vi.fn() },
}));

const STUDENT = {
  fullName: "Aarav Patel",
  photoUrl: "https://example.com/photo.jpg",
};

const PASS = {
  id: "pass-1",
  passNumber: "GP-2601-0001",
  purpose: "Home visit",
  status: "GENERATED",
  validFrom: "2026-01-15T04:30:00.000Z",
  expectedReturnAt: "2026-01-15T10:30:00.000Z",
  validTo: "2026-01-15T11:00:00.000Z",
  createdAt: "2026-01-15T03:00:00.000Z",
};

function toInputValue(date) {
  const pad = (n) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

describe("PassCard", () => {
  it("shows photo, pass number, details, QR and status", async () => {
    render(<PassCard pass={PASS} qrToken="token-123" student={STUDENT} />);

    expect(screen.getByAltText(/aarav patel photo/i)).toHaveAttribute(
      "src",
      "https://example.com/photo.jpg",
    );
    expect(screen.getByText(/GP-2601-0001/)).toBeInTheDocument();
    expect(screen.getByText(/home visit/i)).toBeInTheDocument();
    expect(screen.getByText(/expected return/i)).toBeInTheDocument();
    expect(screen.getAllByText(/generated/i).length).toBeGreaterThan(0);
    expect(screen.getByRole("list", { name: /gate pass status: generated/i })).toBeInTheDocument();

    const qrImage = await screen.findByAltText(/gate pass qr code/i);
    expect(qrImage).toHaveAttribute("src", "data:image/png;base64,QRDATA");
  });

  it("visibly disables expired and cancelled passes (dimmed card + greyscale QR)", async () => {
    for (const status of ["EXPIRED", "CANCELLED"]) {
      const { container, unmount } = render(
        <PassCard pass={{ ...PASS, status }} qrToken="token-123" student={STUDENT} />,
      );

      expect(container.querySelector(".pass-card--disabled")).not.toBeNull();
      expect(await screen.findByAltText(/gate pass qr code/i)).toBeInTheDocument();
      expect(container.querySelector(".pass-card--disabled .qr-view-image")).not.toBeNull();
      unmount();
    }
  });

  it("shows initials placeholder without a photo and no QR without a token", () => {
    render(<PassCard pass={PASS} student={{ fullName: "Aarav Patel" }} />);

    expect(screen.getByText("AP")).toBeInTheDocument();
    expect(screen.queryByAltText(/gate pass qr code/i)).not.toBeInTheDocument();
    expect(screen.getByText(/GP-2601-0001/)).toBeInTheDocument();
  });

  it("renders View pass button when onView is provided and invokes it on click", () => {
    const onView = vi.fn();
    const onCancel = vi.fn();
    render(
      <PassCard
        pass={{ ...PASS, status: "RETURNED" }}
        student={STUDENT}
        onView={onView}
        onCancel={onCancel}
      />,
    );

    const viewButton = screen.getByRole("button", { name: /view pass/i });
    expect(viewButton).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /cancel pass/i })).not.toBeInTheDocument();

    fireEvent.click(viewButton);
    expect(onView).toHaveBeenCalledWith({ ...PASS, status: "RETURNED" });
  });
});

describe("QrView", () => {
  it("explains when no token is available yet", () => {
    render(<QrView value="" />);

    expect(screen.getByRole("img", { name: /qr code not available/i })).toBeInTheDocument();
    expect(screen.getByText(/will appear after creating the pass/i)).toBeInTheDocument();
  });
});

describe("CreatePassPage created-pass flow", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useAuth.mockReturnValue({ user: { name: "Auth Fallback Name" } });
    useProfile.mockReturnValue({
      data: { profile: { ...STUDENT, isComplete: true } },
      isLoading: false,
      isError: false,
    });
  });

  it("shows the created pass card with QR after a successful submit", async () => {
    createPass.mockResolvedValue({ pass: PASS, qrToken: "token-123" });
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });

    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={["/student/passes/new"]}>
          <Routes>
            <Route path="/student/passes/new" element={<CreatePassPage />} />
            <Route path="/student/passes" element={<div>pass history</div>} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    fireEvent.change(screen.getByLabelText(/reason for leaving/i), {
      target: { value: "Home visit" },
    });
    fireEvent.change(screen.getByLabelText(/out time/i), {
      target: { value: toInputValue(new Date(Date.now() + 60 * 60 * 1000)) },
    });
    fireEvent.change(screen.getByLabelText(/in time/i), {
      target: { value: toInputValue(new Date(Date.now() + 5 * 60 * 60 * 1000)) },
    });
    fireEvent.click(screen.getByRole("button", { name: /create gate pass/i }));

    expect(await screen.findByAltText(/gate pass qr code/i)).toBeInTheDocument();
    expect(screen.getByText(/GP-2601-0001/)).toBeInTheDocument();
    expect(screen.getByText(/qr is valid from/i)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /view pass history/i })).toBeInTheDocument();
  });
});

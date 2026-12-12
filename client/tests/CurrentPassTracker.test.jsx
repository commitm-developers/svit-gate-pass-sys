import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
import CurrentPassTracker, {
  findCurrentPass,
} from "../src/features/dashboard/components/CurrentPassTracker.jsx";

const TIMELINE = [
  { id: "1", passNumber: "GP-1", status: "RETURNED" },
  { id: "2", passNumber: "GP-2", status: "OUT" },
  { id: "3", passNumber: "GP-3", status: "GENERATED" },
];

describe("findCurrentPass", () => {
  it("returns the first active entry, skipping terminal ones", () => {
    expect(findCurrentPass(TIMELINE)?.passNumber).toBe("GP-2");
  });

  it("returns null when no entry is active", () => {
    expect(findCurrentPass([{ status: "RETURNED" }, { status: "EXPIRED" }])).toBeNull();
    expect(findCurrentPass([])).toBeNull();
    expect(findCurrentPass()).toBeNull();
  });
});

describe("CurrentPassTracker", () => {
  it("shows pass number, purpose, progress and expected return for the active entry", () => {
    render(
      <MemoryRouter>
        <CurrentPassTracker
          entry={{
            passNumber: "GP-2601-0006",
            status: "OUT",
            purpose: "City trip",
            plannedOutAt: "2026-01-15T09:00:00.000Z",
            actualOutAt: "2026-01-15T09:05:00.000Z",
            expectedReturnAt: "2026-01-15T18:00:00.000Z",
            actualInAt: null,
          }}
        />
      </MemoryRouter>,
    );

    expect(screen.getByText("GP-2601-0006")).toBeInTheDocument();
    expect(screen.getByText("City trip")).toBeInTheDocument();
    expect(screen.getByLabelText(/gate pass status: out/i)).toBeInTheDocument();
    expect(screen.getByText(/expected return/i)).toBeInTheDocument();
    expect(screen.getByText(/actual out/i)).toBeInTheDocument();
  });

  it("shows the empty state when there is no active pass", () => {
    render(
      <MemoryRouter>
        <CurrentPassTracker entry={null} />
      </MemoryRouter>,
    );

    expect(screen.getByText(/no active pass right now/i)).toBeInTheDocument();
  });
});

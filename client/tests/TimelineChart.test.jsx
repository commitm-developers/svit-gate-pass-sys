import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import TimelineChart, {
  formatDuration,
  getTimelineBars,
} from "../src/features/dashboard/components/TimelineChart.jsx";

const HOUR_MS = 60 * 60 * 1000;
const MINUTE_MS = 60 * 1000;

const RETURNED_TRIP = {
  id: "pass-1",
  passNumber: "GP-2601-0001",
  status: "RETURNED",
  purpose: "Home visit",
  actualOutAt: "2026-01-10T09:00:00.000Z",
  actualInAt: "2026-01-10T11:00:00.000Z",
  expectedReturnAt: "2026-01-10T12:00:00.000Z",
};

const OUT_TRIP = {
  id: "pass-2",
  passNumber: "GP-2601-0002",
  status: "OUT",
  purpose: "City trip",
  actualOutAt: "2026-01-11T09:00:00.000Z",
  actualInAt: null,
  expectedReturnAt: "2026-01-11T10:00:00.000Z",
};

describe("formatDuration", () => {
  it("formats minutes, hours and days", () => {
    expect(formatDuration(45 * MINUTE_MS)).toBe("45m");
    expect(formatDuration(2 * HOUR_MS + 30 * MINUTE_MS)).toBe("2h 30m");
    expect(formatDuration(2 * HOUR_MS)).toBe("2h");
    expect(formatDuration(26 * HOUR_MS)).toBe("1d 2h");
    expect(formatDuration(0)).toBe("0m");
  });
});

describe("getTimelineBars", () => {
  it("builds bars from actual out to actual in, sorted by start", () => {
    const bars = getTimelineBars([OUT_TRIP, RETURNED_TRIP]);

    expect(bars.map((bar) => bar.passNumber)).toEqual(["GP-2601-0001", "GP-2601-0002"]);
    expect(bars[0]).toMatchObject({
      destination: "Home visit",
      durationMs: 2 * HOUR_MS,
      inProgress: false,
    });
    // Still-out trips end at the expected return and are flagged.
    expect(bars[1]).toMatchObject({ destination: "City trip", inProgress: true });
    expect(bars[1].durationMs).toBe(HOUR_MS);
  });

  it("skips entries that never went out", () => {
    const generated = {
      ...RETURNED_TRIP,
      id: "pass-3",
      passNumber: "GP-2601-0003",
      status: "GENERATED",
      actualOutAt: null,
      actualInAt: null,
    };

    expect(getTimelineBars([generated])).toEqual([]);
    expect(getTimelineBars()).toEqual([]);
  });
});

describe("TimelineChart", () => {
  it("renders positioned bars with destination and duration tooltips", () => {
    const { container } = render(<TimelineChart timeline={[RETURNED_TRIP, OUT_TRIP]} />);

    expect(screen.getByRole("img", { name: /gate pass timeline chart/i })).toBeInTheDocument();

    const bars = [...container.querySelectorAll(".timeline-bar")];
    expect(bars).toHaveLength(2);

    // Domain spans the first out time to the last end time (25h total).
    expect(bars[0].style.left).toBe("0%");
    expect(bars[0].style.width).toBe("8%");
    expect(bars[1].style.left).toBe("96%");
    expect(bars[1].style.width).toBe("4%");

    expect(bars[0].getAttribute("title")).toContain("Home visit");
    expect(bars[0].getAttribute("title")).toContain("(2h)");
    expect(screen.getByText(/city trip · 1h \(in progress\)/i)).toBeInTheDocument();
    expect(screen.getAllByText(/out /i).length).toBeGreaterThan(0);
  });

  it("handles an empty history", () => {
    render(<TimelineChart timeline={[]} />);
    expect(screen.getByText(/no outings yet/i)).toBeInTheDocument();
  });

  it("handles a history with no completed outings", () => {
    render(
      <TimelineChart
        timeline={[{ id: "x", passNumber: "GP-X", status: "GENERATED", actualOutAt: null }]}
      />,
    );
    expect(screen.getByText(/no outings yet/i)).toBeInTheDocument();
  });
});

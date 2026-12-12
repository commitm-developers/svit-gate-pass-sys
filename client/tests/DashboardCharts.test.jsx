import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import MonthlyChart from "../src/features/dashboard/components/MonthlyChart.jsx";
import WeeklyChart from "../src/features/dashboard/components/WeeklyChart.jsx";

describe("WeeklyChart", () => {
  it("renders one bar per day with weekday labels and counts", () => {
    const series = [
      { date: "2026-01-09", count: 1 },
      { date: "2026-01-10", count: 0 },
      { date: "2026-01-11", count: 3 },
    ];

    const { container } = render(<WeeklyChart series={series} />);

    expect(
      screen.getByRole("img", { name: /weekly gate pass activity chart/i }),
    ).toBeInTheDocument();
    expect(screen.getByText("Fri")).toBeInTheDocument();
    expect(screen.getByText("Sun")).toBeInTheDocument();
    expect(screen.getByText("3")).toBeInTheDocument();
    expect(container.querySelectorAll(".series-bar")).toHaveLength(3);
    expect(container.querySelector('[data-count="3"]')).not.toBeNull();
  });

  it("shows an empty message when there is no series data", () => {
    render(<WeeklyChart series={[]} />);
    expect(screen.getByText(/no activity in this period yet/i)).toBeInTheDocument();
  });
});

describe("MonthlyChart", () => {
  it("renders 30 day bars on small screens with day-of-month labels", () => {
    const series = Array.from({ length: 30 }, (_, index) => ({
      date: `2026-01-${String(index + 1).padStart(2, "0")}`,
      count: index === 0 ? 2 : 0,
    }));

    const { container } = render(<MonthlyChart series={series} />);

    expect(
      screen.getByRole("img", { name: /monthly gate pass activity chart/i }),
    ).toBeInTheDocument();
    expect(container.querySelectorAll(".series-bar")).toHaveLength(30);
    expect(screen.getByText("1")).toBeInTheDocument();
    expect(screen.getByText("30")).toBeInTheDocument();
  });

  it("shows an empty message when there is no series data", () => {
    render(<MonthlyChart />);
    expect(screen.getByText(/no activity in this period yet/i)).toBeInTheDocument();
  });
});

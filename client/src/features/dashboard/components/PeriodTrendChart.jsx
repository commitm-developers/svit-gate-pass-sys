import SeriesChart from "./SeriesChart.jsx";

export function buildPeriodTrendSeries(periods = {}) {
  return [
    { date: "Today", count: periods.today || 0 },
    { date: "Week", count: periods.thisWeek || 0 },
    { date: "Month", count: periods.thisMonth || 0 },
    { date: "Year", count: periods.thisYear || 0 },
  ];
}

export default function PeriodTrendChart({ periods }) {
  return (
    <SeriesChart
      series={buildPeriodTrendSeries(periods)}
      ariaLabel="Pass counts by period chart"
      formatLabel={(label) => label}
    />
  );
}

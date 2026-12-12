import SeriesChart from "./SeriesChart.jsx";

function formatDayOfMonth(dateKey) {
  return String(Number(dateKey.split("-")[2]) || "");
}

export default function MonthlyChart({ series = [] }) {
  return (
    <SeriesChart
      series={series}
      ariaLabel="Monthly gate pass activity chart"
      formatLabel={formatDayOfMonth}
    />
  );
}

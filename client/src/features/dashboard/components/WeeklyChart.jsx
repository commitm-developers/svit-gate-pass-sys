import SeriesChart from "./SeriesChart.jsx";

function formatWeekday(dateKey) {
  return new Intl.DateTimeFormat("en-IN", {
    weekday: "short",
    timeZone: "UTC",
  }).format(new Date(`${dateKey}T00:00:00Z`));
}

export default function WeeklyChart({ series = [] }) {
  return (
    <SeriesChart
      series={series}
      ariaLabel="Weekly gate pass activity chart"
      formatLabel={formatWeekday}
    />
  );
}

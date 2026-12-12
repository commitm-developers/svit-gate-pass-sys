export default function SeriesChart({ series = [], ariaLabel, formatLabel }) {
  if (!series.length) {
    return <p className="chart-empty">No activity in this period yet.</p>;
  }

  const maxCount = Math.max(...series.map((point) => point.count || 0), 1);

  return (
    <div className="series-chart" role="img" aria-label={ariaLabel}>
      <div className="series-bars">
        {series.map((point) => {
          const count = point.count || 0;
          const heightPercent = count > 0 ? Math.max((count / maxCount) * 100, 8) : 0;
          return (
            <div key={point.date} className="series-col" title={`${point.date}: ${count}`}>
              <span className="series-count">{count > 0 ? count : ""}</span>
              <div
                className="series-bar"
                style={{ height: `${heightPercent}%` }}
                data-count={count}
              />
            </div>
          );
        })}
      </div>
      <div className="series-labels" aria-hidden="true">
        {series.map((point) => (
          <span key={point.date} className="series-label">
            {formatLabel ? formatLabel(point.date) : point.date}
          </span>
        ))}
      </div>
    </div>
  );
}

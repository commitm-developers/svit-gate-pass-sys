export default function SeriesChart({ series = [], ariaLabel, formatLabel }) {
  if (!series.length) {
    return <p className="chart-empty">No activity in this period yet.</p>;
  }

  const maxCount = Math.max(...series.map((point) => point.count || 0), 1);
  const isDense = series.length > 10;

  return (
    <div className="series-chart" role="img" aria-label={ariaLabel}>
      <div
        className={`series-track${isDense ? " series-track-dense" : ""}`}
        style={{ "--series-len": series.length }}
      >
        {series.map((point) => {
          const count = point.count || 0;
          const heightPercent = count > 0 ? Math.max((count / maxCount) * 100, 8) : 0;
          const label = formatLabel ? formatLabel(point.date) : point.date;
          return (
            <div key={point.date} className="series-item" title={`${point.date}: ${count}`}>
              <div className="series-bar-slot">
                <span className="series-count">{count > 0 ? count : ""}</span>
                <div
                  className="series-bar"
                  style={{ height: `${heightPercent}%` }}
                  data-count={count}
                />
              </div>
              <span className="series-label" aria-hidden="true">
                {label}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

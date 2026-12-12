import EmptyState from "../../../components/common/EmptyState.jsx";
import { formatDate } from "../../../utils/formatDate.js";

export function formatDuration(durationMs) {
  if (!Number.isFinite(durationMs) || durationMs <= 0) return "0m";

  const totalMinutes = Math.round(durationMs / 60000);
  const days = Math.floor(totalMinutes / 1440);
  const hours = Math.floor((totalMinutes % 1440) / 60);
  const minutes = totalMinutes % 60;

  if (days > 0) return hours > 0 ? `${days}d ${hours}h` : `${days}d`;
  if (hours > 0) return minutes > 0 ? `${hours}h ${minutes}m` : `${hours}h`;
  return `${minutes}m`;
}

// One bar per completed or in-progress outing: actual out time to
// actual in time, falling back to the expected return while the
// student is still out. Entries that never went out (no
// actualOutAt) are not outings and are skipped.
export function getTimelineBars(timeline = []) {
  const bars = [];

  for (const entry of timeline) {
    const startMs = entry.actualOutAt ? new Date(entry.actualOutAt).getTime() : NaN;
    if (Number.isNaN(startMs)) continue;

    const inProgress = !entry.actualInAt;
    const endValue = entry.actualInAt || entry.expectedReturnAt;
    const parsedEndMs = endValue ? new Date(endValue).getTime() : NaN;
    const endMs = Number.isNaN(parsedEndMs) ? startMs : parsedEndMs;

    bars.push({
      id: entry.id || entry.passNumber,
      passNumber: entry.passNumber || "",
      destination: entry.destination || entry.purpose || "",
      startMs,
      endMs,
      durationMs: Math.max(endMs - startMs, 0),
      inProgress,
    });
  }

  return bars.sort((a, b) => a.startMs - b.startMs);
}

export default function TimelineChart({ timeline = [] }) {
  const bars = getTimelineBars(timeline);

  if (!bars.length) {
    return (
      <EmptyState
        title="No outings yet"
        description="When you go out and come back, each trip will show here as a timeline bar."
      />
    );
  }

  const domainStart = Math.min(...bars.map((bar) => bar.startMs));
  const domainEnd = Math.max(...bars.map((bar) => bar.endMs), domainStart + 1);
  const domainSpan = domainEnd - domainStart;

  return (
    <div className="timeline-chart" role="img" aria-label="Gate pass timeline chart">
      <ul className="timeline-rows">
        {bars.map((bar) => {
          const leftPercent = Math.min(((bar.startMs - domainStart) / domainSpan) * 100, 98);
          const widthPercent = Math.max(((bar.endMs - bar.startMs) / domainSpan) * 100, 1.5);
          const duration = formatDuration(bar.durationMs);
          const tooltip = `${bar.destination || bar.passNumber} — ${formatDate(
            new Date(bar.startMs),
          )} to ${formatDate(new Date(bar.endMs))} (${duration})`;

          return (
            <li key={bar.id} className="timeline-row">
              <div className="timeline-row-head">
                <span>{bar.passNumber}</span>
                <span>
                  {bar.destination}
                  {bar.destination ? " · " : ""}
                  {duration}
                  {bar.inProgress ? " (in progress)" : ""}
                </span>
              </div>
              <div className="timeline-track">
                <div
                  className={`timeline-bar${bar.inProgress ? " timeline-bar-in-progress" : ""}`}
                  style={{ left: `${leftPercent}%`, width: `${widthPercent}%` }}
                  title={tooltip}
                  data-pass-number={bar.passNumber}
                />
              </div>
              <div className="timeline-row-times">
                <span>Out {formatDate(new Date(bar.startMs))}</span>
                <span>
                  {bar.inProgress ? "Due" : "In"} {formatDate(new Date(bar.endMs))}
                </span>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

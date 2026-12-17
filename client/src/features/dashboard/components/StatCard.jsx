/**
 * Dashboard summary tile with label, value, and a tinted gradient icon square.
 *
 * @param {object} props
 * @param {string} props.label - Metric label.
 * @param {string | number} [props.value="—"] - Metric value.
 * @param {import("lucide-react").LucideIcon} [props.icon] - Lucide icon component.
 * @param {"purple" | "teal" | "sky" | "peach"} [props.tone="purple"] - Gradient icon tile theme.
 */
export default function StatCard({ label, value = "—", icon: Icon, tone = "purple" }) {
  return (
    <article className="stat-card">
      <div>
        <p>{label}</p>
        <strong>{value}</strong>
      </div>
      {Icon && (
        <div className={`stat-icon-tile stat-icon-${tone}`} aria-hidden="true">
          <Icon size={22} />
        </div>
      )}
    </article>
  );
}

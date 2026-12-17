import { Inbox } from "lucide-react";

/**
 * Friendly empty state card with an icon tile, heading, description, and optional action.
 *
 * @param {object} props
 * @param {string} props.title - Empty state heading.
 * @param {string} [props.description] - Helpful one-line explanation.
 * @param {import("react").ReactNode} [props.action] - Optional CTA button or link.
 * @param {import("lucide-react").LucideIcon} [props.icon=Inbox] - Icon rendered above the title.
 */
export default function EmptyState({ title, description, action, icon: Icon = Inbox }) {
  return (
    <section className="empty-state solid">
      <div className="empty-state-icon" aria-hidden="true">
        <Icon size={24} />
      </div>
      <h2>{title}</h2>
      {description && <p>{description}</p>}
      {action}
    </section>
  );
}

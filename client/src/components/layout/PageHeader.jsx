/**
 * Consistent page header with title, optional description, and optional right-aligned actions.
 *
 * @param {object} props
 * @param {string} props.title - Page heading.
 * @param {string} [props.description] - Optional muted subtitle.
 * @param {import("react").ReactNode} [props.actions] - Optional action buttons.
 */
export default function PageHeader({ title, description, actions }) {
  return (
    <div className="page-header">
      <div>
        <h1>{title}</h1>
        {description && <p>{description}</p>}
      </div>
      {actions && <div>{actions}</div>}
    </div>
  );
}

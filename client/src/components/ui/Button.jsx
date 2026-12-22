/**
 * Reusable action button with design-system variants and 44px minimum touch target.
 *
 * @param {object} props
 * @param {import("react").ReactNode} props.children - Button content.
 * @param {"primary" | "secondary" | "ghost" | "danger" | "success"} [props.variant="primary"] - Visual style variant.
 * @param {string} [props.className=""] - Optional extra CSS classes.
 */
export default function Button({ children, variant = "primary", className = "", ...props }) {
  return (
    <button className={`button button-${variant} ${className}`.trim()} {...props}>
      {children}
    </button>
  );
}

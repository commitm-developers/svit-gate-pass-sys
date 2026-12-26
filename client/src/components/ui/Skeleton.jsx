/**
 * Shimmering skeleton placeholder for loading states and Suspense fallbacks.
 *
 * @param {object} props
 * @param {"line" | "card" | "circle"} [props.variant="line"] - Shape preset.
 * @param {string} [props.width] - Optional CSS width override.
 * @param {string} [props.height] - Optional CSS height override.
 * @param {number} [props.count=1] - Number of skeleton items to render.
 * @param {string} [props.className=""] - Optional extra CSS classes.
 */
export default function Skeleton({ variant = "line", width, height, count = 1, className = "" }) {
  const defaultDimensions =
    variant === "card"
      ? { width: "100%", height: "120px", borderRadius: "24px" }
      : variant === "circle"
        ? { width: "44px", height: "44px", borderRadius: "9999px" }
        : { width: "100%", height: "16px", borderRadius: "10px" };

  const style = {
    width: width ?? defaultDimensions.width,
    height: height ?? defaultDimensions.height,
    borderRadius: defaultDimensions.borderRadius,
  };

  if (count <= 1) {
    return <div className={`skeleton ${className}`.trim()} style={style} aria-hidden="true" />;
  }

  return (
    <div className="stack" aria-hidden="true">
      {Array.from({ length: count }, (_, idx) => (
        <div key={idx} className={`skeleton ${className}`.trim()} style={style} />
      ))}
    </div>
  );
}

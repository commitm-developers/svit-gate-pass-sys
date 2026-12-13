import logoFull from "../../assets/brand/logo-full.png";
import logoMark from "../../assets/brand/logo-mark.png";

const FULL_ASPECT_RATIO = 2176 / 736;

const HEIGHTS = {
  full: {
    sm: 48,
    md: 64,
    lg: 96,
  },
  mark: {
    sm: 28,
    md: 36,
    lg: 64,
  },
};

/**
 * Renders the SGPS brand logo or emblem mark with explicit dimensions to prevent layout shift.
 *
 * @param {object} props
 * @param {"full" | "mark"} [props.variant="full"] - "full" for emblem + wordmark, "mark" for emblem only.
 * @param {"sm" | "md" | "lg"} [props.size="md"] - Preset size ("full": 48/64/96px, "mark": 28/36/64px).
 * @param {"dark" | "light"} [props.surface="dark"] - "light" wraps the logo in a #06030E rounded-xl badge.
 * @param {boolean} [props.decorative=false] - Sets alt="" when the logo is purely decorative.
 * @param {string} [props.className=""] - Optional extra CSS classes.
 */
export default function Logo({
  variant = "full",
  size = "md",
  surface = "dark",
  decorative = false,
  className = "",
}) {
  const safeVariant = variant === "mark" ? "mark" : "full";
  const variantHeights = HEIGHTS[safeVariant];
  const height = variantHeights[size] ?? variantHeights.md;
  const width = safeVariant === "full" ? Math.round(height * FULL_ASPECT_RATIO) : height;
  const src = safeVariant === "mark" ? logoMark : logoFull;
  const alt = decorative ? "" : "SGPS - SVIT Gate Pass System";

  const image = (
    <img
      src={src}
      alt={alt}
      width={width}
      height={height}
      className={surface === "light" ? "logo-img" : `logo-img ${className}`.trim()}
      style={{ height: `${height}px`, width: `${width}px`, maxWidth: "100%", objectFit: "contain" }}
    />
  );

  if (surface === "light") {
    return (
      <span
        className={`logo-surface-light inline-flex items-center justify-center rounded-xl p-2 ${className}`.trim()}
        style={{ backgroundColor: "#06030E" }}
      >
        {image}
      </span>
    );
  }

  return image;
}

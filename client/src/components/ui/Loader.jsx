/**
 * Inline loading spinner with accessible status role.
 *
 * @param {object} props
 * @param {string} [props.label="Loading..."] - Status text displayed beside the spinner.
 */
export default function Loader({ label = "Loading..." }) {
  return (
    <div className="loader-wrap" role="status">
      <span className="loader" aria-hidden="true" />
      <span>{label}</span>
    </div>
  );
}

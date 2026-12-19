/**
 * Solid-surface data table that stacks into labeled cards on screens narrower than 640px.
 *
 * @param {object} props
 * @param {string[]} [props.headers=[]] - Column header labels.
 * @param {Array<Array<import("react").ReactNode>>} [props.rows=[]] - 2D array of cell contents.
 * @param {string[]} [props.rowClassNames=[]] - Optional per-row CSS class names.
 */
export default function Table({ headers = [], rows = [], rowClassNames = [] }) {
  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            {headers.map((header) => (
              <th key={header}>{header}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={index} className={rowClassNames[index]}>
              {row.map((cell, cellIndex) => (
                <td key={cellIndex} data-label={headers[cellIndex] || ""}>
                  {cell ?? "—"}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

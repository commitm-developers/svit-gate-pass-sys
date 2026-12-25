import { CheckCircle2, Minus } from "lucide-react";

const COMPARISON_ROWS = [
  {
    task: "Creating a pass",
    paper: "Write student and hostel details into a physical register every time",
    sgps: "Reuse a verified student profile and generate a pass in seconds",
  },
  {
    task: "Checking identity at gate",
    paper: "Flip through handwritten pages or match ID cards manually",
    sgps: "Scan the signed QR pass and match the student's live photo",
  },
  {
    task: "Blocking invalid passes",
    paper: "No automatic check for cancelled, expired, or reused passes",
    sgps: "Server verifies signature, window, and atomic state on every scan",
  },
  {
    task: "Tracking outside students",
    paper: "Manually scan entry and exit columns to find who has not returned",
    sgps: "View live Out Now and overdue counts across security and admin portals",
  },
  {
    task: "Preparing hostel reports",
    paper: "Count and transcribe entries by hand at the end of the week",
    sgps: "View built-in trend charts and export filtered pass records to CSV",
  },
];

/**
 * Mobile-first comparison between manual paper gate registers and SGPS.
 */
export default function FeaturesComparison() {
  return (
    <section className="lp-section" aria-labelledby="compare-title">
      <div className="lp-container">
        <div className="lp-section-head">
          <h2 id="compare-title" className="lp-section-title">
            From paper registers to SGPS
          </h2>
          <p className="lp-section-subtitle">
            Every step of gate management becomes faster, verifiable, and easier to audit.
          </p>
        </div>

        <div className="fp-compare-cards">
          {COMPARISON_ROWS.map((row) => (
            <article key={row.task} className="fp-compare-mobile-card">
              <h3 className="fp-compare-mobile-task">{row.task}</h3>
              <div className="fp-compare-mobile-row">
                <Minus size={16} className="fp-compare-icon-old mt-0.5" aria-hidden="true" />
                <span>
                  <strong>Paper register:</strong> {row.paper}
                </span>
              </div>
              <div className="fp-compare-mobile-row is-sgps">
                <CheckCircle2 size={16} className="fp-compare-icon-new mt-0.5" aria-hidden="true" />
                <span>
                  <strong>SGPS:</strong> {row.sgps}
                </span>
              </div>
            </article>
          ))}
        </div>

        <div className="fp-compare-table-wrap">
          <table className="fp-compare-table" aria-labelledby="compare-title">
            <thead>
              <tr>
                <th scope="col">Task</th>
                <th scope="col">Paper register</th>
                <th scope="col" className="fp-compare-sgps-col">
                  SGPS
                </th>
              </tr>
            </thead>
            <tbody>
              {COMPARISON_ROWS.map((row) => (
                <tr key={row.task}>
                  <th scope="row">{row.task}</th>
                  <td>
                    <div className="fp-compare-cell-inner">
                      <Minus size={16} className="fp-compare-icon-old" aria-hidden="true" />
                      <span>{row.paper}</span>
                    </div>
                  </td>
                  <td className="fp-compare-sgps-col">
                    <div className="fp-compare-cell-inner">
                      <CheckCircle2 size={17} className="fp-compare-icon-new" aria-hidden="true" />
                      <span>{row.sgps}</span>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}

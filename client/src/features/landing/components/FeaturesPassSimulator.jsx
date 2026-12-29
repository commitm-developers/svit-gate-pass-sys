import { useState } from "react";
import { motion } from "framer-motion";
import { AlertTriangle, CheckCircle2, RotateCcw, ScanLine, ShieldAlert } from "lucide-react";
import StatusBadge from "../../../components/ui/StatusBadge.jsx";
import { PASS_STATUS } from "../../../constants/passStatus.js";
import StatusProgress from "../../gatepass/components/StatusProgress.jsx";

const EASE = [0.22, 1, 0.36, 1];

// Mirrors the real pass state machine in server/src/modules/gate-passes/passStateMachine.service.js
// and scan outcomes in scan.service.js. Runs purely in client state for demonstration.
const PASS_STATES = {
  [PASS_STATUS.GENERATED]: {
    title: "Pass ready for exit",
    copy: "The student has generated a signed QR pass and is still inside the hostel. A guard can confirm departure, or the student can cancel before leaving.",
    exitDisplay: "Planned · 3:00 PM",
    returnDisplay: "Expected · 5:00 PM",
    scanCheck: {
      allowed: true,
      code: "200 OK · ALLOW_EXIT",
      detail: "Valid signed QR. Shows student photo and unlocks Confirm Exit for security.",
    },
    actions: [
      {
        label: "Confirm exit",
        next: PASS_STATUS.OUT,
        log: "Security confirmed exit",
        time: "3:04 PM",
      },
      {
        label: "Cancel pass",
        next: PASS_STATUS.CANCELLED,
        log: "Student cancelled pass",
        time: "2:45 PM",
      },
      {
        label: "Let window expire",
        next: PASS_STATUS.EXPIRED,
        log: "Validity window elapsed",
        time: "5:30 PM",
      },
    ],
  },
  [PASS_STATUS.OUT]: {
    title: "Student is outside campus",
    copy: "Exit is confirmed atomically. The student appears on the live Out Now list until security confirms their return or the grace period passes.",
    exitDisplay: "Exited · 3:04 PM",
    returnDisplay: "Expected · 5:00 PM",
    scanCheck: {
      allowed: true,
      code: "200 OK · ALLOW_ENTRY",
      detail: "Pass is OUT. Second exit is blocked; guard scanner unlocks Confirm Entry.",
    },
    actions: [
      {
        label: "Confirm return",
        next: PASS_STATUS.RETURNED,
        log: "Security confirmed return",
        time: "4:52 PM",
      },
      {
        label: "Advance past grace period",
        next: PASS_STATUS.OVERDUE,
        log: "Flagged overdue after grace",
        time: "5:31 PM",
      },
    ],
  },
  [PASS_STATUS.OVERDUE]: {
    title: "Return overdue",
    copy: "Both the expected return time and the 30-minute grace window have elapsed. Security and admin dashboards highlight the student for follow-up.",
    exitDisplay: "Exited · 3:04 PM",
    returnDisplay: "Due · 5:00 PM (Late)",
    scanCheck: {
      allowed: true,
      code: "200 OK · LATE_ENTRY",
      detail: "Overdue pass still allows Confirm Entry when the student arrives back at the gate.",
    },
    actions: [
      {
        label: "Record late return",
        next: PASS_STATUS.RETURNED,
        log: "Security recorded late return",
        time: "5:48 PM",
      },
    ],
  },
  [PASS_STATUS.RETURNED]: {
    title: "Return recorded — pass closed",
    copy: "Entry is complete. The pass moves to history with full exit/return timestamps and cannot be scanned again.",
    exitDisplay: "Exited · 3:04 PM",
    returnDisplay: "Returned · Completed",
    terminalStamp: "Closed",
    scanCheck: {
      allowed: false,
      code: "409 · PASS_ALREADY_USED",
      detail: "Rejected at gate and logged to scanLogs so a closed pass cannot be reused.",
    },
    actions: [],
  },
  [PASS_STATUS.CANCELLED]: {
    title: "Cancelled before departure",
    copy: "The student cancelled this pass while it was still GENERATED. They can now create a fresh pass whenever plans change.",
    exitDisplay: "Planned · 3:00 PM",
    returnDisplay: "Cancelled · Unused",
    terminalStamp: "Cancelled",
    scanCheck: {
      allowed: false,
      code: "409 · PASS_CANCELLED",
      detail: "Rejected immediately at the gate; cancelled passes can never permit exit.",
    },
    actions: [],
  },
  [PASS_STATUS.EXPIRED]: {
    title: "Expired without exit",
    copy: "No exit scan happened before the pass validity window closed. The automatic expiry job marked it EXPIRED.",
    exitDisplay: "Planned · 3:00 PM",
    returnDisplay: "Window closed · 5:30 PM",
    terminalStamp: "Expired",
    scanCheck: {
      allowed: false,
      code: "409 · PASS_EXPIRED",
      detail: "Rejected at gate. Student must request a new pass if they still need to leave.",
    },
    actions: [],
  },
};

const INITIAL_LOG = [{ id: "init", text: "Student generated pass GP-2612-0042", time: "2:15 PM" }];

function SampleQrSvg() {
  return (
    <svg viewBox="0 0 64 64" width="108" height="108" aria-hidden="true" focusable="false">
      <rect width="64" height="64" rx="6" fill="#ffffff" />
      <g fill="#14112b">
        <path d="M6 6h18v18H6V6zm4 4v10h10V10H10zm3 3h4v4h-4v-4z" />
        <path d="M40 6h18v18H40V6zm4 4v10h10V10H44zm3 3h4v4h-4v-4z" />
        <path d="M6 40h18v18H6V40zm4 4v10h10V44H10zm3 3h4v4h-4v-4z" />
        <rect x="28" y="8" width="4" height="4" />
        <rect x="34" y="8" width="4" height="4" />
        <rect x="28" y="14" width="4" height="8" />
        <rect x="34" y="18" width="4" height="4" />
        <rect x="8" y="28" width="8" height="4" />
        <rect x="20" y="28" width="6" height="4" />
        <rect x="28" y="26" width="8" height="8" rx="1" fill="#6c32e1" />
        <rect x="40" y="28" width="4" height="8" />
        <rect x="48" y="28" width="10" height="4" />
        <rect x="12" y="34" width="10" height="4" />
        <rect x="48" y="34" width="4" height="4" />
        <rect x="54" y="34" width="4" height="8" />
        <rect x="28" y="38" width="4" height="8" />
        <rect x="34" y="38" width="8" height="4" />
        <rect x="44" y="42" width="6" height="6" />
        <rect x="28" y="50" width="8" height="4" />
        <rect x="38" y="48" width="4" height="10" />
        <rect x="44" y="52" width="10" height="6" />
        <rect x="54" y="46" width="4" height="4" />
      </g>
    </svg>
  );
}

/**
 * Interactive gate pass lifecycle and guard scan simulator for the Features page.
 */
export default function FeaturesPassSimulator() {
  const [status, setStatus] = useState(PASS_STATUS.GENERATED);
  const [showScanCheck, setShowScanCheck] = useState(true);
  const [logs, setLogs] = useState(INITIAL_LOG);

  const current = PASS_STATES[status];
  const isDisabled = status === PASS_STATUS.CANCELLED || status === PASS_STATUS.EXPIRED;
  const isTerminal = current.actions.length === 0;

  function handleTransition(action) {
    setStatus(action.next);
    setLogs((prev) => [
      ...prev,
      { id: `${action.next}-${prev.length}`, text: action.log, time: action.time },
    ]);
  }

  function handleReset() {
    setStatus(PASS_STATUS.GENERATED);
    setLogs(INITIAL_LOG);
  }

  return (
    <section id="how-it-works" className="lp-section" aria-labelledby="demo-heading">
      <div className="lp-container">
        <motion.div
          className="lp-section-head"
          initial={{ opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: 0.45, ease: EASE }}
        >
          <h2 id="demo-heading" className="lp-section-title">
            Try an interactive gate pass
          </h2>
          <p className="lp-section-subtitle">
            Step through the real 6-state pass lifecycle and see how the guard scanner responds at
            every stage. This demo never modifies real records.
          </p>
        </motion.div>

        <div className="fp-sim-shell">
          <div
            className={`fp-sim-pass-card${isTerminal ? " is-terminal" : ""}${isDisabled ? " is-disabled" : ""}`}
            aria-disabled={isDisabled || undefined}
          >
            <div className="fp-sim-pass-top">
              <div>
                <span className="fp-sim-brand">SVIT Gate Pass System</span>
                <span className="fp-sim-number">GP-2612-0042</span>
              </div>
              <StatusBadge status={status} />
            </div>

            <div className="fp-sim-student-row">
              <div className="fp-sim-avatar" aria-hidden="true">
                AK
              </div>
              <div>
                <h3 className="fp-sim-purpose">City bookshop</h3>
                <p className="fp-sim-student-meta">Aarav Kulkarni · Boys Hostel A, Room S8</p>
              </div>
            </div>

            <div className="fp-sim-body-grid">
              <div className="fp-sim-qr-box">
                <SampleQrSvg />
                {isDisabled && <span className="fp-sim-qr-stamp">{current.terminalStamp}</span>}
              </div>

              <dl className="fp-sim-times">
                <div>
                  <dt>Exit window</dt>
                  <dd>{current.exitDisplay}</dd>
                </div>
                <div>
                  <dt>Return status</dt>
                  <dd>{current.returnDisplay}</dd>
                </div>
                <div>
                  <dt>Purpose</dt>
                  <dd>Collect textbooks</dd>
                </div>
                <div>
                  <dt>Active pass rule</dt>
                  <dd>{isTerminal ? "Cleared for new pass" : "1 active pass"}</dd>
                </div>
              </dl>
            </div>

            <StatusProgress status={status} />
          </div>

          <div className="fp-sim-controls-card">
            <div role="status" aria-atomic="true">
              <StatusBadge status={status} />
              <h3 className="fp-sim-status-title">{current.title}</h3>
              <p className="fp-sim-status-copy">{current.copy}</p>
            </div>

            <div className="fp-sim-actions">
              {current.actions.map((action, index) => (
                <button
                  type="button"
                  key={action.label}
                  className={index === 0 ? "lp-btn lp-btn-primary" : "lp-btn lp-btn-secondary"}
                  onClick={() => handleTransition(action)}
                >
                  {action.label}
                </button>
              ))}

              <button
                type="button"
                className="lp-btn lp-btn-secondary"
                aria-pressed={showScanCheck}
                onClick={() => setShowScanCheck((open) => !open)}
              >
                <ScanLine size={16} aria-hidden="true" />
                {showScanCheck ? "Hide guard scan check" : "Check guard scan"}
              </button>

              {status !== PASS_STATUS.GENERATED && (
                <button type="button" className="fp-sim-reset-btn" onClick={handleReset}>
                  <RotateCcw size={15} aria-hidden="true" />
                  Start again
                </button>
              )}
            </div>

            {showScanCheck && (
              <div
                className={`fp-sim-scan-box ${current.scanCheck.allowed ? "is-allowed" : "is-rejected"}`}
                aria-label="Simulated guard scan outcome"
              >
                <div className="fp-sim-scan-head">
                  <span className="fp-sim-scan-label">
                    {current.scanCheck.allowed ? (
                      status === PASS_STATUS.OVERDUE ? (
                        <AlertTriangle size={16} aria-hidden="true" />
                      ) : (
                        <CheckCircle2 size={16} aria-hidden="true" />
                      )
                    ) : (
                      <ShieldAlert size={16} aria-hidden="true" />
                    )}
                    If scanned at gate right now
                  </span>
                  <span className="fp-sim-scan-code">{current.scanCheck.code}</span>
                </div>
                <p className="fp-sim-scan-copy">{current.scanCheck.detail}</p>
              </div>
            )}

            <ol className="fp-sim-log" aria-label="Sample pass activity log">
              {logs.map((entry) => (
                <li key={entry.id}>
                  <span>{entry.text}</span>
                  <span className="fp-sim-log-time">{entry.time}</span>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </div>
    </section>
  );
}

import { PASS_STATUS } from "../../../constants/passStatus.js";

const STAGES = [
  { value: PASS_STATUS.GENERATED, label: "Generated" },
  { value: PASS_STATUS.OUT, label: "Out" },
  { value: PASS_STATUS.RETURNED, label: "Returned" },
];

// Special states sit outside the linear Generated -> Out -> Returned
// progression: OVERDUE is an OUT pass past its return time plus grace,
// while EXPIRED and CANCELLED never progress through the stages.
const SPECIAL_STATUSES = {
  [PASS_STATUS.OVERDUE]: { label: "Overdue", currentIndex: 1 },
  [PASS_STATUS.EXPIRED]: { label: "Expired", currentIndex: -1 },
  [PASS_STATUS.CANCELLED]: { label: "Cancelled", currentIndex: -1 },
};

export function getStatusProgress(status) {
  const normalized = String(status ?? "")
    .trim()
    .toUpperCase();

  const stageIndex = STAGES.findIndex((stage) => stage.value === normalized);
  if (stageIndex >= 0) {
    return {
      status: normalized,
      stages: STAGES,
      currentIndex: stageIndex,
      special: null,
      currentLabel: STAGES[stageIndex].label,
    };
  }

  const special = SPECIAL_STATUSES[normalized];
  if (special) {
    return {
      status: normalized,
      stages: STAGES,
      currentIndex: special.currentIndex,
      special: { ...special, value: normalized },
      currentLabel: special.label,
    };
  }

  return {
    status: normalized,
    stages: STAGES,
    currentIndex: -1,
    special: {
      value: normalized || "UNKNOWN",
      label: normalized ? `Unknown status: ${normalized}` : "Status unknown",
    },
    currentLabel: normalized || "Unknown",
  };
}

export default function StatusProgress({ status }) {
  const {
    stages,
    currentIndex,
    special,
    currentLabel,
    status: normalized,
  } = getStatusProgress(status);

  return (
    <div className="status-progress" data-status={normalized || "unknown"}>
      <ol className="steps" aria-label={`Gate pass status: ${currentLabel}`}>
        {stages.map((stage, index) => (
          <li
            key={stage.value}
            className={[
              "step",
              index <= currentIndex ? "step-active" : "",
              special?.value === PASS_STATUS.OVERDUE && stage.value === PASS_STATUS.OUT
                ? "step-overdue"
                : "",
            ]
              .filter(Boolean)
              .join(" ")}
            aria-current={index === currentIndex ? "step" : undefined}
          >
            <span aria-hidden="true">{index + 1}</span>
            {stage.label}
          </li>
        ))}
      </ol>
      {special && (
        <p
          className={`status-progress-note status-progress-${special.value.toLowerCase()}`}
          role="status"
        >
          {special.label}
        </p>
      )}
    </div>
  );
}

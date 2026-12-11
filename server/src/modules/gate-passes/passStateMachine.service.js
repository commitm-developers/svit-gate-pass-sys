import { ERROR_CODES } from "../../constants/errorCodes.js";
import { ALLOWED_PASS_TRANSITIONS, PASS_STATUS_VALUES } from "../../constants/passStatus.js";
import { AppError } from "../../utils/AppError.js";
import { GatePass } from "./gatePass.model.js";

const VALID_STATUSES = new Set(PASS_STATUS_VALUES);

// Status -> document field stamped with the transition time.
const STATUS_TIMESTAMP_FIELDS = Object.freeze({
  OUT: "outAt",
  OVERDUE: "overdueAt",
  RETURNED: "returnedAt",
  EXPIRED: "expiredAt",
  CANCELLED: "cancelledAt",
});

export function canTransition(fromStatus, toStatus) {
  if (!VALID_STATUSES.has(fromStatus) || !VALID_STATUSES.has(toStatus)) {
    return false;
  }
  return ALLOWED_PASS_TRANSITIONS[fromStatus].includes(toStatus);
}

export function assertCanTransition(fromStatus, toStatus) {
  if (!canTransition(fromStatus, toStatus)) {
    throw new AppError(
      409,
      ERROR_CODES.INVALID_STATUS_TRANSITION,
      `Pass cannot move from ${fromStatus} to ${toStatus}`,
    );
  }
}

function timestampUpdate(toStatus, now) {
  const field = STATUS_TIMESTAMP_FIELDS[toStatus];
  return field ? { [field]: now } : {};
}

// The only place pass status changes for a loaded document. Callers
// (create/cancel/scan/cron services) must go through here.
export async function transitionPassStatus(pass, nextStatus, { now = new Date() } = {}) {
  assertCanTransition(pass.status, nextStatus);

  pass.status = nextStatus;
  const field = STATUS_TIMESTAMP_FIELDS[nextStatus];
  if (field) {
    pass[field] = now;
  }
  await pass.save();

  return pass;
}

// Atomic variant for scan confirmations: the update only succeeds if
// the pass is still in `expectedStatus`, so two guards scanning the
// same pass concurrently cannot both confirm an exit/entry. Throws a
// 409 INVALID_STATUS_TRANSITION when the status has already moved (or
// the pass does not exist).
export async function transitionPassStatusAtomically(
  passId,
  expectedStatus,
  nextStatus,
  { now = new Date(), extraFields = {} } = {},
) {
  assertCanTransition(expectedStatus, nextStatus);

  const updated = await GatePass.findOneAndUpdate(
    { _id: passId, status: expectedStatus },
    { $set: { status: nextStatus, ...timestampUpdate(nextStatus, now), ...extraFields } },
    { new: true, runValidators: true },
  );

  if (!updated) {
    throw new AppError(
      409,
      ERROR_CODES.INVALID_STATUS_TRANSITION,
      `Pass cannot move from ${expectedStatus} to ${nextStatus} in its current state`,
    );
  }

  return updated;
}

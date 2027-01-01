import { ERROR_CODES } from "../../constants/errorCodes.js";
import {
  ALLOWED_PASS_TRANSITIONS,
  PASS_STATUS_VALUES,
  TERMINAL_PASS_STATUSES,
} from "../../constants/passStatus.js";
import { AppError } from "../../utils/AppError.js";
import { GatePass } from "./gatePass.model.js";

const VALID_STATUSES = new Set(PASS_STATUS_VALUES);
const TERMINAL_STATUSES = new Set(TERMINAL_PASS_STATUSES);

// Status -> document field stamped with the transition time.
const STATUS_TIMESTAMP_FIELDS = Object.freeze({
  GENERATED: "approvedAt",
  OUT: "outAt",
  OVERDUE: "overdueAt",
  RETURNED: "returnedAt",
  EXPIRED: "expiredAt",
  CANCELLED: "cancelledAt",
  REJECTED: "rejectedAt",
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
  if (TERMINAL_STATUSES.has(nextStatus)) {
    pass.activeKey = undefined;
  }
  await pass.save();

  return pass;
}

// Atomic variant for scan confirmations and cancellations: the update
// only succeeds if the pass is still in `expectedStatus`, so two guards
// scanning the same pass concurrently — or a student cancelling while a
// guard exits it — cannot overwrite each other. Throws a
// 409 INVALID_STATUS_TRANSITION when the status has already moved (or
// the pass does not exist).
export async function transitionPassStatusAtomically(
  passId,
  expectedStatus,
  nextStatus,
  { now = new Date(), extraFields = {} } = {},
) {
  assertCanTransition(expectedStatus, nextStatus);

  const update = {
    $set: { status: nextStatus, ...timestampUpdate(nextStatus, now), ...extraFields },
  };
  if (TERMINAL_STATUSES.has(nextStatus)) {
    update.$unset = { activeKey: "" };
  }

  const updated = await GatePass.findOneAndUpdate({ _id: passId, status: expectedStatus }, update, {
    new: true,
    runValidators: true,
  });

  if (!updated) {
    throw new AppError(
      409,
      ERROR_CODES.INVALID_STATUS_TRANSITION,
      `Pass cannot move from ${expectedStatus} to ${nextStatus} in its current state`,
    );
  }

  return updated;
}

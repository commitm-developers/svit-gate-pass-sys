export const PASS_STATUSES = Object.freeze({
  PENDING: "PENDING",
  GENERATED: "GENERATED",
  OUT: "OUT",
  OVERDUE: "OVERDUE",
  RETURNED: "RETURNED",
  EXPIRED: "EXPIRED",
  CANCELLED: "CANCELLED",
  REJECTED: "REJECTED",
});

export const PASS_STATUS_VALUES = Object.freeze(Object.values(PASS_STATUSES));

// Statuses that count as "active" for the one-active-pass rule
// (GP-BE-02): a student with a pass in any of these cannot create
// another until it is RETURNED, EXPIRED, CANCELLED, or REJECTED.
export const ACTIVE_PASS_STATUSES = Object.freeze([
  PASS_STATUSES.PENDING,
  PASS_STATUSES.GENERATED,
  PASS_STATUSES.OUT,
  PASS_STATUSES.OVERDUE,
]);

// Terminal statuses have no outgoing transitions.
export const TERMINAL_PASS_STATUSES = Object.freeze([
  PASS_STATUSES.RETURNED,
  PASS_STATUSES.EXPIRED,
  PASS_STATUSES.CANCELLED,
  PASS_STATUSES.REJECTED,
]);

// Single source of truth for the pass lifecycle. A newly requested
// pass starts PENDING until an admin approves (GENERATED) or rejects
// (REJECTED) it; a student may also cancel while PENDING.
export const ALLOWED_PASS_TRANSITIONS = Object.freeze({
  [PASS_STATUSES.PENDING]: Object.freeze([
    PASS_STATUSES.GENERATED,
    PASS_STATUSES.REJECTED,
    PASS_STATUSES.CANCELLED,
  ]),
  [PASS_STATUSES.GENERATED]: Object.freeze([
    PASS_STATUSES.OUT,
    PASS_STATUSES.EXPIRED,
    PASS_STATUSES.CANCELLED,
  ]),
  [PASS_STATUSES.OUT]: Object.freeze([PASS_STATUSES.RETURNED, PASS_STATUSES.OVERDUE]),
  [PASS_STATUSES.OVERDUE]: Object.freeze([PASS_STATUSES.RETURNED]),
  [PASS_STATUSES.RETURNED]: Object.freeze([]),
  [PASS_STATUSES.EXPIRED]: Object.freeze([]),
  [PASS_STATUSES.CANCELLED]: Object.freeze([]),
  [PASS_STATUSES.REJECTED]: Object.freeze([]),
});

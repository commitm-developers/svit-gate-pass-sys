export const PASS_STATUSES = Object.freeze({
  GENERATED: "GENERATED",
  OUT: "OUT",
  OVERDUE: "OVERDUE",
  RETURNED: "RETURNED",
  EXPIRED: "EXPIRED",
  CANCELLED: "CANCELLED",
});

export const PASS_STATUS_VALUES = Object.freeze(Object.values(PASS_STATUSES));

// Statuses that count as "active" for the one-active-pass rule
// (GP-BE-02): a student with a pass in any of these cannot create
// another until it is RETURNED, EXPIRED, or CANCELLED.
export const ACTIVE_PASS_STATUSES = Object.freeze([
  PASS_STATUSES.GENERATED,
  PASS_STATUSES.OUT,
  PASS_STATUSES.OVERDUE,
]);

// Terminal statuses have no outgoing transitions.
export const TERMINAL_PASS_STATUSES = Object.freeze([
  PASS_STATUSES.RETURNED,
  PASS_STATUSES.EXPIRED,
  PASS_STATUSES.CANCELLED,
]);

// Single source of truth for the pass lifecycle. ASSUMPTION (confirm
// against the PRD lifecycle): a GENERATED pass can go OUT (exit scan),
// EXPIRED (never used), or CANCELLED (student/admin cancel); an OUT
// pass can be RETURNED (entry scan) or flagged OVERDUE (cron); an
// OVERDUE pass can still be RETURNED (late entry). Nothing else moves.
export const ALLOWED_PASS_TRANSITIONS = Object.freeze({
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
});

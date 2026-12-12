// Mirrors the backend pass lifecycle (server/src/constants/passStatus.js).
export const PASS_STATUS = Object.freeze({
  GENERATED: "GENERATED",
  OUT: "OUT",
  OVERDUE: "OVERDUE",
  RETURNED: "RETURNED",
  EXPIRED: "EXPIRED",
  CANCELLED: "CANCELLED",
});

export const PASS_STATUS_VALUES = Object.freeze(Object.values(PASS_STATUS));

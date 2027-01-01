// IST (Asia/Kolkata) date helpers shared by services and jobs.
// India has no DST, so the offset is always +05:30. Pass timestamps are
// stored in UTC; calendar-day rules must be evaluated in IST regardless
// of the server's local timezone.

export const IST_TIME_ZONE = "Asia/Kolkata";
export const IST_OFFSET = "+05:30";

const DATE_KEY_FORMATTER = new Intl.DateTimeFormat("en-CA", {
  timeZone: IST_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export function istDateKey(date = new Date()) {
  const value = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(value.getTime())) {
    throw new RangeError(`Expected a valid date, got ${date}`);
  }
  return DATE_KEY_FORMATTER.format(value);
}

export function addDaysToDateKey(dateKey, days) {
  const [year, month, day] = dateKey.split("-").map(Number);
  const shifted = new Date(Date.UTC(year, month - 1, day + days));
  const y = shifted.getUTCFullYear();
  const m = String(shifted.getUTCMonth() + 1).padStart(2, "0");
  const d = String(shifted.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function istDayStartInstant(dateKey) {
  return new Date(`${dateKey}T00:00:00${IST_OFFSET}`);
}

export function istDayEndInstant(dateKey) {
  return new Date(`${dateKey}T23:59:59.999${IST_OFFSET}`);
}

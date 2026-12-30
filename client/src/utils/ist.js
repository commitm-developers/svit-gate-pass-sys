export const IST_TIME_ZONE = "Asia/Kolkata";
const IST_OFFSET = "+05:30";

// datetime-local values have no timezone; the app treats them as IST
// regardless of the device timezone.
export function parseIstDateTimeLocal(value) {
  if (!value) return null;
  const trimmed = String(value).trim();
  if (!trimmed) return null;

  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(trimmed)) {
    return new Date(`${trimmed}:00${IST_OFFSET}`);
  }
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?$/.test(trimmed)) {
    return new Date(`${trimmed}${IST_OFFSET}`);
  }
  return new Date(trimmed);
}

export function istDayStartISO(dateKey) {
  return new Date(`${dateKey}T00:00:00.000${IST_OFFSET}`).toISOString();
}

export function istDayEndISO(dateKey) {
  return new Date(`${dateKey}T23:59:59.999${IST_OFFSET}`).toISOString();
}

// Formats an instant as a datetime-local input value in IST.
export function toIstDateTimeInputValue(value) {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: IST_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const part = (type) => parts.find((item) => item.type === type)?.value || "";
  return `${part("year")}-${part("month")}-${part("day")}T${part("hour")}:${part("minute")}`;
}

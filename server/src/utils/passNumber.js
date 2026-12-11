// Pass numbers look like GP-2601-0042: "GP", the 2-digit year and
// 2-digit month of issue, then a zero-padded monthly sequence using
// at least 4 digits (sequences above 9999 simply grow longer).

export function passNumberMonthKey(date) {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) {
    throw new RangeError(`Pass date must be a valid Date, got ${date}`);
  }
  const year = String(date.getFullYear()).slice(-2).padStart(2, "0");
  const month = String(date.getMonth() + 1).padStart(2, "0");
  return `${year}${month}`;
}

export function formatPassNumber(date, sequence) {
  if (!Number.isInteger(sequence) || sequence < 1) {
    throw new RangeError(`Pass sequence must be a positive integer, got ${sequence}`);
  }
  return `GP-${passNumberMonthKey(date)}-${String(sequence).padStart(4, "0")}`;
}

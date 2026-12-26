import { once } from "node:events";
import { env } from "../../config/env.js";
import { ERROR_CODES } from "../../constants/errorCodes.js";
import { ROLES } from "../../constants/roles.js";
import { User } from "../auth/user.model.js";
import { GatePass } from "../gate-passes/gatePass.model.js";
import { PASS_STATUSES, PASS_STATUS_VALUES } from "../../constants/passStatus.js";
import { StudentProfile } from "../students/studentProfile.model.js";
import { withFreshSignedUrl } from "../students/student.service.js";
import { AppError } from "../../utils/AppError.js";

const IST_TIME_ZONE = "Asia/Kolkata";
const WEEK_DAYS = 7;
const MONTH_DAYS = 30;
export const TIMELINE_LIMIT = 20;

// Day buckets are IST calendar days (students are in India), while
// pass timestamps are stored in UTC. dateStyle en-CA renders YYYY-MM-DD.
function istDateKey(date) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: IST_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

function addDaysToDateKey(dateKey, days) {
  const [year, month, day] = dateKey.split("-").map(Number);
  const shifted = new Date(Date.UTC(year, month - 1, day + days));
  const y = shifted.getUTCFullYear();
  const m = String(shifted.getUTCMonth() + 1).padStart(2, "0");
  const d = String(shifted.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function istDayStartInstant(dateKey) {
  // India has no DST, so +05:30 is fixed year-round.
  return new Date(`${dateKey}T00:00:00+05:30`);
}

function buildDailySeries(passes, endDateKey, dayCount) {
  const startDateKey = addDaysToDateKey(endDateKey, -(dayCount - 1));
  const countsByDate = new Map();

  for (const pass of passes) {
    if (!pass.createdAt) continue;
    const key = istDateKey(new Date(pass.createdAt));
    countsByDate.set(key, (countsByDate.get(key) || 0) + 1);
  }

  return Array.from({ length: dayCount }, (_, index) => {
    const date = addDaysToDateKey(startDateKey, index);
    return { date, count: countsByDate.get(date) || 0 };
  });
}

function getActualInAt(pass) {
  // actualInAt lands with SCAN-BE-03; until then the state-machine
  // returnedAt stamp is the actual entry moment.
  return pass.actualInAt || pass.returnedAt || null;
}

function isLateReturn(pass, graceMs) {
  if (pass.status !== PASS_STATUSES.RETURNED || !pass.expectedReturnAt) {
    return false;
  }

  const actualInAt = getActualInAt(pass);
  if (!actualInAt) return false;

  return new Date(actualInAt).getTime() > new Date(pass.expectedReturnAt).getTime() + graceMs;
}

function toTimelineEntry(pass) {
  return {
    id: String(pass._id || pass.id),
    passNumber: pass.passNumber || "",
    status: pass.status,
    purpose: pass.purpose || "",
    plannedOutAt: pass.validFrom || null,
    plannedInAt: pass.expectedReturnAt || null,
    actualOutAt: pass.actualOutAt || pass.outAt || null,
    actualInAt: getActualInAt(pass),
    validTo: pass.validTo || null,
  };
}

// Pure aggregation over one student's passes (newest first). Windows
// are rolling IST-day windows ending today: week = last 7 days,
// month = last 30 days, both aligned with the daily series below.
export function getStudentStats({
  passes = [],
  now = new Date(),
  graceMs = env.passOverdueGraceMs,
}) {
  const todayKey = istDateKey(now);
  const weekStartKey = addDaysToDateKey(todayKey, -(WEEK_DAYS - 1));
  const monthStartKey = addDaysToDateKey(todayKey, -(MONTH_DAYS - 1));
  const weekStart = istDayStartInstant(weekStartKey);
  const monthStart = istDayStartInstant(monthStartKey);

  let thisWeek = 0;
  let thisMonth = 0;
  let lateReturns = 0;

  for (const pass of passes) {
    const createdAt = pass.createdAt ? new Date(pass.createdAt) : null;
    if (createdAt) {
      if (createdAt >= weekStart) thisWeek += 1;
      if (createdAt >= monthStart) thisMonth += 1;
    }
    if (isLateReturn(pass, graceMs)) {
      lateReturns += 1;
    }
  }

  return {
    totals: {
      allTime: passes.length,
      thisWeek,
      thisMonth,
      lateReturns,
    },
    weeklySeries: buildDailySeries(passes, todayKey, WEEK_DAYS),
    monthlySeries: buildDailySeries(passes, todayKey, MONTH_DAYS),
    timeline: passes.slice(0, TIMELINE_LIMIT).map(toTimelineEntry),
  };
}

// Calendar IST period starts for the admin/security summary: today,
// the current week (Monday-start), the current month, and the
// current year. ASSUMPTION (confirm against PRD): calendar periods,
// unlike the rolling windows in getStudentStats above.
function getCalendarPeriodStarts(now) {
  const todayKey = istDateKey(now);
  const [year, month, day] = todayKey.split("-").map(Number);
  const weekday = new Date(Date.UTC(year, month - 1, day)).getUTCDay(); // 0=Sun..6=Sat
  const daysSinceMonday = (weekday + 6) % 7;
  const monthPart = String(month).padStart(2, "0");

  return {
    today: istDayStartInstant(todayKey),
    thisWeek: istDayStartInstant(addDaysToDateKey(todayKey, -daysSinceMonday)),
    thisMonth: istDayStartInstant(`${year}-${monthPart}-01`),
    thisYear: istDayStartInstant(`${year}-01-01`),
  };
}

// Pure aggregation for the admin/security summary. There is no
// settings module yet, so strength is the active student count
// passed in by the caller; present = strength - currently out
// (OUT or OVERDUE passes), clamped at 0 for inconsistent data such
// as a student deactivated while out.
export function buildDashboardSummary({ strength = 0, passes = [], now = new Date() }) {
  const starts = getCalendarPeriodStarts(now);
  const currentlyOutStatuses = new Set([PASS_STATUSES.OUT, PASS_STATUSES.OVERDUE]);

  let currentlyOut = 0;
  const periods = { today: 0, thisWeek: 0, thisMonth: 0, thisYear: 0 };

  for (const pass of passes) {
    if (currentlyOutStatuses.has(pass.status)) {
      currentlyOut += 1;
    }
    if (!pass.createdAt) continue;
    const createdAt = new Date(pass.createdAt);
    if (createdAt >= starts.today) periods.today += 1;
    if (createdAt >= starts.thisWeek) periods.thisWeek += 1;
    if (createdAt >= starts.thisMonth) periods.thisMonth += 1;
    if (createdAt >= starts.thisYear) periods.thisYear += 1;
  }

  return {
    strength,
    present: Math.max(0, strength - currentlyOut),
    currentlyOut,
    periods,
    generatedAt: now,
  };
}

export async function getDashboardSummary({ now = new Date() } = {}) {
  const strength = await User.countDocuments({
    role: ROLES.STUDENT,
    isActive: true,
  });
  const passes = await GatePass.find({}).select("status createdAt").lean();

  return buildDashboardSummary({ strength, passes, now });
}

function compareCurrentlyOut(a, b) {
  // OVERDUE first, then earliest expected return (longest overdue
  // first within each group), then newest pass as a stable tie-break.
  const rank = (pass) => (pass.status === PASS_STATUSES.OVERDUE ? 0 : 1);
  const rankDiff = rank(a) - rank(b);
  if (rankDiff !== 0) return rankDiff;

  const aDue = a.expectedReturnAt
    ? new Date(a.expectedReturnAt).getTime()
    : Number.MAX_SAFE_INTEGER;
  const bDue = b.expectedReturnAt
    ? new Date(b.expectedReturnAt).getTime()
    : Number.MAX_SAFE_INTEGER;
  if (aDue !== bDue) return aDue - bDue;

  const aCreated = a.createdAt ? new Date(a.createdAt).getTime() : 0;
  const bCreated = b.createdAt ? new Date(b.createdAt).getTime() : 0;
  return bCreated - aCreated;
}

// Pure mapping for the currently-out list (DASH-BE-03): OUT and
// OVERDUE passes with the student's photo/room, destination, and
// planned/actual times. `destination` mirrors `purpose`, matching
// the scan-card convention until the create-pass contract splits them.
export function buildCurrentlyOutList({
  passes = [],
  usersById = new Map(),
  profilesByUser = new Map(),
}) {
  const sorted = [...passes].sort(compareCurrentlyOut);

  const students = sorted.map((pass) => {
    const studentId = String(pass.student);
    const user = usersById.get(studentId);
    const profile = profilesByUser.get(studentId);

    const freshLivePhoto = withFreshSignedUrl(profile?.livePhoto, "image");

    return {
      id: String(pass._id || pass.id),
      passNumber: pass.passNumber || "",
      status: pass.status,
      studentId,
      studentName: user?.name || profile?.fullName || "",
      username: user?.username || "",
      enrollmentNo: profile?.enrollmentNumber || "",
      photoUrl: freshLivePhoto?.url || "",
      hostelBlock: profile?.hostelBlock || "",
      roomNumber: profile?.roomNumber || "",
      destination: pass.destination || pass.purpose || "",
      purpose: pass.purpose || "",
      plannedOutAt: pass.validFrom || null,
      actualOutAt: pass.actualOutAt || pass.outAt || null,
      expectedReturnAt: pass.expectedReturnAt || null,
      validTo: pass.validTo || null,
    };
  });

  return {
    count: students.length,
    overdueCount: students.filter((s) => s.status === PASS_STATUSES.OVERDUE).length,
    outCount: students.filter((s) => s.status === PASS_STATUSES.OUT).length,
    students,
  };
}

// Three bounded lean queries (passes, users, profiles) joined in
// memory — no per-student queries, keeping the response fast.
export async function getCurrentlyOutList() {
  const passes = await GatePass.find({
    status: { $in: [PASS_STATUSES.OUT, PASS_STATUSES.OVERDUE] },
  })
    .select(
      "student passNumber purpose status validFrom expectedReturnAt validTo actualOutAt outAt createdAt",
    )
    .lean();

  if (passes.length === 0) {
    return buildCurrentlyOutList({ passes: [] });
  }

  const studentIds = [...new Set(passes.map((pass) => String(pass.student)))];
  const [users, profiles] = await Promise.all([
    User.find({ _id: { $in: studentIds } })
      .select("name username")
      .lean(),
    StudentProfile.find({ user: { $in: studentIds } })
      .select("user fullName enrollmentNumber hostelBlock roomNumber livePhoto")
      .lean(),
  ]);

  return buildCurrentlyOutList({
    passes,
    usersById: new Map(users.map((user) => [String(user._id), user])),
    profilesByUser: new Map(profiles.map((profile) => [String(profile.user), profile])),
  });
}

const EXPORT_DATE_KEY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function parseExportDateKey(value, fieldName) {
  if (!EXPORT_DATE_KEY_PATTERN.test(value)) {
    throw new AppError(400, ERROR_CODES.INVALID_VALUE, `${fieldName} must be a YYYY-MM-DD date`);
  }

  const [year, month, day] = value.split("-").map(Number);
  const probe = new Date(Date.UTC(year, month - 1, day));
  if (
    probe.getUTCFullYear() !== year ||
    probe.getUTCMonth() !== month - 1 ||
    probe.getUTCDate() !== day
  ) {
    throw new AppError(400, ERROR_CODES.INVALID_VALUE, `${fieldName} is not a real date`);
  }

  return value;
}

// Builds the Mongo filter for the CSV export (DASH-BE-04). `from` and
// `to` are IST calendar dates applied to createdAt with `to`
// inclusive (implemented as < next IST day); either side may be
// omitted. `status` must be a known pass status when given.
export function buildGatePassExportFilter({ from, to, status } = {}) {
  const filter = {};

  if (status) {
    const normalizedStatus = String(status).toUpperCase();
    if (!PASS_STATUS_VALUES.includes(normalizedStatus)) {
      throw new AppError(
        400,
        ERROR_CODES.INVALID_VALUE,
        `status must be one of: ${PASS_STATUS_VALUES.join(", ")}`,
      );
    }
    filter.status = normalizedStatus;
  }

  const fromKey = from ? parseExportDateKey(String(from), "from") : null;
  const toKey = to ? parseExportDateKey(String(to), "to") : null;

  if (fromKey && toKey && fromKey > toKey) {
    throw new AppError(400, ERROR_CODES.INVALID_VALUE, "from must be on or before to");
  }

  if (fromKey || toKey) {
    filter.createdAt = {};
    if (fromKey) filter.createdAt.$gte = istDayStartInstant(fromKey);
    if (toKey) filter.createdAt.$lt = istDayStartInstant(addDaysToDateKey(toKey, 1));
  }

  return filter;
}

export const GATE_PASS_CSV_HEADERS = Object.freeze([
  "passNumber",
  "student",
  "purpose",
  "status",
  "validFrom",
  "expectedReturnAt",
  "validTo",
  "actualOutAt",
  "outAt",
  "returnedAt",
  "createdAt",
]);

function escapeCsvValue(value) {
  if (value === null || value === undefined) return "";
  let text = value instanceof Date ? value.toISOString() : String(value);
  // Neutralize spreadsheet formula injection (OWASP CSV injection).
  if (/^[=+\-@\t\r]/.test(text)) {
    text = `'${text}`;
  }
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function formatGatePassCsvRow(pass) {
  return GATE_PASS_CSV_HEADERS.map((header) =>
    escapeCsvValue(header === "student" ? pass.student : pass[header]),
  ).join(",");
}

// Streams matching passes as CSV via a Mongoose cursor so large
// ranges never load into memory; honors writable backpressure.
export async function streamGatePassExportCsv(filter, writable) {
  writable.write(`${GATE_PASS_CSV_HEADERS.join(",")}\r\n`);

  const cursor = GatePass.find(filter)
    .select(GATE_PASS_CSV_HEADERS.join(" "))
    .sort({ createdAt: 1 })
    .cursor();

  for await (const pass of cursor) {
    if (!writable.write(`${formatGatePassCsvRow(pass)}\r\n`)) {
      await once(writable, "drain");
    }
  }

  writable.end();
}

export async function getStudentStatsForUser(userId, { now = new Date() } = {}) {
  const passes = await GatePass.find({ student: userId })
    .select(
      "passNumber status purpose validFrom expectedReturnAt validTo actualOutAt actualInAt outAt returnedAt createdAt",
    )
    .sort({ createdAt: -1 })
    .lean();

  return getStudentStats({ passes, now });
}

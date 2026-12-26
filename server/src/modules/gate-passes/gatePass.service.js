import { env } from "../../config/env.js";
import { ERROR_CODES } from "../../constants/errorCodes.js";
import { ACTIVE_PASS_STATUSES, PASS_STATUSES } from "../../constants/passStatus.js";
import { ROLES } from "../../constants/roles.js";
import { AppError } from "../../utils/AppError.js";
import { formatPassNumber, passNumberMonthKey } from "../../utils/passNumber.js";
import { getOwnProfile } from "../students/student.service.js";
import { GatePass } from "./gatePass.model.js";
import { PassCounter } from "./passCounter.model.js";
import { transitionPassStatusAtomically } from "./passStateMachine.service.js";
import { signQrToken } from "./qr.service.js";

// Allocates the next pass number for the date's month (GP-YYMM-####).
// The monthly counter is bumped with an atomic $inc + upsert, so
// concurrent requests can never receive the same number; the unique
// index on GatePass.passNumber is the backstop.
export async function generatePassNumber(date = new Date()) {
  const monthKey = passNumberMonthKey(date);

  let counter;
  try {
    counter = await PassCounter.findOneAndUpdate(
      { monthKey },
      { $inc: { sequence: 1 } },
      { upsert: true, new: true, setDefaultsOnInsert: true },
    );
  } catch (error) {
    // Two concurrent first-of-month upserts can both try to insert the
    // counter document; the loser gets a duplicate-key error. The
    // winner's document exists now, so retry as a plain $inc update.
    if (!error || error.code !== 11000) {
      throw error;
    }
    counter = await PassCounter.findOneAndUpdate(
      { monthKey },
      { $inc: { sequence: 1 } },
      { new: true },
    );
  }

  return formatPassNumber(date, counter.sequence);
}

// Convenience used by the create-pass API (GP-BE-02): build and save a
// GENERATED pass with a freshly allocated pass number.
export async function createGatePass({
  student,
  purpose = "",
  validFrom = null,
  validTo = null,
  expectedReturnAt = null,
  activeKey = undefined,
}) {
  // The pass number's month is the issue month (today), even when the
  // pass is created in advance for a future validFrom date.
  const passNumber = await generatePassNumber();

  const fields = {
    passNumber,
    student,
    purpose,
    validFrom,
    validTo,
    expectedReturnAt,
  };
  if (activeKey !== undefined) {
    fields.activeKey = activeKey;
  }

  return GatePass.create(fields);
}

// Create-pass API logic (GP-BE-02). The route validator guarantees
// outTime is in the future and inTime is after outTime; this service
// enforces the profile-complete (403) and one-active-pass (409) rules,
// then issues the pass and its QR token. The QR window ends at the
// expected return time plus the overdue grace period — the same moment
// the cron job would flag an OUT pass OVERDUE (see passExpiry.job.js).
export async function createPassForStudent({ studentId, purpose = "", outTime, inTime }) {
  const profile = await getOwnProfile({ id: studentId });
  if (!profile.isComplete) {
    throw new AppError(
      403,
      ERROR_CODES.PROFILE_INCOMPLETE,
      "Complete your profile before creating a gate pass",
    );
  }
  if (env.requireProfileVerification && profile.verificationStatus !== "VERIFIED") {
    throw new AppError(
      403,
      ERROR_CODES.PROFILE_NOT_VERIFIED,
      "Your profile must be verified by an admin before creating a gate pass",
    );
  }

  // Fast path: reject before allocating a pass number when an active
  // pass already exists. The unique activeKey index below is the real
  // guard for two simultaneous requests both passing this check.
  const activePass = await GatePass.findOne({
    student: studentId,
    status: { $in: ACTIVE_PASS_STATUSES },
  })
    .select("_id passNumber status")
    .lean();
  if (activePass) {
    throw new AppError(409, ERROR_CODES.ACTIVE_PASS_EXISTS, "You already have an active gate pass");
  }

  const validTo = new Date(inTime.getTime() + env.passOverdueGraceMs);
  let pass;
  try {
    pass = await createGatePass({
      student: studentId,
      purpose,
      validFrom: outTime,
      validTo,
      expectedReturnAt: inTime,
      activeKey: String(studentId),
    });
  } catch (error) {
    const isActiveKeyDuplicate =
      error?.code === 11000 &&
      (error?.keyPattern?.activeKey ||
        String(error?.message || "").includes("unique_active_pass_per_student") ||
        String(error?.message || "").includes("activeKey"));
    if (isActiveKeyDuplicate) {
      throw new AppError(
        409,
        ERROR_CODES.ACTIVE_PASS_EXISTS,
        "You already have an active gate pass",
      );
    }
    throw error;
  }

  const { token: qrToken } = signQrToken({
    passId: pass.id,
    validFrom: pass.validFrom,
    validTo: pass.validTo,
  });

  return { pass: pass.toJSON(), qrToken };
}

// --- List / detail / cancel (GP-BE-04) ---

function passNotFoundError() {
  return new AppError(404, ERROR_CODES.NOT_FOUND, "Gate pass not found");
}

export async function listPassesForUser({
  requesterId,
  role,
  status,
  from,
  to,
  page = 1,
  limit = 20,
  studentId,
}) {
  const query = {};

  // Students only ever see their own passes; staff may filter by
  // student, otherwise they see every pass.
  if (role === ROLES.STUDENT) {
    query.student = requesterId;
  } else if (studentId) {
    query.student = studentId;
  }

  if (status) {
    query.status = status;
  }
  if (from || to) {
    query.createdAt = {};
    if (from) query.createdAt.$gte = from;
    if (to) query.createdAt.$lte = to;
  }

  const skip = (page - 1) * limit;
  const [passes, total] = await Promise.all([
    GatePass.find(query).sort({ createdAt: -1 }).skip(skip).limit(limit),
    GatePass.countDocuments(query),
  ]);

  return {
    passes: passes.map((pass) => pass.toJSON()),
    pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
  };
}

async function loadPassForUser({ requesterId, role, passId }) {
  const pass = await GatePass.findById(passId);
  if (!pass) {
    throw passNotFoundError();
  }
  // Students get a plain 404 for other students' passes, so pass
  // existence/ownership is not leaked across accounts.
  if (role === ROLES.STUDENT && String(pass.student) !== String(requesterId)) {
    throw passNotFoundError();
  }
  return pass;
}

export async function getPassForUser({ requesterId, role, passId }) {
  const pass = await loadPassForUser({ requesterId, role, passId });
  return pass.toJSON();
}

export async function cancelPassForUser({ requesterId, role, passId }) {
  const pass = await loadPassForUser({ requesterId, role, passId });

  // Cancel with a conditional status filter so a concurrent exit scan
  // (GENERATED -> OUT) either wins cleanly or sees the cancellation.
  // Only GENERATED passes can cancel; transitionPassStatusAtomically
  // throws 409 INVALID_STATUS_TRANSITION for every other state.
  const cancelled = await transitionPassStatusAtomically(
    pass.id,
    pass.status,
    PASS_STATUSES.CANCELLED,
  );

  return cancelled.toJSON();
}

import mongoose from "mongoose";
import { env } from "../../config/env.js";
import { ERROR_CODES } from "../../constants/errorCodes.js";
import { ACTIVE_PASS_STATUSES, PASS_STATUSES } from "../../constants/passStatus.js";
import { ROLES } from "../../constants/roles.js";
import { AppError } from "../../utils/AppError.js";
import { User } from "../auth/user.model.js";
import { StudentProfile } from "../students/studentProfile.model.js";
import { withFreshSignedUrl } from "../students/student.service.js";
import { GatePass } from "./gatePass.model.js";
import { recordScanLog } from "./scanLog.service.js";
import { transitionPassStatusAtomically } from "./passStateMachine.service.js";
import { verifyQrToken } from "./qr.service.js";

// Read-only scan verification (SCAN-BE-01): authenticate the QR token,
// load the pass, and return the student card the guard checks before
// confirming exit/entry. This never changes pass status — the confirm
// endpoints (SCAN-BE-02/03) do that through the state machine.
//
// allowedAction tells the guard which confirm action applies next:
// a GENERATED pass may exit; an OUT (or OVERDUE) pass may enter.
// Terminal passes are rejected with distinct codes instead of a card.

const ALLOWED_ACTION_BY_STATUS = Object.freeze({
  [PASS_STATUSES.GENERATED]: "exit",
  [PASS_STATUSES.OUT]: "entry",
  [PASS_STATUSES.OVERDUE]: "entry",
});

// An expired QR token may still be used to verify/confirm a late return
// for a pass that already exited (OUT/OVERDUE). It can never authorise
// an exit, and every other status keeps the normal QR_EXPIRED error.
const LATE_RETURN_STATUSES = new Set([PASS_STATUSES.OUT, PASS_STATUSES.OVERDUE]);

function invalidQrError() {
  return new AppError(401, ERROR_CODES.QR_INVALID, "Invalid QR code");
}

function withScanContext(error, passId, passStatus) {
  error.passId = passId;
  error.passStatus = passStatus;
  return error;
}

function assertPassScannable(pass) {
  if (pass.status === PASS_STATUSES.RETURNED) {
    throw withScanContext(
      new AppError(409, ERROR_CODES.PASS_ALREADY_USED, "This gate pass has already been used"),
      String(pass._id),
      pass.status,
    );
  }
  if (pass.status === PASS_STATUSES.EXPIRED) {
    throw withScanContext(
      new AppError(409, ERROR_CODES.PASS_EXPIRED, "This gate pass has expired"),
      String(pass._id),
      pass.status,
    );
  }
  if (pass.status === PASS_STATUSES.CANCELLED) {
    throw withScanContext(
      new AppError(409, ERROR_CODES.PASS_CANCELLED, "This gate pass has been cancelled"),
      String(pass._id),
      pass.status,
    );
  }
}

async function buildStudentCard(pass) {
  const [studentUser, profile] = await Promise.all([
    User.findById(pass.student),
    StudentProfile.findOne({ user: pass.student }).lean(),
  ]);
  if (!studentUser) {
    throw withScanContext(
      new AppError(404, ERROR_CODES.NOT_FOUND, "Student for this gate pass was not found"),
      String(pass._id),
      pass.status,
    );
  }

  const studentDoc = studentUser.toJSON();
  const freshLivePhoto = withFreshSignedUrl(profile?.livePhoto, "image");

  return {
    pass: pass.toJSON(),
    student: {
      id: studentDoc.id,
      studentId: studentDoc.id,
      name: studentDoc.name || "",
      email: studentDoc.email || "",
      username: studentDoc.username || "",
      photoUrl: freshLivePhoto?.url || "",
      roomNo: profile?.roomNumber || "",
      hostelName: profile?.hostelBlock || "",
      enrollmentNo: profile?.enrollmentNumber || "",
      branch: profile?.department || "",
    },
    // Flat mirrors of the pass fields for the current scanner card
    // (SCAN-FE-02 will consume the nested pass/student objects).
    // ASSUMPTION: the current GatePass model has a single `purpose`
    // text, so destination and reason both map from it until the
    // create-pass contract splits them.
    status: pass.status,
    reason: pass.purpose || "",
    destination: pass.destination || pass.purpose || "",
    allowedAction: ALLOWED_ACTION_BY_STATUS[pass.status],
  };
}

const PASS_NUMBER_PATTERN = /^GP-\d{4}-\d{4}$/i;

export async function verifyPassForScan({
  code,
  guardId = null,
  ipAddress = null,
  logAction = "verify",
}) {
  let passIdForLog = null;
  let passStatusForLog = "";
  try {
    const trimmedCode = String(code || "").trim();
    let pass;
    let tokenNotBefore = null;
    let expiredToken = false;

    if (PASS_NUMBER_PATTERN.test(trimmedCode)) {
      pass = await GatePass.findOne({ passNumber: trimmedCode.toUpperCase() });
      if (!pass) {
        throw new AppError(404, ERROR_CODES.NOT_FOUND, "Gate pass not found");
      }
      assertPassScannable(pass);
      if (pass.validFrom && pass.validFrom.getTime() > Date.now()) {
        throw withScanContext(
          new AppError(401, ERROR_CODES.QR_NOT_YET_VALID, "QR code is not yet valid"),
          pass._id,
          pass.status,
        );
      }
      if (pass.validTo && pass.validTo.getTime() < Date.now()) {
        if (LATE_RETURN_STATUSES.has(pass.status)) {
          expiredToken = true;
        } else {
          throw withScanContext(
            new AppError(401, ERROR_CODES.QR_EXPIRED, "QR code has expired"),
            pass._id,
            pass.status,
          );
        }
      }
    } else {
      // Signature + expiry (ignoring nbf for a moment so a cancelled or
      // otherwise non-scannable future pass surfaces PASS_CANCELLED / etc.
      // instead of QR_NOT_YET_VALID). Expired tokens get a
      // verified-signature fallback so a late return is not blocked
      // purely because the QR validity window has passed.
      let verified;
      try {
        verified = verifyQrToken(trimmedCode, { ignoreNotBefore: true });
      } catch (error) {
        if (error?.code !== ERROR_CODES.QR_EXPIRED) {
          throw error;
        }
        verified = verifyQrToken(trimmedCode, {
          ignoreExpiration: true,
          ignoreNotBefore: true,
        });
        expiredToken = true;
      }

      if (!mongoose.Types.ObjectId.isValid(verified.passId)) {
        throw invalidQrError();
      }

      pass = await GatePass.findById(verified.passId);
      if (!pass) {
        if (expiredToken) {
          throw new AppError(401, ERROR_CODES.QR_EXPIRED, "QR code has expired");
        }
        throw withScanContext(
          new AppError(404, ERROR_CODES.NOT_FOUND, "Gate pass not found"),
          verified.passId,
          "",
        );
      }

      if (expiredToken && !LATE_RETURN_STATUSES.has(pass.status)) {
        throw withScanContext(
          new AppError(401, ERROR_CODES.QR_EXPIRED, "QR code has expired"),
          String(pass._id),
          pass.status,
        );
      }

      assertPassScannable(pass);
      tokenNotBefore = verified.notBefore;
    }

    if (tokenNotBefore && tokenNotBefore.getTime() > Date.now()) {
      throw withScanContext(
        new AppError(401, ERROR_CODES.QR_NOT_YET_VALID, "QR code is not yet valid"),
        pass._id,
        pass.status,
      );
    }

    const card = await buildStudentCard(pass);
    if (expiredToken) {
      card.qrExpired = true;
    }

    passIdForLog = String(pass._id);
    passStatusForLog = pass.status;
    if (logAction && guardId) {
      await recordScanLog({
        passId: passIdForLog,
        actorId: guardId,
        action: logAction,
        result: "success",
        passStatus: passStatusForLog,
        ipAddress,
      });
    }

    return card;
  } catch (error) {
    if (logAction && guardId) {
      await recordScanLog({
        passId: error.passId || passIdForLog || null,
        actorId: guardId,
        action: logAction,
        result: "rejected",
        reason: error.code || ERROR_CODES.INTERNAL_ERROR,
        passStatus: error.passStatus || passStatusForLog || "",
        ipAddress,
      });
    }
    throw error;
  }
}

// Confirm exit (SCAN-BE-02): re-verify the token, then move the pass
// GENERATED -> OUT with a single atomic update that also stamps
// actualOutAt and the confirming guard. A second call — sequential or
// concurrent — is rejected PASS_ALREADY_USED: sequentially via the
// allowedAction check, concurrently via the atomic status filter.
export async function confirmExitForScan({ code, guardId, ipAddress = null }) {
  let passIdForLog = null;
  let passStatusForLog = "";
  try {
    const card = await verifyPassForScan({ code, logAction: null });
    passIdForLog = card.pass.id;
    passStatusForLog = card.status;

    if (card.allowedAction !== "exit") {
      throw new AppError(
        409,
        ERROR_CODES.PASS_ALREADY_USED,
        "This gate pass has already been used to exit campus",
      );
    }

    const now = new Date();
    let updated;
    try {
      updated = await transitionPassStatusAtomically(
        card.pass.id,
        PASS_STATUSES.GENERATED,
        PASS_STATUSES.OUT,
        { now, extraFields: { actualOutAt: now, exitedBy: guardId } },
      );
    } catch (error) {
      if (error?.code === ERROR_CODES.INVALID_STATUS_TRANSITION) {
        throw new AppError(
          409,
          ERROR_CODES.PASS_ALREADY_USED,
          "This gate pass has already been used to exit campus",
        );
      }
      throw error;
    }

    await recordScanLog({
      passId: updated.id,
      actorId: guardId,
      action: "exit",
      result: "success",
      passStatus: updated.status,
      ipAddress,
    });

    return {
      ...card,
      pass: updated.toJSON(),
      status: updated.status,
      allowedAction: "entry",
    };
  } catch (error) {
    await recordScanLog({
      passId: error.passId || passIdForLog || null,
      actorId: guardId,
      action: "exit",
      result: "rejected",
      reason: error.code || ERROR_CODES.INTERNAL_ERROR,
      passStatus: error.passStatus || passStatusForLog || "",
      ipAddress,
    });
    throw error;
  }
}

// Confirm entry (SCAN-BE-03): re-verify the token, then move the pass
// OUT/OVERDUE -> RETURNED with a single atomic update stamping
// actualInAt, the confirming guard, and isLate (actual entry after
// expectedReturnAt + grace). Afterwards the same token is rejected
// by verify as PASS_ALREADY_USED. If the status flips between verify
// and confirm (e.g. the cron flags OVERDUE at the deadline), one
// retry re-reads the status and confirms against the fresh one.
export async function confirmEntryForScan({ code, guardId, now = new Date(), ipAddress = null }) {
  let passIdForLog = null;
  let passStatusForLog = "";
  try {
    const card = await verifyPassForScan({ code, logAction: null });
    passIdForLog = card.pass.id;
    passStatusForLog = card.status;

    if (card.allowedAction !== "entry") {
      throw new AppError(
        409,
        ERROR_CODES.INVALID_STATUS_TRANSITION,
        "Gate pass has not exited yet",
      );
    }

    const expectedReturnAt = card.pass.expectedReturnAt
      ? new Date(card.pass.expectedReturnAt)
      : null;
    const isLate =
      expectedReturnAt !== null &&
      now.getTime() > expectedReturnAt.getTime() + env.passOverdueGraceMs;

    let expectedStatus = card.status;
    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        const updated = await transitionPassStatusAtomically(
          card.pass.id,
          expectedStatus,
          PASS_STATUSES.RETURNED,
          { now, extraFields: { actualInAt: now, enteredBy: guardId, isLate } },
        );
        await recordScanLog({
          passId: updated.id,
          actorId: guardId,
          action: "entry",
          result: "success",
          passStatus: updated.status,
          ipAddress,
        });

        return {
          ...card,
          pass: updated.toJSON(),
          status: updated.status,
          allowedAction: null,
          isLate: updated.isLate,
        };
      } catch (error) {
        if (error?.code !== ERROR_CODES.INVALID_STATUS_TRANSITION || attempt === 1) {
          throw error;
        }

        const current = await GatePass.findById(card.pass.id).select("status").lean();
        if (!current) {
          throw new AppError(404, ERROR_CODES.NOT_FOUND, "Gate pass not found");
        }
        if (current.status === PASS_STATUSES.RETURNED) {
          throw new AppError(
            409,
            ERROR_CODES.PASS_ALREADY_USED,
            "This gate pass has already been used",
          );
        }
        if (current.status === PASS_STATUSES.EXPIRED) {
          throw new AppError(409, ERROR_CODES.PASS_EXPIRED, "This gate pass has expired");
        }
        if (current.status === PASS_STATUSES.CANCELLED) {
          throw new AppError(409, ERROR_CODES.PASS_CANCELLED, "This gate pass has been cancelled");
        }
        expectedStatus = current.status;
      }
    }

    // Unreachable: the second attempt either returns or throws above.
    throw new AppError(409, ERROR_CODES.INVALID_STATUS_TRANSITION, "Gate pass status changed");
  } catch (error) {
    await recordScanLog({
      passId: error.passId || passIdForLog || null,
      actorId: guardId,
      action: "entry",
      result: "rejected",
      reason: error.code || ERROR_CODES.INTERNAL_ERROR,
      passStatus: error.passStatus || passStatusForLog || "",
      ipAddress,
    });
    throw error;
  }
}

// Manual search (SCAN-BE-05): guards without a scannable QR look the
// pass up by exact pass number or exact student username (the
// student's active pass). Returns the same card as verify, with the
// same terminal-pass codes. Attempts are logged as action "search".
export async function searchPassForScan({ query, guardId, ipAddress = null }) {
  let passIdForLog = null;
  let passStatusForLog = "";

  try {
    const normalizedQuery = String(query || "").trim();
    let pass = await GatePass.findOne({ passNumber: normalizedQuery.toUpperCase() });

    if (!pass) {
      const studentUser = await User.findOne({
        username: normalizedQuery.toLowerCase(),
      })
        .select("_id role")
        .lean();
      if (studentUser?.role === ROLES.STUDENT) {
        pass = await GatePass.findOne({
          student: studentUser._id,
          status: { $in: ACTIVE_PASS_STATUSES },
        }).sort({ createdAt: -1 });
      }
    }

    if (!pass) {
      throw new AppError(404, ERROR_CODES.NOT_FOUND, "No gate pass found for this search");
    }

    passIdForLog = String(pass._id);
    passStatusForLog = pass.status;
    assertPassScannable(pass);

    const card = await buildStudentCard(pass);

    await recordScanLog({
      passId: passIdForLog,
      actorId: guardId,
      action: "search",
      result: "success",
      passStatus: passStatusForLog,
      ipAddress,
    });

    return card;
  } catch (error) {
    await recordScanLog({
      passId: error.passId || passIdForLog || null,
      actorId: guardId,
      action: "search",
      result: "rejected",
      reason: error.code || ERROR_CODES.INTERNAL_ERROR,
      passStatus: error.passStatus || passStatusForLog || "",
      ipAddress,
    });
    throw error;
  }
}

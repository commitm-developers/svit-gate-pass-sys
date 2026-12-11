import mongoose from "mongoose";
import { ERROR_CODES } from "../../constants/errorCodes.js";
import { PASS_STATUSES } from "../../constants/passStatus.js";
import { AppError } from "../../utils/AppError.js";
import { User } from "../auth/user.model.js";
import { StudentProfile } from "../students/studentProfile.model.js";
import { GatePass } from "./gatePass.model.js";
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

function invalidQrError() {
  return new AppError(401, ERROR_CODES.QR_INVALID, "Invalid QR code");
}

export async function verifyPassForScan({ code }) {
  // Signature + validity window (throws QR_INVALID / QR_EXPIRED /
  // QR_NOT_YET_VALID with 401s from the QR service).
  const verified = verifyQrToken(code);

  if (!mongoose.Types.ObjectId.isValid(verified.passId)) {
    throw invalidQrError();
  }

  const pass = await GatePass.findById(verified.passId);
  if (!pass) {
    throw new AppError(404, ERROR_CODES.NOT_FOUND, "Gate pass not found");
  }

  if (pass.status === PASS_STATUSES.RETURNED) {
    throw new AppError(409, ERROR_CODES.PASS_ALREADY_USED, "This gate pass has already been used");
  }
  if (pass.status === PASS_STATUSES.EXPIRED) {
    throw new AppError(409, ERROR_CODES.PASS_EXPIRED, "This gate pass has expired");
  }
  if (pass.status === PASS_STATUSES.CANCELLED) {
    throw new AppError(409, ERROR_CODES.PASS_CANCELLED, "This gate pass has been cancelled");
  }

  const [studentUser, profile] = await Promise.all([
    User.findById(pass.student),
    StudentProfile.findOne({ user: pass.student }).lean(),
  ]);
  if (!studentUser) {
    throw new AppError(404, ERROR_CODES.NOT_FOUND, "Student for this gate pass was not found");
  }

  const studentDoc = studentUser.toJSON();

  return {
    pass: pass.toJSON(),
    student: {
      id: studentDoc.id,
      studentId: studentDoc.id,
      name: studentDoc.name || "",
      email: studentDoc.email || "",
      username: studentDoc.username || "",
      photoUrl: profile?.livePhoto?.url || "",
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
    destination: pass.purpose || "",
    allowedAction: ALLOWED_ACTION_BY_STATUS[pass.status],
  };
}

// Confirm exit (SCAN-BE-02): re-verify the token, then move the pass
// GENERATED -> OUT with a single atomic update that also stamps
// actualOutAt and the confirming guard. A second call — sequential or
// concurrent — is rejected PASS_ALREADY_USED: sequentially via the
// allowedAction check, concurrently via the atomic status filter.
export async function confirmExitForScan({ code, guardId }) {
  const card = await verifyPassForScan({ code });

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

  return {
    ...card,
    pass: updated.toJSON(),
    status: updated.status,
    allowedAction: "entry",
  };
}

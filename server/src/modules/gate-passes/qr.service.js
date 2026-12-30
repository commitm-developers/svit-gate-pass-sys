import { randomUUID } from "node:crypto";
import jwt from "jsonwebtoken";
import { env } from "../../config/env.js";
import { ERROR_CODES } from "../../constants/errorCodes.js";
import { AppError } from "../../utils/AppError.js";

// QR tokens are JWTs signed with QR_SECRET (separate from JWT_SECRET).
// They carry only the pass ID, a random nonce (jti), and the validity
// window (iat/nbf/exp) — never personal data. All pass details are
// loaded from the database by the scan APIs after verification.
//
// Replay note: the nonce stops tokens being interchangeable, but
// single-use enforcement happens in the scan flow, which transitions
// the pass atomically out of GENERATED (passStateMachine.service.js)
// and logs every scan. The validity window itself comes from the
// caller (the pass record, whose window is derived from settings at
// creation time in GP-BE-02) — this service hard-codes no duration.

export function generateQrNonce() {
  return randomUUID();
}

function toDate(value, fieldName) {
  const date =
    value instanceof Date
      ? value
      : typeof value === "string" || typeof value === "number"
        ? new Date(value)
        : null;

  if (!date || Number.isNaN(date.getTime())) {
    throw new AppError(400, ERROR_CODES.INVALID_VALUE, `${fieldName} must be a valid date`);
  }
  return date;
}

export function signQrToken({ passId, validFrom = null, validTo } = {}) {
  const passIdString = passId === null || passId === undefined ? "" : String(passId).trim();
  if (!passIdString) {
    throw new AppError(400, ERROR_CODES.INVALID_VALUE, "passId is required");
  }

  const now = new Date();
  const expiresAt = toDate(validTo, "validTo");
  const notBeforeAt =
    validFrom === null || validFrom === undefined ? null : toDate(validFrom, "validFrom");

  if (notBeforeAt && notBeforeAt.getTime() >= expiresAt.getTime()) {
    throw new AppError(400, ERROR_CODES.INVALID_VALUE, "validFrom must be before validTo");
  }

  const iatSeconds = Math.floor(now.getTime() / 1000);
  const expSeconds = Math.floor(expiresAt.getTime() / 1000);
  const expiresInSeconds = expSeconds - iatSeconds;
  if (expiresInSeconds < 1) {
    throw new AppError(400, ERROR_CODES.INVALID_VALUE, "validTo must be in the future");
  }

  const nonce = generateQrNonce();
  const options = { algorithm: "HS256", expiresIn: expiresInSeconds, jwtid: nonce };
  if (notBeforeAt && notBeforeAt.getTime() > now.getTime()) {
    options.notBefore = Math.max(0, Math.floor(notBeforeAt.getTime() / 1000) - iatSeconds);
  }

  const token = jwt.sign({ sub: passIdString }, env.qrSecret, options);

  return { token, nonce, expiresAt };
}

function invalidQrError() {
  return new AppError(401, ERROR_CODES.QR_INVALID, "Invalid QR code");
}

export function verifyQrToken(token, { ignoreExpiration = false, ignoreNotBefore = false } = {}) {
  if (typeof token !== "string" || token.trim() === "") {
    throw invalidQrError();
  }

  let payload;
  try {
    payload = jwt.verify(token, env.qrSecret, {
      algorithms: ["HS256"],
      ...(ignoreExpiration ? { ignoreExpiration: true } : {}),
      ...(ignoreNotBefore ? { ignoreNotBefore: true } : {}),
    });
  } catch (error) {
    if (error?.name === "TokenExpiredError") {
      throw new AppError(401, ERROR_CODES.QR_EXPIRED, "QR code has expired");
    }
    if (error?.name === "NotBeforeError") {
      throw new AppError(401, ERROR_CODES.QR_NOT_YET_VALID, "QR code is not yet valid");
    }
    throw invalidQrError();
  }

  const passId = typeof payload?.sub === "string" ? payload.sub.trim() : "";
  const nonce = typeof payload?.jti === "string" ? payload.jti.trim() : "";
  if (!passId || !nonce || !Number.isFinite(payload?.exp)) {
    throw invalidQrError();
  }

  return {
    passId,
    nonce,
    issuedAt: Number.isFinite(payload.iat) ? new Date(payload.iat * 1000) : null,
    notBefore: Number.isFinite(payload.nbf) ? new Date(payload.nbf * 1000) : null,
    expiresAt: new Date(payload.exp * 1000),
  };
}

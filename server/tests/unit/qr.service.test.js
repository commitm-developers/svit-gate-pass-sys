import { describe, it, expect } from "vitest";
import jwt from "jsonwebtoken";
import { env } from "../../src/config/env.js";
import { ERROR_CODES } from "../../src/constants/errorCodes.js";
import {
  generateQrNonce,
  signQrToken,
  verifyQrToken,
} from "../../src/modules/gate-passes/qr.service.js";

const PASS_ID = "507f1f77bcf86cd799439011";
const HOUR_MS = 60 * 60 * 1000;

function futureDate(hoursFromNow) {
  return new Date(Date.now() + hoursFromNow * HOUR_MS);
}

function expectQrError(fn, code) {
  expect(fn).toThrowError(expect.objectContaining({ status: 401, code }));
}

describe("signQrToken / verifyQrToken round trip", () => {
  it("verifies a freshly signed token and returns pass ID, nonce, and expiry", () => {
    const validTo = futureDate(2);
    const { token, nonce, expiresAt } = signQrToken({ passId: PASS_ID, validTo });

    expect(typeof token).toBe("string");
    expect(nonce).toBeTruthy();
    expect(expiresAt.getTime()).toBe(validTo.getTime());

    const verified = verifyQrToken(token);
    expect(verified.passId).toBe(PASS_ID);
    expect(verified.nonce).toBe(nonce);
    // JWT times are in whole seconds.
    expect(verified.expiresAt.getTime()).toBe(Math.floor(validTo.getTime() / 1000) * 1000);
    expect(verified.issuedAt).toBeInstanceOf(Date);
  });

  it("token payload holds only pass ID, nonce, and validity-window claims", () => {
    const { token } = signQrToken({ passId: PASS_ID, validTo: futureDate(2) });

    const decoded = jwt.decode(token);
    expect(Object.keys(decoded).sort()).toEqual(["exp", "iat", "jti", "sub"]);
    expect(decoded.sub).toBe(PASS_ID);
    expect(decoded.name).toBeUndefined();
    expect(decoded.student).toBeUndefined();
    expect(decoded.phone).toBeUndefined();
  });

  it("accepts a pass ID given as a non-string object id", () => {
    const objectIdLike = { toString: () => PASS_ID };
    const { token } = signQrToken({ passId: objectIdLike, validTo: futureDate(1) });
    expect(verifyQrToken(token).passId).toBe(PASS_ID);
  });

  it("generates a unique nonce for every token", () => {
    const validTo = futureDate(2);
    const nonces = new Set(
      Array.from({ length: 100 }, () => signQrToken({ passId: PASS_ID, validTo }).nonce),
    );
    expect(nonces.size).toBe(100);
    expect(generateQrNonce()).not.toBe(generateQrNonce());
  });

  it("honors a future validFrom (not yet valid until the window opens)", () => {
    const { token } = signQrToken({
      passId: PASS_ID,
      validFrom: futureDate(1),
      validTo: futureDate(2),
    });

    const decoded = jwt.decode(token);
    expect(decoded.nbf).toBeDefined();
    expectQrError(() => verifyQrToken(token), ERROR_CODES.QR_NOT_YET_VALID);
  });

  it("accepts a token once a validFrom in the past has opened", () => {
    const { token } = signQrToken({
      passId: PASS_ID,
      validFrom: futureDate(-1),
      validTo: futureDate(1),
    });
    expect(verifyQrToken(token).passId).toBe(PASS_ID);
  });
});

describe("signQrToken validation", () => {
  it("requires a pass ID", () => {
    expect(() => signQrToken({ validTo: futureDate(1) })).toThrowError(
      expect.objectContaining({ status: 400, code: ERROR_CODES.INVALID_VALUE }),
    );
    expect(() => signQrToken({ passId: "  ", validTo: futureDate(1) })).toThrowError(
      expect.objectContaining({ status: 400, code: ERROR_CODES.INVALID_VALUE }),
    );
    expect(() => signQrToken()).toThrowError(
      expect.objectContaining({ status: 400, code: ERROR_CODES.INVALID_VALUE }),
    );
  });

  it("requires a future validTo (window comes from the caller, never hard-coded)", () => {
    const past = new Date(Date.now() - HOUR_MS);
    expect(() => signQrToken({ passId: PASS_ID, validTo: past })).toThrowError(
      expect.objectContaining({ status: 400, code: ERROR_CODES.INVALID_VALUE }),
    );
    expect(() => signQrToken({ passId: PASS_ID })).toThrowError(
      expect.objectContaining({ status: 400, code: ERROR_CODES.INVALID_VALUE }),
    );
    expect(() => signQrToken({ passId: PASS_ID, validTo: "not-a-date" })).toThrowError(
      expect.objectContaining({ status: 400, code: ERROR_CODES.INVALID_VALUE }),
    );
  });

  it("requires validFrom to be before validTo", () => {
    expect(() =>
      signQrToken({ passId: PASS_ID, validFrom: futureDate(2), validTo: futureDate(1) }),
    ).toThrowError(expect.objectContaining({ status: 400, code: ERROR_CODES.INVALID_VALUE }));
  });
});

describe("verifyQrToken rejection", () => {
  it("rejects an expired token with QR_EXPIRED", () => {
    const expiredToken = jwt.sign(
      { sub: PASS_ID, exp: Math.floor((Date.now() - HOUR_MS) / 1000) },
      env.qrSecret,
      { jwtid: generateQrNonce() },
    );

    expectQrError(() => verifyQrToken(expiredToken), ERROR_CODES.QR_EXPIRED);
  });

  it("rejects a token signed with the wrong secret", () => {
    const forged = jwt.sign({ sub: PASS_ID }, "a-completely-different-secret-32chars", {
      expiresIn: 3600,
      jwtid: generateQrNonce(),
    });

    expectQrError(() => verifyQrToken(forged), ERROR_CODES.QR_INVALID);
  });

  it("rejects a token whose payload was tampered with after signing", () => {
    const { token } = signQrToken({ passId: PASS_ID, validTo: futureDate(2) });
    const [header, , signature] = token.split(".");
    const forgedPayload = Buffer.from(
      JSON.stringify({
        sub: "507f1f77bcf86cd799439099",
        jti: generateQrNonce(),
        iat: Math.floor(Date.now() / 1000),
        exp: Math.floor(futureDate(2).getTime() / 1000),
      }),
    ).toString("base64url");

    expectQrError(
      () => verifyQrToken(`${header}.${forgedPayload}.${signature}`),
      ERROR_CODES.QR_INVALID,
    );
  });

  it("rejects a validly signed token that is missing nonce or expiry claims", () => {
    const noNonce = jwt.sign({ sub: PASS_ID }, env.qrSecret, { expiresIn: 3600 });
    expectQrError(() => verifyQrToken(noNonce), ERROR_CODES.QR_INVALID);

    const noExpiryPayload = { sub: PASS_ID, jti: generateQrNonce() };
    const noExpiry = jwt.sign(noExpiryPayload, env.qrSecret);
    expectQrError(() => verifyQrToken(noExpiry), ERROR_CODES.QR_INVALID);
  });

  it("rejects empty and garbage tokens", () => {
    for (const bad of ["", "   ", "not-a-token", "a.b.c", null, undefined, 42]) {
      expectQrError(() => verifyQrToken(bad), ERROR_CODES.QR_INVALID);
    }
  });

  it("rejects tokens signed with a non-HS256 algorithm", () => {
    const hs384 = jwt.sign({ sub: PASS_ID }, env.qrSecret, {
      algorithm: "HS384",
      expiresIn: 3600,
      jwtid: generateQrNonce(),
    });
    expectQrError(() => verifyQrToken(hs384), ERROR_CODES.QR_INVALID);
  });
});

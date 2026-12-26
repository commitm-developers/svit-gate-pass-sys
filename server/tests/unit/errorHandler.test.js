import { describe, it, expect } from "vitest";
import { z } from "zod";
import { isDatabaseError, normalizeError } from "../../src/middleware/errorHandler.js";
import { AppError } from "../../src/utils/AppError.js";

const dev = { isProduction: false };
const prod = { isProduction: true };

describe("normalizeError", () => {
  it("keeps AppError status, code and message", () => {
    const result = normalizeError(new AppError(409, "ACTIVE_PASS_EXISTS", "Already active"), dev);
    expect(result).toMatchObject({
      status: 409,
      code: "ACTIVE_PASS_EXISTS",
      message: "Already active",
    });
  });

  it("maps a zod error to 400 VALIDATION_ERROR with details", () => {
    const { error } = z.object({ name: z.string() }).safeParse({});
    const result = normalizeError(error, dev);
    expect(result.status).toBe(400);
    expect(result.code).toBe("VALIDATION_ERROR");
    expect(result.details).toHaveLength(1);
    expect(result.details[0].path).toBe("name");
  });

  it("maps a mongo duplicate key error to 409", () => {
    const result = normalizeError({ code: 11000, keyPattern: { email: 1 } }, dev);
    expect(result).toMatchObject({
      status: 409,
      code: "DUPLICATE_VALUE",
      message: "email already exists",
    });
  });

  it("maps a mongoose CastError to 400", () => {
    const result = normalizeError({ name: "CastError", path: "_id" }, dev);
    expect(result).toMatchObject({ status: 400, code: "INVALID_VALUE" });
  });

  it("maps JWT errors to 401", () => {
    expect(normalizeError({ name: "TokenExpiredError" }, dev)).toMatchObject({
      status: 401,
      code: "TOKEN_EXPIRED",
    });
    expect(normalizeError({ name: "JsonWebTokenError" }, dev)).toMatchObject({
      status: 401,
      code: "UNAUTHORIZED",
    });
  });

  it("hides unknown error messages in production", () => {
    const result = normalizeError(new Error("db password leaked"), prod);
    expect(result.status).toBe(500);
    expect(result.message).toBe("Something went wrong");
  });

  it("shows unknown error messages outside production", () => {
    expect(normalizeError(new Error("boom"), dev).message).toBe("boom");
  });

  it("classifies a Mongo network failure as a logged database error with 503", () => {
    const error = Object.assign(new Error("connection refused"), { name: "MongoNetworkError" });
    expect(isDatabaseError(error)).toBe(true);
    expect(normalizeError(error, dev)).toMatchObject({
      status: 503,
      code: "DATABASE_ERROR",
      message: "Database unavailable. Please try again.",
    });
    expect(normalizeError(error, prod)).toMatchObject({
      status: 503,
      code: "DATABASE_ERROR",
    });
  });

  it("classifies other Mongo server failures as 500 DATABASE_ERROR, not a generic bug", () => {
    const error = Object.assign(new Error("write conflict"), { name: "MongoServerError" });
    expect(isDatabaseError(error)).toBe(true);
    expect(normalizeError(error, prod)).toMatchObject({
      status: 500,
      code: "DATABASE_ERROR",
      message: "Something went wrong",
    });
    expect(normalizeError(new Error("ordinary bug"), dev).code).toBe("INTERNAL_ERROR");
  });
});

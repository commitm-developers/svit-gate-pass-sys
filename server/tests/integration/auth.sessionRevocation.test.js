import { describe, it, expect, beforeAll, afterAll, afterEach } from "vitest";
import { MongoMemoryServer } from "mongodb-memory-server";
import bcrypt from "bcrypt";
import request from "supertest";
import app from "../../src/app.js";
import { connectDatabase, disconnectDatabase } from "../../src/config/database.js";
import { ERROR_CODES } from "../../src/constants/errorCodes.js";
import { ROLES } from "../../src/constants/roles.js";
import { BCRYPT_SALT_ROUNDS } from "../../src/modules/auth/auth.service.js";
import { User } from "../../src/modules/auth/user.model.js";

describe("JWT session revocation (tokenVersion)", () => {
  let mongoServer;

  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    await connectDatabase(mongoServer.getUri());
    await User.syncIndexes();
  }, 60_000);

  afterEach(async () => {
    await User.deleteMany({});
  });

  afterAll(async () => {
    await disconnectDatabase();
    if (mongoServer) {
      await mongoServer.stop();
    }
  });

  async function createActiveStudent(overrides = {}) {
    const passwordHash = await bcrypt.hash("Password123", BCRYPT_SALT_ROUNDS);
    return User.create({
      username: "revoke_stu",
      email: "revokestu@svit.edu.in",
      passwordHash,
      name: "Revoke Student",
      role: ROLES.STUDENT,
      isActive: true,
      isEmailVerified: true,
      ...overrides,
    });
  }

  it("revokes a copied JWT on logout and issues a fresh valid token on re-login", async () => {
    await createActiveStudent();

    const loginRes = await request(app).post("/api/v1/auth/login").send({
      identifier: "revoke_stu",
      password: "Password123",
    });
    expect(loginRes.status).toBe(200);
    expect(loginRes.body.data.user.tokenVersion).toBeUndefined();

    const copiedCookie = loginRes.headers["set-cookie"][0].split(";")[0];

    const meBeforeLogout = await request(app).get("/api/v1/auth/me").set("Cookie", copiedCookie);
    expect(meBeforeLogout.status).toBe(200);

    const logoutRes = await request(app).post("/api/v1/auth/logout").set("Cookie", copiedCookie);
    expect(logoutRes.status).toBe(200);

    // Replaying the copied JWT after logout must fail with 401
    const meAfterLogout = await request(app).get("/api/v1/auth/me").set("Cookie", copiedCookie);
    expect(meAfterLogout.status).toBe(401);
    expect(meAfterLogout.body.error.code).toBe(ERROR_CODES.UNAUTHORIZED);

    // Re-logging in issues a token with the bumped tokenVersion
    const reloginRes = await request(app).post("/api/v1/auth/login").send({
      identifier: "revoke_stu",
      password: "Password123",
    });
    expect(reloginRes.status).toBe(200);
    const freshCookie = reloginRes.headers["set-cookie"][0].split(";")[0];

    const meAfterRelogin = await request(app).get("/api/v1/auth/me").set("Cookie", freshCookie);
    expect(meAfterRelogin.status).toBe(200);
  });

  it("revokes existing JWTs when password is reset", async () => {
    await createActiveStudent();

    const loginRes = await request(app).post("/api/v1/auth/login").send({
      identifier: "revoke_stu",
      password: "Password123",
    });
    const copiedCookie = loginRes.headers["set-cookie"][0].split(";")[0];

    // Trigger password reset and grab token via service/DB or spy
    const crypto = await import("node:crypto");
    const rawToken = "reset-token-12345";
    const tokenHash = crypto.createHash("sha256").update(rawToken).digest("hex");
    await User.updateOne(
      { username: "revoke_stu" },
      {
        $set: {
          passwordResetTokenHash: tokenHash,
          passwordResetExpiresAt: new Date(Date.now() + 60_000),
        },
      },
    );

    const resetRes = await request(app).post("/api/v1/auth/reset-password").send({
      token: rawToken,
      password: "NewPassword123",
    });
    expect(resetRes.status).toBe(200);

    const meAfterReset = await request(app).get("/api/v1/auth/me").set("Cookie", copiedCookie);
    expect(meAfterReset.status).toBe(401);
    expect(meAfterReset.body.error.code).toBe(ERROR_CODES.UNAUTHORIZED);
  });

  it("succeeds on logout even when cookie is missing or invalid", async () => {
    const noCookieRes = await request(app).post("/api/v1/auth/logout");
    expect(noCookieRes.status).toBe(200);

    const badCookieRes = await request(app)
      .post("/api/v1/auth/logout")
      .set("Cookie", "token=not-a-valid-jwt");
    expect(badCookieRes.status).toBe(200);
  });
});

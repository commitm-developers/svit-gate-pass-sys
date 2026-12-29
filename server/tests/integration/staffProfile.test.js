import { describe, it, expect, beforeAll, afterAll, afterEach, beforeEach, vi } from "vitest";
import { MongoMemoryServer } from "mongodb-memory-server";
import jwt from "jsonwebtoken";
import request from "supertest";
import app from "../../src/app.js";
import { connectDatabase, disconnectDatabase } from "../../src/config/database.js";
import { env } from "../../src/config/env.js";
import { ERROR_CODES } from "../../src/constants/errorCodes.js";
import { ROLES } from "../../src/constants/roles.js";
import { AUTH_COOKIE_NAME } from "../../src/modules/auth/auth.service.js";
import { User } from "../../src/modules/auth/user.model.js";
import { StaffProfile } from "../../src/modules/staff-profile/staffProfile.model.js";
import { getSignedFileUrl, uploadPrivateFile } from "../../src/services/upload.service.js";

vi.mock("../../src/services/upload.service.js", () => ({
  uploadPrivateFile: vi.fn(async (file) => ({
    key: `keys/${file.originalname}`,
    url: "https://signed.example/uploaded",
    resourceType: "image",
    format: file.originalname.split(".").pop(),
    bytes: file.buffer.length,
  })),
  getSignedFileUrl: vi.fn(
    (key, { resourceType, format }) =>
      `https://signed.example/${key}?type=${resourceType}&format=${format}`,
  ),
}));

describe("Staff profile APIs", () => {
  let mongoServer;

  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    await connectDatabase(mongoServer.getUri());
    await User.syncIndexes();
    await StaffProfile.syncIndexes();
  }, 180_000);

  beforeEach(() => {
    vi.clearAllMocks();
    // clearAllMocks keeps factory implementations; re-assert defaults.
    uploadPrivateFile.mockImplementation(async (file) => ({
      key: `keys/${file.originalname}`,
      url: "https://signed.example/uploaded",
      resourceType: "image",
      format: file.originalname.split(".").pop(),
      bytes: file.buffer.length,
    }));
    getSignedFileUrl.mockImplementation(
      (key, { resourceType, format }) =>
        `https://signed.example/${key}?type=${resourceType}&format=${format}`,
    );
  });

  afterEach(async () => {
    await StaffProfile.deleteMany({});
    await User.deleteMany({});
  });

  afterAll(async () => {
    await disconnectDatabase();
    if (mongoServer) {
      await mongoServer.stop();
    }
  });

  async function createUserCookie(overrides = {}) {
    const user = await User.create({
      username: `user_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      email: `user_${Date.now()}_${Math.random().toString(36).slice(2, 6)}@svit.edu.in`,
      passwordHash: "test-hash-not-a-real-hash",
      name: "Staff User",
      role: ROLES.SECURITY,
      isActive: true,
      isEmailVerified: true,
      ...overrides,
    });

    const token = jwt.sign({ sub: user.id, role: user.role }, env.jwtSecret, {
      expiresIn: env.jwtExpiresIn,
    });
    return { user, cookie: `${AUTH_COOKIE_NAME}=${token}` };
  }

  function withCookie(req, cookie) {
    return cookie ? req.set("Cookie", cookie) : req;
  }

  it("returns 401 unauthenticated and 403 for students", async () => {
    const unauth = await request(app).get("/api/v1/staff-profile");
    expect(unauth.status).toBe(401);
    expect(unauth.body.error.code).toBe(ERROR_CODES.UNAUTHORIZED);

    const student = await createUserCookie({ role: ROLES.STUDENT });
    const forbidden = await withCookie(request(app).get("/api/v1/staff-profile"), student.cookie);
    expect(forbidden.status).toBe(403);
    expect(forbidden.body.error.code).toBe(ERROR_CODES.FORBIDDEN);

    const studentPut = await withCookie(
      request(app).put("/api/v1/staff-profile"),
      student.cookie,
    ).send({ phone: "9876543210" });
    expect(studentPut.status).toBe(403);
  });

  it("returns an empty own-profile skeleton (with account name/email/role) before any update", async () => {
    const security = await createUserCookie({ role: ROLES.SECURITY });

    const res = await withCookie(request(app).get("/api/v1/staff-profile"), security.cookie);

    expect(res.status).toBe(200);
    expect(res.body.data.profile).toMatchObject({
      id: null,
      user: security.user.id,
      name: "Staff User",
      email: security.user.email,
      role: ROLES.SECURITY,
      phone: "",
      securityIdNumber: null,
      designation: "",
    });
    expect(res.body.data.profile.idCardPhoto).toMatchObject({ url: "", publicId: "" });
  });

  it("security updates phone + security ID (uppercased) and cannot set designation", async () => {
    const security = await createUserCookie({ role: ROLES.SECURITY });

    const res = await withCookie(request(app).put("/api/v1/staff-profile"), security.cookie).send({
      phone: "9876543210",
      securityIdNumber: "sec-001",
      designation: "Hostel Warden",
    });

    expect(res.status).toBe(200);
    expect(res.body.data.profile).toMatchObject({
      phone: "9876543210",
      securityIdNumber: "SEC-001",
      designation: "",
    });

    const stored = await StaffProfile.findOne({ user: security.user.id }).lean();
    expect(stored.securityIdNumber).toBe("SEC-001");
    expect(stored.designation).toBe("");
  });

  it("admin updates designation + phone and cannot set a security ID number", async () => {
    const admin = await createUserCookie({ role: ROLES.ADMIN });

    const res = await withCookie(request(app).put("/api/v1/staff-profile"), admin.cookie).send({
      phone: "9123456780",
      designation: "Hostel Warden",
      securityIdNumber: "SEC-999",
    });

    expect(res.status).toBe(200);
    expect(res.body.data.profile).toMatchObject({
      phone: "9123456780",
      designation: "Hostel Warden",
      securityIdNumber: null,
    });
  });

  it("rejects an invalid phone number", async () => {
    const security = await createUserCookie({ role: ROLES.SECURITY });

    const res = await withCookie(request(app).put("/api/v1/staff-profile"), security.cookie).send({
      phone: "abc",
    });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe(ERROR_CODES.VALIDATION_ERROR);
  });

  it("each staff user only ever sees and edits their own profile", async () => {
    const guardA = await createUserCookie({ role: ROLES.SECURITY });
    const guardB = await createUserCookie({ role: ROLES.SECURITY });

    await withCookie(request(app).put("/api/v1/staff-profile"), guardA.cookie).send({
      phone: "9000000001",
      securityIdNumber: "SEC-A01",
    });
    await withCookie(request(app).put("/api/v1/staff-profile"), guardB.cookie).send({
      phone: "9000000002",
      securityIdNumber: "SEC-B02",
    });

    const aRes = await withCookie(request(app).get("/api/v1/staff-profile"), guardA.cookie);
    expect(aRes.body.data.profile).toMatchObject({
      phone: "9000000001",
      securityIdNumber: "SEC-A01",
    });

    const bRes = await withCookie(request(app).get("/api/v1/staff-profile"), guardB.cookie);
    expect(bRes.body.data.profile).toMatchObject({
      phone: "9000000002",
      securityIdNumber: "SEC-B02",
    });
  });

  it("uploads an ID card photo for security and admin, served by fresh signed URL", async () => {
    const security = await createUserCookie({ role: ROLES.SECURITY });

    const res = await request(app)
      .post("/api/v1/staff-profile/id-card-photo")
      .set("Cookie", security.cookie)
      .attach("photo", Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), {
        filename: "id-card.png",
        contentType: "image/png",
      });

    expect(res.status).toBe(200);
    expect(res.body.data.profile.idCardPhoto).toMatchObject({
      publicId: "keys/id-card.png",
      format: "png",
      url: "https://signed.example/keys/id-card.png?type=image&format=png",
    });
    expect(Date.parse(res.body.data.profile.idCardPhoto.uploadedAt)).not.toBeNaN();
    expect(uploadPrivateFile.mock.calls[0][0]).toMatchObject({
      originalname: "id-card.png",
      mimetype: "image/png",
    });

    const stored = await StaffProfile.findOne({ user: security.user.id }).lean();
    expect(stored.idCardPhoto.publicId).toBe("keys/id-card.png");

    const admin = await createUserCookie({ role: ROLES.ADMIN });
    const adminRes = await request(app)
      .post("/api/v1/staff-profile/id-card-photo")
      .set("Cookie", admin.cookie)
      .attach("photo", Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]), {
        filename: "admin-id.jpg",
        contentType: "image/jpeg",
      });
    expect(adminRes.status).toBe(200);
    expect(adminRes.body.data.profile.idCardPhoto.publicId).toBe("keys/admin-id.jpg");
  });

  it("rejects a PDF as ID card photo and a missing photo file", async () => {
    const security = await createUserCookie({ role: ROLES.SECURITY });

    const pdfRes = await request(app)
      .post("/api/v1/staff-profile/id-card-photo")
      .set("Cookie", security.cookie)
      .attach("photo", Buffer.from("fake-pdf"), {
        filename: "id.pdf",
        contentType: "application/pdf",
      });
    expect(pdfRes.status).toBe(400);
    expect(pdfRes.body.error.code).toBe(ERROR_CODES.INVALID_FILE_TYPE);

    const missingRes = await request(app)
      .post("/api/v1/staff-profile/id-card-photo")
      .set("Cookie", security.cookie)
      .send({});
    expect(missingRes.status).toBe(400);
    expect(missingRes.body.error.code).toBe(ERROR_CODES.FILE_REQUIRED);
  });
});

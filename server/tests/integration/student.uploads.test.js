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
import { StudentProfile } from "../../src/modules/students/studentProfile.model.js";
import {
  getSignedFileUrl,
  uploadPrivateFile,
  deletePrivateFile,
} from "../../src/services/upload.service.js";

vi.mock("../../src/services/upload.service.js", () => ({
  uploadPrivateFile: vi.fn(async (file) => ({
    key: `keys/${file.originalname}`,
    url: "https://signed.example/uploaded",
    resourceType: file.mimetype === "application/pdf" ? "raw" : "image",
    format: file.originalname.split(".").pop(),
    bytes: file.buffer.length,
  })),
  getSignedFileUrl: vi.fn(
    (key, { resourceType, format }) =>
      `https://signed.example/${key}?type=${resourceType}&format=${format}`,
  ),
  deletePrivateFile: vi.fn(async () => ({ result: "ok" })),
}));

const VALID_PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const VALID_PDF = Buffer.from("%PDF-1.4\n");

describe("Student profile photo/certificate uploads", () => {
  let mongoServer;

  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    await connectDatabase(mongoServer.getUri());
    await User.syncIndexes();
    await StudentProfile.syncIndexes();
  }, 180_000);

  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(async () => {
    await StudentProfile.deleteMany({});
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
      name: "Test User",
      role: ROLES.STUDENT,
      isActive: true,
      isEmailVerified: true,
      ...overrides,
    });

    const token = jwt.sign({ sub: user.id, role: user.role }, env.jwtSecret, {
      expiresIn: env.jwtExpiresIn,
    });
    return { user, cookie: `${AUTH_COOKIE_NAME}=${token}` };
  }

  function attachFile(req, field, buffer, filename, contentType) {
    return req.attach(field, buffer, { filename, contentType });
  }

  it("returns 401 without a session and 403 for non-students", async () => {
    const png = VALID_PNG;

    const unauth = await attachFile(
      request(app).post("/api/v1/profile/photo"),
      "photo",
      png,
      "live.png",
      "image/png",
    );
    expect(unauth.status).toBe(401);

    const security = await createUserCookie({ role: ROLES.SECURITY });
    const forbidden = await attachFile(
      request(app).post("/api/v1/profile/photo").set("Cookie", security.cookie),
      "photo",
      png,
      "live.png",
      "image/png",
    );
    expect(forbidden.status).toBe(403);
    expect(forbidden.body.error.code).toBe(ERROR_CODES.FORBIDDEN);
  });

  it("stores a live photo with capturedAt and serves it by fresh signed URL", async () => {
    const student = await createUserCookie();

    const res = await attachFile(
      request(app).post("/api/v1/profile/photo").set("Cookie", student.cookie),
      "photo",
      VALID_PNG,
      "live.png",
      "image/png",
    );

    expect(res.status).toBe(200);
    const { livePhoto } = res.body.data.profile;
    expect(livePhoto.publicId).toBe("keys/live.png");
    expect(livePhoto.format).toBe("png");
    expect(livePhoto.url).toBe("https://signed.example/keys/live.png?type=image&format=png");
    expect(Date.parse(livePhoto.capturedAt)).not.toBeNaN();
    expect(uploadPrivateFile.mock.calls[0][0]).toMatchObject({
      originalname: "live.png",
      mimetype: "image/png",
    });

    const stored = await StudentProfile.findOne({ user: student.user.id }).lean();
    expect(stored.livePhoto.publicId).toBe("keys/live.png");
    expect(stored.livePhoto.capturedAt).toBeInstanceOf(Date);
  });

  it("rejects a non-image photo, a missing photo, and serves signed URLs on profile reads", async () => {
    const student = await createUserCookie();

    const pdfRes = await attachFile(
      request(app).post("/api/v1/profile/photo").set("Cookie", student.cookie),
      "photo",
      Buffer.from("fake-pdf"),
      "doc.pdf",
      "application/pdf",
    );
    expect(pdfRes.status).toBe(400);
    expect(pdfRes.body.error.code).toBe(ERROR_CODES.INVALID_FILE_TYPE);

    const missingRes = await request(app)
      .post("/api/v1/profile/photo")
      .set("Cookie", student.cookie)
      .send({});
    expect(missingRes.status).toBe(400);
    expect(missingRes.body.error.code).toBe(ERROR_CODES.FILE_REQUIRED);

    await StudentProfile.create({
      user: student.user.id,
      livePhoto: {
        url: "https://signed.example/stale",
        publicId: "keys/live.png",
        format: "png",
      },
      hostelCertificate: {
        url: "https://signed.example/stale-cert",
        publicId: "keys/hostel.pdf",
        format: "pdf",
        mimeType: "application/pdf",
      },
    });

    const profileRes = await request(app).get("/api/v1/profile").set("Cookie", student.cookie);
    expect(profileRes.status).toBe(200);
    expect(profileRes.body.data.profile.livePhoto.url).toBe(
      "https://signed.example/keys/live.png?type=image&format=png",
    );
    expect(profileRes.body.data.profile.hostelCertificate.url).toBe(
      "https://signed.example/keys/hostel.pdf?type=raw&format=pdf",
    );
    expect(getSignedFileUrl).toHaveBeenCalledWith(
      "keys/hostel.pdf",
      expect.objectContaining({ resourceType: "raw", format: "pdf" }),
    );
  });

  it("stores a hostel certificate (PDF) with mimeType and uploadedAt", async () => {
    const student = await createUserCookie();

    const res = await attachFile(
      request(app).post("/api/v1/profile/certificate").set("Cookie", student.cookie),
      "certificate",
      VALID_PDF,
      "hostel.pdf",
      "application/pdf",
    );

    expect(res.status).toBe(200);
    const { hostelCertificate } = res.body.data.profile;
    expect(hostelCertificate).toMatchObject({
      publicId: "keys/hostel.pdf",
      format: "pdf",
      mimeType: "application/pdf",
    });
    expect(hostelCertificate.url).toBe(
      "https://signed.example/keys/hostel.pdf?type=raw&format=pdf",
    );
    expect(Date.parse(hostelCertificate.uploadedAt)).not.toBeNaN();
  });

  it("rejects unsupported certificate types and files over 5 MB", async () => {
    const student = await createUserCookie();

    const gifRes = await attachFile(
      request(app).post("/api/v1/profile/certificate").set("Cookie", student.cookie),
      "certificate",
      Buffer.from("fake-gif"),
      "cert.gif",
      "image/gif",
    );
    expect(gifRes.status).toBe(400);
    expect(gifRes.body.error.code).toBe(ERROR_CODES.INVALID_FILE_TYPE);

    const bigRes = await attachFile(
      request(app).post("/api/v1/profile/certificate").set("Cookie", student.cookie),
      "certificate",
      Buffer.alloc(5 * 1024 * 1024 + 1),
      "big.pdf",
      "application/pdf",
    );
    expect(bigRes.status).toBe(413);
    expect(bigRes.body.error.code).toBe(ERROR_CODES.FILE_TOO_LARGE);
  });

  it("marks the profile complete once text fields and both uploads are in place", async () => {
    const student = await createUserCookie();

    const putRes = await request(app).put("/api/v1/profile").set("Cookie", student.cookie).send({
      fullName: "Aarav Patel",
      phone: "9876543210",
      parentPhone: "9123456780",
      permanentAddress: "123 MG Road",
      enrollmentNumber: "22CS001",
      department: "Computer Science",
      year: 3,
      hostelBlock: "Boys Hostel A",
      roomNumber: "214",
      parentName: "Patel Parent",
    });
    expect(putRes.status).toBe(200);
    expect(putRes.body.data.profile.isComplete).toBe(false);

    await attachFile(
      request(app).post("/api/v1/profile/photo").set("Cookie", student.cookie),
      "photo",
      VALID_PNG,
      "live.png",
      "image/png",
    );
    await attachFile(
      request(app).post("/api/v1/profile/certificate").set("Cookie", student.cookie),
      "certificate",
      VALID_PDF,
      "hostel.pdf",
      "application/pdf",
    );

    const profileRes = await request(app).get("/api/v1/profile").set("Cookie", student.cookie);
    expect(profileRes.status).toBe(200);
    expect(profileRes.body.data.profile.isComplete).toBe(true);
    expect(profileRes.body.data.profile.missingFields).toEqual([]);
  });

  it("deletes the previous certificate from storage and updates the URL when re-uploading", async () => {
    const { cookie } = await createUserCookie();

    await request(app)
      .post("/api/v1/profile/certificate")
      .set("Cookie", cookie)
      .attach("certificate", Buffer.from("%PDF-1.4 old"), {
        filename: "old-cert.pdf",
        contentType: "application/pdf",
      });

    const res = await request(app)
      .post("/api/v1/profile/certificate")
      .set("Cookie", cookie)
      .attach("certificate", VALID_PNG, {
        filename: "new-cert.png",
        contentType: "image/png",
      });

    expect(res.status).toBe(200);
    expect(deletePrivateFile).toHaveBeenCalledWith("keys/old-cert.pdf", { resourceType: "raw" });
    expect(res.body.data.profile.hostelCertificate.publicId).toBe("keys/new-cert.png");
    expect(res.body.data.profile.hostelCertificate.url).toContain("keys/new-cert.png");
  });

  it("stores a fee receipt (PDF) separately from hostel certificate and replaces old uploads", async () => {
    const { cookie } = await createUserCookie();

    const firstRes = await attachFile(
      request(app).post("/api/v1/profile/fee-receipt").set("Cookie", cookie),
      "receipt",
      VALID_PDF,
      "receipt-old.pdf",
      "application/pdf",
    );

    expect(firstRes.status).toBe(200);
    expect(firstRes.body.data.profile.feeReceipt).toMatchObject({
      publicId: "keys/receipt-old.pdf",
      format: "pdf",
      mimeType: "application/pdf",
    });
    expect(firstRes.body.data.profile.hostelCertificate.url).toBe("");

    const replaceRes = await attachFile(
      request(app).post("/api/v1/profile/fee-receipt").set("Cookie", cookie),
      "receipt",
      VALID_PNG,
      "receipt-new.png",
      "image/png",
    );

    expect(replaceRes.status).toBe(200);
    expect(deletePrivateFile).toHaveBeenCalledWith("keys/receipt-old.pdf", { resourceType: "raw" });
    expect(replaceRes.body.data.profile.feeReceipt.publicId).toBe("keys/receipt-new.png");
    expect(replaceRes.body.data.profile.feeReceipt.url).toContain("keys/receipt-new.png");
  });

  it("rejects unsupported fee receipt file types", async () => {
    const { cookie } = await createUserCookie();

    const gifRes = await attachFile(
      request(app).post("/api/v1/profile/fee-receipt").set("Cookie", cookie),
      "receipt",
      Buffer.from("fake-gif"),
      "receipt.gif",
      "image/gif",
    );
    expect(gifRes.status).toBe(400);
    expect(gifRes.body.error.code).toBe(ERROR_CODES.INVALID_FILE_TYPE);
  });

  it("streams uploaded documents inline with accurate Content-Type and returns 404 when missing", async () => {
    const { cookie } = await createUserCookie();

    const missingRes = await request(app)
      .get("/api/v1/profile/documents/hostelCertificate")
      .set("Cookie", cookie);
    expect(missingRes.status).toBe(404);
    expect(missingRes.body.error.code).toBe(ERROR_CODES.NOT_FOUND);

    await attachFile(
      request(app).post("/api/v1/profile/certificate").set("Cookie", cookie),
      "certificate",
      VALID_PDF,
      "hostel.pdf",
      "application/pdf",
    );

    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce({
      ok: true,
      status: 200,
      headers: { get: () => "application/pdf" },
      arrayBuffer: async () =>
        VALID_PDF.buffer.slice(VALID_PDF.byteOffset, VALID_PDF.byteOffset + VALID_PDF.byteLength),
    });

    try {
      const viewRes = await request(app)
        .get("/api/v1/profile/documents/hostelCertificate")
        .set("Cookie", cookie);

      expect(viewRes.status).toBe(200);
      expect(viewRes.headers["content-type"]).toContain("application/pdf");
      expect(viewRes.headers["content-disposition"]).toBe("inline");
      expect(viewRes.headers["x-content-type-options"]).toBe("nosniff");
      expect(viewRes.headers["cache-control"]).toBe("private, no-store");
    } finally {
      fetchSpy.mockRestore();
    }
  });
});

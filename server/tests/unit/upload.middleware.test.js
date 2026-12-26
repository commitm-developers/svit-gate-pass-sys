import express from "express";
import request from "supertest";
import { describe, it, expect } from "vitest";
import { ERROR_CODES } from "../../src/constants/errorCodes.js";
import { errorHandler } from "../../src/middleware/errorHandler.js";
import {
  MAX_UPLOAD_SIZE_BYTES,
  UPLOAD_PRESETS,
  createUploadMiddleware,
  hasValidFileSignature,
  isAllowedFile,
  uploadCertificate,
  uploadPhoto,
} from "../../src/middleware/upload.middleware.js";

const VALID_JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
const VALID_PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const VALID_WEBP = Buffer.concat([
  Buffer.from("RIFF", "ascii"),
  Buffer.from([0x24, 0x00, 0x00, 0x00]),
  Buffer.from("WEBP", "ascii"),
]);
const VALID_PDF = Buffer.from("%PDF-1.4\n");

function buildTestApp(middleware, fieldName) {
  const app = express();
  app.post("/upload", middleware, (req, res) => {
    res.status(200).json({
      success: true,
      data: {
        originalname: req.file?.originalname,
        mimetype: req.file?.mimetype,
        size: req.file?.size,
      },
    });
  });
  app.use(errorHandler);
  return { app, fieldName };
}

describe("isAllowedFile", () => {
  it("accepts matching MIME type and extension for certificates", () => {
    expect(
      isAllowedFile(
        { originalname: "leave-letter.PDF", mimetype: "application/pdf" },
        UPLOAD_PRESETS.certificate,
      ),
    ).toBe(true);
  });

  it("rejects mismatched extension even if MIME type is allowed", () => {
    expect(
      isAllowedFile({ originalname: "script.exe", mimetype: "image/jpeg" }, UPLOAD_PRESETS.photo),
    ).toBe(false);
  });
});

describe("upload middleware", () => {
  it("accepts a valid image on uploadPhoto", async () => {
    const { app } = buildTestApp(uploadPhoto, "photo");
    const res = await request(app).post("/upload").attach("photo", VALID_JPEG, {
      filename: "avatar.jpg",
      contentType: "image/jpeg",
    });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.originalname).toBe("avatar.jpg");
  });

  it("rejects spoofed files whose bytes do not match the declared MIME type", async () => {
    const { app } = buildTestApp(uploadPhoto, "photo");
    const res = await request(app)
      .post("/upload")
      .attach("photo", Buffer.from("<html><script>alert(1)</script></html>"), {
        filename: "avatar.jpg",
        contentType: "image/jpeg",
      });

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe(ERROR_CODES.INVALID_FILE_TYPE);
  });

  it("validates file signatures for JPEG, PNG, WebP, and PDF", () => {
    expect(hasValidFileSignature(VALID_JPEG, "image/jpeg")).toBe(true);
    expect(hasValidFileSignature(VALID_PNG, "image/png")).toBe(true);
    expect(hasValidFileSignature(VALID_WEBP, "image/webp")).toBe(true);
    expect(hasValidFileSignature(VALID_PDF, "application/pdf")).toBe(true);
    expect(hasValidFileSignature(VALID_PDF, "image/png")).toBe(false);
    expect(hasValidFileSignature(Buffer.from("plain text"), "application/pdf")).toBe(false);
  });

  it("rejects PDFs on uploadPhoto (image only)", async () => {
    const { app } = buildTestApp(uploadPhoto, "photo");
    const res = await request(app).post("/upload").attach("photo", VALID_PDF, {
      filename: "doc.pdf",
      contentType: "application/pdf",
    });

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe(ERROR_CODES.INVALID_FILE_TYPE);
  });

  it("accepts PDFs on uploadCertificate", async () => {
    const { app } = buildTestApp(uploadCertificate, "certificate");
    const res = await request(app).post("/upload").attach("certificate", VALID_PDF, {
      filename: "medical.pdf",
      contentType: "application/pdf",
    });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.mimetype).toBe("application/pdf");
  });

  it("rejects unsupported file types on uploadCertificate", async () => {
    const { app } = buildTestApp(uploadCertificate, "certificate");
    const res = await request(app).post("/upload").attach("certificate", Buffer.from("hello"), {
      filename: "notes.txt",
      contentType: "text/plain",
    });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe(ERROR_CODES.INVALID_FILE_TYPE);
  });

  it("rejects files exceeding the size limit with 413 FILE_TOO_LARGE", async () => {
    const smallLimitMiddleware = createUploadMiddleware({
      fieldName: "certificate",
      preset: "certificate",
      maxSizeBytes: 16,
    });
    const { app } = buildTestApp(smallLimitMiddleware, "certificate");

    const res = await request(app).post("/upload").attach("certificate", Buffer.alloc(32, 1), {
      filename: "large.png",
      contentType: "image/png",
    });

    expect(res.status).toBe(413);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe(ERROR_CODES.FILE_TOO_LARGE);
  });

  it("uses 5 MB as the default maximum upload size", () => {
    expect(MAX_UPLOAD_SIZE_BYTES).toBe(5 * 1024 * 1024);
  });
});

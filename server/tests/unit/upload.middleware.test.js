import express from "express";
import request from "supertest";
import { describe, it, expect } from "vitest";
import { ERROR_CODES } from "../../src/constants/errorCodes.js";
import { errorHandler } from "../../src/middleware/errorHandler.js";
import {
  MAX_UPLOAD_SIZE_BYTES,
  UPLOAD_PRESETS,
  createUploadMiddleware,
  isAllowedFile,
  uploadCertificate,
  uploadPhoto,
} from "../../src/middleware/upload.middleware.js";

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
    const res = await request(app).post("/upload").attach("photo", Buffer.from("fake-jpeg-bytes"), {
      filename: "avatar.jpg",
      contentType: "image/jpeg",
    });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.originalname).toBe("avatar.jpg");
  });

  it("rejects PDFs on uploadPhoto (image only)", async () => {
    const { app } = buildTestApp(uploadPhoto, "photo");
    const res = await request(app).post("/upload").attach("photo", Buffer.from("%PDF-1.4"), {
      filename: "doc.pdf",
      contentType: "application/pdf",
    });

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe(ERROR_CODES.INVALID_FILE_TYPE);
  });

  it("accepts PDFs on uploadCertificate", async () => {
    const { app } = buildTestApp(uploadCertificate, "certificate");
    const res = await request(app).post("/upload").attach("certificate", Buffer.from("%PDF-1.4"), {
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

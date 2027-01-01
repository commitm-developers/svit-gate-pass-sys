import { PassThrough } from "node:stream";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { ERROR_CODES } from "../../src/constants/errorCodes.js";

const mockState = vi.hoisted(() => ({
  configured: true,
  uploadStreamCalls: [],
  privateDownloadCalls: [],
  nextUploadError: null,
  nextUploadResult: {
    public_id: "svit-gate-pass/abc123",
    resource_type: "image",
    format: "jpg",
    bytes: 128,
  },
}));

vi.mock("../../src/config/cloudinary.js", () => ({
  isCloudinaryConfigured: () => mockState.configured,
  cloudinary: {
    uploader: {
      upload_stream: vi.fn((options, callback) => {
        mockState.uploadStreamCalls.push(options);
        const stream = new PassThrough();
        stream.on("finish", () => {
          if (mockState.nextUploadError) {
            callback(mockState.nextUploadError, null);
          } else {
            callback(null, mockState.nextUploadResult);
          }
        });
        return stream;
      }),
    },
    utils: {
      private_download_url: vi.fn((key, format, options) => {
        mockState.privateDownloadCalls.push({ key, format, options });
        return `https://api.cloudinary.com/v1_1/demo/private/${key}.${format}?expires_at=${options.expires_at}`;
      }),
    },
  },
}));

import {
  DEFAULT_SIGNED_URL_TTL_SECONDS,
  getSignedFileUrl,
  uploadPrivateFile,
} from "../../src/services/upload.service.js";

describe("upload.service", () => {
  beforeEach(() => {
    mockState.configured = true;
    mockState.uploadStreamCalls = [];
    mockState.privateDownloadCalls = [];
    mockState.nextUploadError = null;
    mockState.nextUploadResult = {
      public_id: "svit-gate-pass/abc123",
      resource_type: "image",
      format: "jpg",
      bytes: 128,
    };
  });

  it("rejects missing or empty file buffers", async () => {
    await expect(uploadPrivateFile(null)).rejects.toMatchObject({
      status: 400,
      code: ERROR_CODES.FILE_REQUIRED,
    });

    await expect(
      uploadPrivateFile({ buffer: Buffer.alloc(0), mimetype: "image/jpeg" }),
    ).rejects.toMatchObject({
      status: 400,
      code: ERROR_CODES.FILE_REQUIRED,
    });
  });

  it("fails with UPLOAD_FAILED when Cloudinary is not configured", async () => {
    mockState.configured = false;

    await expect(
      uploadPrivateFile({ buffer: Buffer.from("img"), mimetype: "image/jpeg" }),
    ).rejects.toMatchObject({
      status: 500,
      code: ERROR_CODES.UPLOAD_FAILED,
    });
  });

  it("uploads images privately and returns a storage key and signed URL", async () => {
    const result = await uploadPrivateFile(
      { buffer: Buffer.from("img-bytes"), mimetype: "image/jpeg" },
      { folder: "svit-gate-pass/photos" },
    );

    expect(mockState.uploadStreamCalls[0]).toMatchObject({
      folder: "svit-gate-pass/photos",
      type: "private",
      resource_type: "image",
      use_filename: false,
      unique_filename: true,
    });

    expect(result).toMatchObject({
      key: "svit-gate-pass/abc123",
      resourceType: "image",
      format: "jpg",
      bytes: 128,
    });
    expect(result.url).toContain("https://api.cloudinary.com/");
    expect(result.url).toContain("svit-gate-pass/abc123");
  });

  it("uploads PDFs as raw private resources", async () => {
    mockState.nextUploadResult = {
      public_id: "svit-gate-pass/cert-1",
      resource_type: "raw",
      format: "pdf",
      bytes: 256,
    };

    const result = await uploadPrivateFile({
      buffer: Buffer.from("%PDF-1.4"),
      mimetype: "application/pdf",
    });

    expect(mockState.uploadStreamCalls[0]).toMatchObject({
      type: "private",
      resource_type: "raw",
    });
    expect(result.key).toBe("svit-gate-pass/cert-1");
    expect(result.resourceType).toBe("raw");
  });

  it("throws 502 UPLOAD_FAILED when Cloudinary upload fails", async () => {
    mockState.nextUploadError = new Error("network error");

    await expect(
      uploadPrivateFile({ buffer: Buffer.from("img"), mimetype: "image/png" }),
    ).rejects.toMatchObject({
      status: 502,
      code: ERROR_CODES.UPLOAD_FAILED,
    });
  });

  it("generates a short-lived signed URL for an existing storage key", () => {
    const now = Math.floor(Date.now() / 1000);
    const url = getSignedFileUrl("svit-gate-pass/abc123", {
      resourceType: "image",
      format: "jpg",
    });

    expect(url).toContain("svit-gate-pass/abc123");
    const call = mockState.privateDownloadCalls[0];
    expect(call.options.resource_type).toBe("image");
    expect(call.options.attachment).toBe(false);
    expect(call.options.expires_at).toBeGreaterThanOrEqual(
      now + DEFAULT_SIGNED_URL_TTL_SECONDS - 1,
    );
  });

  it("rejects an empty storage key when generating a signed URL", () => {
    expect(() => getSignedFileUrl("")).toThrowError(/Storage key is required/);
  });
});

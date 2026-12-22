import path from "node:path";
import multer from "multer";
import { ERROR_CODES } from "../constants/errorCodes.js";
import { AppError } from "../utils/AppError.js";

export const MAX_UPLOAD_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

export const UPLOAD_PRESETS = Object.freeze({
  photo: Object.freeze({
    maxSizeBytes: MAX_UPLOAD_SIZE_BYTES,
    mimeTypes: Object.freeze(["image/jpeg", "image/png", "image/webp"]),
    extensions: Object.freeze([".jpg", ".jpeg", ".png", ".webp"]),
  }),
  certificate: Object.freeze({
    maxSizeBytes: MAX_UPLOAD_SIZE_BYTES,
    mimeTypes: Object.freeze(["application/pdf", "image/jpeg", "image/png"]),
    extensions: Object.freeze([".pdf", ".jpg", ".jpeg", ".png"]),
  }),
});

export function isAllowedFile(file, { mimeTypes, extensions }) {
  if (!file?.mimetype || !file?.originalname) {
    return false;
  }

  const ext = path.extname(file.originalname).toLowerCase();
  return mimeTypes.includes(file.mimetype) && extensions.includes(ext);
}

// Verifies leading magic bytes so renamed/spoofed files cannot bypass
// client-supplied MIME type and extension checks.
export function hasValidFileSignature(buffer, mimetype) {
  if (!buffer || !Buffer.isBuffer(buffer) || buffer.length < 4) {
    return false;
  }

  switch (mimetype) {
    case "image/jpeg":
      return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
    case "image/png":
      return (
        buffer.length >= 8 &&
        buffer[0] === 0x89 &&
        buffer[1] === 0x50 &&
        buffer[2] === 0x4e &&
        buffer[3] === 0x47 &&
        buffer[4] === 0x0d &&
        buffer[5] === 0x0a &&
        buffer[6] === 0x1a &&
        buffer[7] === 0x0a
      );
    case "image/webp":
      return (
        buffer.length >= 12 &&
        buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
        buffer.subarray(8, 12).toString("ascii") === "WEBP"
      );
    case "application/pdf":
      return buffer.length >= 5 && buffer.subarray(0, 5).toString("ascii") === "%PDF-";
    default:
      return false;
  }
}

export function normalizeMulterError(error, maxSizeBytes = MAX_UPLOAD_SIZE_BYTES) {
  if (error instanceof AppError) {
    return error;
  }

  if (error instanceof multer.MulterError) {
    if (error.code === "LIMIT_FILE_SIZE") {
      const maxMb = Math.round((maxSizeBytes / (1024 * 1024)) * 10) / 10;
      return new AppError(
        413,
        ERROR_CODES.FILE_TOO_LARGE,
        `File exceeds the ${maxMb} MB size limit`,
      );
    }

    return new AppError(400, ERROR_CODES.VALIDATION_ERROR, error.message);
  }

  return error;
}

export function createUploadMiddleware({
  fieldName = "file",
  preset = "certificate",
  mimeTypes,
  extensions,
  maxSizeBytes,
} = {}) {
  const presetConfig = UPLOAD_PRESETS[preset];
  if (!presetConfig && (!mimeTypes || !extensions)) {
    throw new Error(`Unknown upload preset: ${preset}`);
  }

  const resolvedMimeTypes = mimeTypes ?? presetConfig.mimeTypes;
  const resolvedExtensions = extensions ?? presetConfig.extensions;
  const resolvedMaxSize = maxSizeBytes ?? presetConfig.maxSizeBytes;

  const upload = multer({
    storage: multer.memoryStorage(),
    limits: {
      fileSize: resolvedMaxSize,
      files: 1,
    },
    fileFilter: (_req, file, cb) => {
      if (!isAllowedFile(file, { mimeTypes: resolvedMimeTypes, extensions: resolvedExtensions })) {
        return cb(
          new AppError(
            400,
            ERROR_CODES.INVALID_FILE_TYPE,
            `Invalid file type. Allowed types: ${resolvedExtensions.join(", ")}`,
          ),
        );
      }

      return cb(null, true);
    },
  }).single(fieldName);

  return (req, res, next) => {
    upload(req, res, (err) => {
      if (err) {
        return next(normalizeMulterError(err, resolvedMaxSize));
      }
      if (req.file && !hasValidFileSignature(req.file.buffer, req.file.mimetype)) {
        return next(
          new AppError(
            400,
            ERROR_CODES.INVALID_FILE_TYPE,
            `File content does not match allowed types: ${resolvedExtensions.join(", ")}`,
          ),
        );
      }
      return next();
    });
  };
}

export const uploadPhoto = createUploadMiddleware({
  fieldName: "photo",
  preset: "photo",
});

export const uploadCertificate = createUploadMiddleware({
  fieldName: "certificate",
  preset: "certificate",
});

export const uploadFeeReceipt = createUploadMiddleware({
  fieldName: "receipt",
  preset: "certificate",
});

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

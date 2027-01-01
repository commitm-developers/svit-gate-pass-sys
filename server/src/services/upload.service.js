import { cloudinary, isCloudinaryConfigured } from "../config/cloudinary.js";
import { ERROR_CODES } from "../constants/errorCodes.js";
import { AppError } from "../utils/AppError.js";

export const DEFAULT_UPLOAD_FOLDER = "svit-gate-pass";
export const DEFAULT_SIGNED_URL_TTL_SECONDS = 300;

function assertCloudinaryReady() {
  if (!isCloudinaryConfigured()) {
    throw new AppError(500, ERROR_CODES.UPLOAD_FAILED, "File storage service is not configured");
  }
}

export function resolveResourceType(mimetype) {
  return mimetype === "application/pdf" ? "raw" : "image";
}

export function getSignedFileUrl(
  key,
  { resourceType = "image", format = "", expiresInSeconds = DEFAULT_SIGNED_URL_TTL_SECONDS } = {},
) {
  if (!key || typeof key !== "string") {
    throw new AppError(400, ERROR_CODES.INVALID_VALUE, "Storage key is required");
  }

  assertCloudinaryReady();

  const expiresAt = Math.floor(Date.now() / 1000) + expiresInSeconds;

  return cloudinary.utils.private_download_url(key, format, {
    resource_type: resourceType,
    expires_at: expiresAt,
    attachment: false,
  });
}

export async function uploadPrivateFile(
  file,
  { folder = DEFAULT_UPLOAD_FOLDER, expiresInSeconds = DEFAULT_SIGNED_URL_TTL_SECONDS } = {},
) {
  if (!file?.buffer || !Buffer.isBuffer(file.buffer) || file.buffer.length === 0) {
    throw new AppError(400, ERROR_CODES.FILE_REQUIRED, "A non-empty file is required");
  }

  assertCloudinaryReady();

  const resourceType = resolveResourceType(file.mimetype);

  const result = await new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder,
        type: "private",
        resource_type: resourceType,
        use_filename: false,
        unique_filename: true,
      },
      (error, uploadResult) => {
        if (error) {
          return reject(
            new AppError(502, ERROR_CODES.UPLOAD_FAILED, "Failed to upload file to storage"),
          );
        }
        return resolve(uploadResult);
      },
    );

    stream.end(file.buffer);
  });

  const key = result.public_id;
  const resolvedType = result.resource_type ?? resourceType;
  const resolvedFormat = result.format ?? "";

  const url = getSignedFileUrl(key, {
    resourceType: resolvedType,
    format: resolvedFormat,
    expiresInSeconds,
  });

  return {
    key,
    url,
    resourceType: resolvedType,
    format: resolvedFormat,
    bytes: result.bytes ?? file.buffer.length,
  };
}

/**
 * Deletes a private asset from Cloudinary.
 *
 * @param {string} key - Cloudinary public_id.
 * @param {{ resourceType?: "image" | "raw" }} [options]
 */
export async function deletePrivateFile(key, { resourceType = "image" } = {}) {
  if (!key || typeof key !== "string" || !isCloudinaryConfigured()) {
    return null;
  }

  return cloudinary.uploader.destroy(key, {
    resource_type: resourceType,
    type: "private",
    invalidate: true,
  });
}

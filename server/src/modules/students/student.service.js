import { env } from "../../config/env.js";
import { ERROR_CODES } from "../../constants/errorCodes.js";
import { AppError } from "../../utils/AppError.js";
import { StudentProfile } from "./studentProfile.model.js";
import {
  getSignedFileUrl,
  uploadPrivateFile,
  deletePrivateFile,
} from "../../services/upload.service.js";

const REQUIRED_TEXT_FIELDS = [
  "fullName",
  "phone",
  "parentPhone",
  "permanentAddress",
  "department",
  "roomNumber",
  "parentName",
];

function hasNonEmptyString(value) {
  return typeof value === "string" && value.trim().length > 0;
}

/**
 * Computes which required PRD profile fields are missing and whether the profile is complete.
 * Runs exclusively on the server so clients cannot spoof completion status.
 */
export function getMissingProfileFields(profile) {
  if (!profile) {
    return [...REQUIRED_TEXT_FIELDS, "year", "livePhoto", "hostelCertificate"];
  }

  const missing = [];

  for (const field of REQUIRED_TEXT_FIELDS) {
    if (!hasNonEmptyString(profile[field])) {
      missing.push(field);
    }
  }

  if (typeof profile.year !== "number" || !Number.isInteger(profile.year)) {
    missing.push("year");
  }

  if (!hasNonEmptyString(profile.livePhoto?.url)) {
    missing.push("livePhoto");
  }

  if (!hasNonEmptyString(profile.hostelCertificate?.url)) {
    missing.push("hostelCertificate");
  }

  return missing;
}

export function computeProfileCompletion(profile) {
  const missingFields = getMissingProfileFields(profile);
  return {
    isComplete: missingFields.length === 0,
    missingFields,
  };
}

function extensionFromUrl(url) {
  const match = /\.([a-z0-9]+)(?:[?#]|$)/i.exec(String(url || ""));
  return match ? match[1].toLowerCase() : "";
}

// Stored URLs are signed at upload time and expire quickly, so reads
// regenerate a fresh short-lived signed URL from the stored key.
// Falls back to the stored URL when storage is not configured.
export function withFreshSignedUrl(subdoc, resourceType) {
  if (!subdoc?.publicId) return subdoc;
  try {
    return {
      ...subdoc,
      url: getSignedFileUrl(subdoc.publicId, {
        resourceType,
        format: subdoc.format || extensionFromUrl(subdoc.url),
      }),
    };
  } catch {
    return subdoc;
  }
}

function formatProfileResponse(profileDoc, user) {
  const base = profileDoc
    ? profileDoc.toJSON()
    : {
        id: null,
        user: user.id,
        fullName: user.name || "",
        phone: "",
        parentPhone: "",
        permanentAddress: "",
        enrollmentNumber: null,
        department: "",
        year: null,
        hostelBlock: "",
        roomNumber: "",
        parentName: "",
        livePhoto: { url: "", publicId: "", capturedAt: null },
        hostelCertificate: { url: "", publicId: "", mimeType: "", uploadedAt: null },
        feeReceipt: { url: "", publicId: "", mimeType: "", uploadedAt: null },
        verificationStatus: "PENDING",
        verificationRemarks: "",
        verificationRequestedAt: null,
        verifiedBy: null,
        verifiedAt: null,
      };

  base.livePhoto = withFreshSignedUrl(base.livePhoto, "image");
  base.hostelCertificate = withFreshSignedUrl(
    base.hostelCertificate,
    base.hostelCertificate?.mimeType === "application/pdf" ? "raw" : "image",
  );
  base.feeReceipt = withFreshSignedUrl(
    base.feeReceipt,
    base.feeReceipt?.mimeType === "application/pdf" ? "raw" : "image",
  );

  const { isComplete, missingFields } = computeProfileCompletion(base);

  return {
    ...base,
    phone: base.phone ?? "",
    enrollmentNumber: base.enrollmentNumber ?? null,
    username: user.username,
    email: user.email,
    verificationStatus: base.verificationStatus || "PENDING",
    verificationRemarks: base.verificationRemarks || "",
    verificationRequestedAt: base.verificationRequestedAt ?? null,
    verifiedAt: base.verifiedAt ?? null,
    isComplete,
    missingFields,
  };
}

export async function getOwnProfile(user) {
  const profile = await StudentProfile.findOne({ user: user.id });
  return formatProfileResponse(profile, user);
}

export async function upsertOwnProfile(user, payload) {
  let profile = await StudentProfile.findOne({ user: user.id });
  if (!profile) {
    profile = new StudentProfile({ user: user.id });
  }

  const nextPhone = payload.phone !== undefined ? payload.phone : profile.phone;
  const nextParentPhone =
    payload.parentPhone !== undefined ? payload.parentPhone : profile.parentPhone;

  if (nextPhone && nextParentPhone && nextPhone === nextParentPhone) {
    throw new AppError(400, ERROR_CODES.VALIDATION_ERROR, "Invalid input", [
      { path: "parentPhone", message: "Parent phone must be different from student phone" },
    ]);
  }

  if (payload.phone !== undefined) {
    const duplicate = await StudentProfile.findOne({
      user: { $ne: user.id },
      phone: payload.phone,
    })
      .select("_id")
      .lean();

    if (duplicate) {
      throw new AppError(409, ERROR_CODES.DUPLICATE_VALUE, "Phone number is already registered", [
        { path: "phone", message: "Phone number is already registered" },
      ]);
    }
  }

  const editableFields = [
    "fullName",
    "phone",
    "parentPhone",
    "permanentAddress",
    "enrollmentNumber",
    "department",
    "year",
    "hostelBlock",
    "roomNumber",
    "parentName",
  ];

  for (const field of editableFields) {
    if (payload[field] !== undefined) {
      profile[field] = payload[field];
    }
  }

  const { isComplete } = computeProfileCompletion(profile);
  profile.isComplete = isComplete;

  if (isComplete && profile.verificationStatus !== "VERIFIED") {
    profile.verificationStatus = "PENDING";
    profile.verificationRemarks = "";
    profile.verifiedBy = null;
    profile.verifiedAt = null;
  }

  try {
    await profile.save();
  } catch (error) {
    if (error?.code === 11000 && error?.keyPattern?.phone) {
      throw new AppError(409, ERROR_CODES.DUPLICATE_VALUE, "Phone number is already registered", [
        { path: "phone", message: "Phone number is already registered" },
      ]);
    }
    throw error;
  }

  return formatProfileResponse(profile, user);
}

async function getOrCreateProfile(user) {
  let profile = await StudentProfile.findOne({ user: user.id });
  if (!profile) {
    profile = new StudentProfile({ user: user.id });
  }
  return profile;
}

function resetVerificationIfEnabled(profile) {
  if (!env.requireProfileVerification) return;
  profile.verificationStatus = "PENDING";
  profile.verificationRemarks = "";
  profile.verificationRequestedAt = null;
  profile.verifiedBy = null;
  profile.verifiedAt = null;
}

export async function submitForVerification(user) {
  const profile = await StudentProfile.findOne({ user: user.id });
  const { isComplete, missingFields } = computeProfileCompletion(profile);

  if (!profile || !isComplete) {
    throw new AppError(
      400,
      ERROR_CODES.VALIDATION_ERROR,
      "Complete your profile before submitting for verification",
      missingFields.map((field) => ({ path: field, message: `${field} is required` })),
    );
  }

  profile.isComplete = true;
  if (profile.verificationStatus !== "VERIFIED") {
    profile.verificationStatus = "PENDING";
    profile.verificationRemarks = "";
    profile.verifiedBy = null;
    profile.verifiedAt = null;
    profile.verificationRequestedAt = new Date();
  }

  await profile.save();
  return formatProfileResponse(profile, user);
}

export async function updateLivePhoto(user, file) {
  if (!file?.buffer) {
    throw new AppError(400, ERROR_CODES.FILE_REQUIRED, "A photo file is required");
  }

  const uploaded = await uploadPrivateFile(file, {
    folder: `svit-gate-pass/students/${user.id}/live-photo`,
  });

  const profile = await getOrCreateProfile(user);
  const previousKey = profile.livePhoto?.publicId || "";

  profile.livePhoto = {
    url: uploaded.url,
    publicId: uploaded.key,
    format: uploaded.format,
    capturedAt: new Date(),
  };
  resetVerificationIfEnabled(profile);
  await profile.save();

  if (previousKey && previousKey !== uploaded.key) {
    await deletePrivateFile(previousKey, { resourceType: "image" }).catch(() => {});
  }

  return formatProfileResponse(profile, user);
}

export async function updateHostelCertificate(user, file) {
  if (!file?.buffer) {
    throw new AppError(400, ERROR_CODES.FILE_REQUIRED, "A certificate file is required");
  }

  const uploaded = await uploadPrivateFile(file, {
    folder: `svit-gate-pass/students/${user.id}/hostel-certificate`,
  });

  const profile = await getOrCreateProfile(user);
  const previousKey = profile.hostelCertificate?.publicId || "";
  const previousResourceType =
    profile.hostelCertificate?.mimeType === "application/pdf" ? "raw" : "image";

  profile.hostelCertificate = {
    url: uploaded.url,
    publicId: uploaded.key,
    format: uploaded.format,
    mimeType: file.mimetype,
    uploadedAt: new Date(),
  };
  resetVerificationIfEnabled(profile);
  await profile.save();

  if (previousKey && previousKey !== uploaded.key) {
    await deletePrivateFile(previousKey, { resourceType: previousResourceType }).catch(() => {});
  }

  return formatProfileResponse(profile, user);
}

export async function updateFeeReceipt(user, file) {
  if (!file?.buffer) {
    throw new AppError(400, ERROR_CODES.FILE_REQUIRED, "A fee receipt file is required");
  }

  const uploaded = await uploadPrivateFile(file, {
    folder: `svit-gate-pass/students/${user.id}/fee-receipt`,
  });

  const profile = await getOrCreateProfile(user);
  const previousKey = profile.feeReceipt?.publicId || "";
  const previousResourceType = profile.feeReceipt?.mimeType === "application/pdf" ? "raw" : "image";

  profile.feeReceipt = {
    url: uploaded.url,
    publicId: uploaded.key,
    format: uploaded.format,
    mimeType: file.mimetype,
    uploadedAt: new Date(),
  };
  resetVerificationIfEnabled(profile);
  await profile.save();

  if (previousKey && previousKey !== uploaded.key) {
    await deletePrivateFile(previousKey, { resourceType: previousResourceType }).catch(() => {});
  }

  return formatProfileResponse(profile, user);
}

export async function getOwnDocumentStream(user, docType) {
  const profile = await getOwnProfile(user);
  const doc = profile?.[docType];

  if (!doc?.url) {
    throw new AppError(404, ERROR_CODES.NOT_FOUND, "Document not found");
  }

  const upstream = await fetch(doc.url);
  if (!upstream.ok) {
    throw new AppError(
      upstream.status === 404 ? 404 : 502,
      upstream.status === 404 ? ERROR_CODES.NOT_FOUND : ERROR_CODES.UPLOAD_FAILED,
      upstream.status === 404 ? "Document not found" : "Could not load document from storage",
    );
  }

  const buffer = Buffer.from(await upstream.arrayBuffer());
  const contentType =
    doc.mimeType ||
    upstream.headers.get("content-type") ||
    (doc.format === "pdf" ? "application/pdf" : "image/jpeg");

  return { buffer, contentType };
}

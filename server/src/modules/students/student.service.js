import { ERROR_CODES } from "../../constants/errorCodes.js";
import { AppError } from "../../utils/AppError.js";
import { StudentProfile } from "./studentProfile.model.js";

const REQUIRED_TEXT_FIELDS = [
  "fullName",
  "phone",
  "parentPhone",
  "permanentAddress",
  "enrollmentNumber",
  "department",
  "hostelBlock",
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
      };

  const { isComplete, missingFields } = computeProfileCompletion(base);

  return {
    ...base,
    enrollmentNumber: base.enrollmentNumber ?? null,
    username: user.username,
    email: user.email,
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

  await profile.save();

  return formatProfileResponse(profile, user);
}

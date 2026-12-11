import { StudentProfile } from "./studentProfile.model.js";

// Fields a student must fill before the profile counts as complete.
// ASSUMPTION (confirm against PRD STU-6): identity + contact + student
// + hostel details and both documents. Adjust this one list if the
// PRD defines completion differently.
export const PROFILE_REQUIRED_FIELDS = Object.freeze([
  "fullName",
  "dateOfBirth",
  "phone",
  "enrollmentNo",
  "branch",
  "hostelName",
  "roomNo",
  "photoUrl",
  "certificateUrl",
]);

export const PROFILE_UPDATEABLE_FIELDS = Object.freeze([
  "fullName",
  "dateOfBirth",
  "gender",
  "phone",
  "permanentAddress",
  "city",
  "state",
  "pincode",
  "enrollmentNo",
  "branch",
  "academicYear",
  "semester",
  "hostelName",
  "roomNo",
  "photoUrl",
  "certificateUrl",
]);

function hasValue(value) {
  if (value === null || value === undefined) {
    return false;
  }
  if (value instanceof Date) {
    return !Number.isNaN(value.getTime());
  }
  if (typeof value === "number") {
    return Number.isFinite(value);
  }
  return String(value).trim().length > 0;
}

export function computeIsComplete(profile) {
  if (!profile) {
    return false;
  }
  return PROFILE_REQUIRED_FIELDS.every((field) => hasValue(profile[field]));
}

async function getOrCreateProfile(userId) {
  const existing = await StudentProfile.findOne({ user: userId });
  if (existing) {
    return existing;
  }

  try {
    return await StudentProfile.create({ user: userId });
  } catch (error) {
    // A parallel first request created it between findOne and create.
    if (error && error.code === 11000) {
      return StudentProfile.findOne({ user: userId });
    }
    throw error;
  }
}

export async function getStudentProfile(userId) {
  const profile = await getOrCreateProfile(userId);

  const isComplete = computeIsComplete(profile);
  if (profile.isComplete !== isComplete) {
    profile.isComplete = isComplete;
    await profile.save();
  }

  return profile.toJSON();
}

export async function updateStudentProfile(userId, patch) {
  const profile = await getOrCreateProfile(userId);

  // Only allow-listed fields are writable. `isComplete`, `user`, and
  // timestamps can never be set from a request body, and the profile
  // is always scoped to the authenticated user (never a body userId).
  for (const field of PROFILE_UPDATEABLE_FIELDS) {
    if (patch[field] !== undefined) {
      profile[field] = patch[field];
    }
  }

  profile.isComplete = computeIsComplete(profile);
  await profile.save();

  return profile.toJSON();
}

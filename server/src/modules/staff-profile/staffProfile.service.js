import { ERROR_CODES } from "../../constants/errorCodes.js";
import { ROLES } from "../../constants/roles.js";
import { AppError } from "../../utils/AppError.js";
import { getSignedFileUrl, uploadPrivateFile } from "../../services/upload.service.js";
import { StaffProfile } from "./staffProfile.model.js";

// Fields each staff role may edit on its own profile. The other
// role's fields are silently ignored (never trusted from the body
// beyond the caller's token role).
const EDITABLE_FIELDS_BY_ROLE = Object.freeze({
  [ROLES.SECURITY]: Object.freeze(["phone", "securityIdNumber"]),
  [ROLES.ADMIN]: Object.freeze(["phone", "designation"]),
});

function extensionFromUrl(url) {
  const match = /\.([a-z0-9]+)(?:[?#]|$)/i.exec(String(url || ""));
  return match ? match[1].toLowerCase() : "";
}

// Stored URLs are signed at upload time and expire quickly, so reads
// regenerate a fresh short-lived signed URL from the stored key.
// Falls back to the stored URL when storage is not configured.
function withFreshSignedUrl(subdoc) {
  if (!subdoc?.publicId) return subdoc;
  try {
    return {
      ...subdoc,
      url: getSignedFileUrl(subdoc.publicId, {
        resourceType: "image",
        format: subdoc.format || extensionFromUrl(subdoc.url),
      }),
    };
  } catch {
    return subdoc;
  }
}

function formatStaffProfileResponse(profileDoc, user) {
  const base = profileDoc
    ? profileDoc.toJSON()
    : {
        id: null,
        user: user.id,
        phone: "",
        securityIdNumber: null,
        designation: "",
        idCardPhoto: { url: "", publicId: "", format: "", uploadedAt: null },
      };

  return {
    ...base,
    securityIdNumber: base.securityIdNumber ?? null,
    designation: base.designation || "",
    idCardPhoto: withFreshSignedUrl(base.idCardPhoto),
    name: user.name || "",
    username: user.username,
    email: user.email,
    role: user.role,
  };
}

async function getOrCreateStaffProfile(user) {
  let profile = await StaffProfile.findOne({ user: user.id });
  if (!profile) {
    profile = new StaffProfile({ user: user.id });
  }
  return profile;
}

export async function getOwnStaffProfile(user) {
  const profile = await StaffProfile.findOne({ user: user.id });
  return formatStaffProfileResponse(profile, user);
}

export async function updateOwnStaffProfile(user, payload) {
  const profile = await getOrCreateStaffProfile(user);

  for (const field of EDITABLE_FIELDS_BY_ROLE[user.role] || []) {
    if (payload[field] !== undefined) {
      profile[field] = payload[field];
    }
  }

  await profile.save();
  return formatStaffProfileResponse(profile, user);
}

export async function updateIdCardPhoto(user, file) {
  if (!file?.buffer) {
    throw new AppError(400, ERROR_CODES.FILE_REQUIRED, "An ID card photo file is required");
  }

  const uploaded = await uploadPrivateFile(file, {
    folder: `svit-gate-pass/staff/${user.id}/id-card-photo`,
  });

  const profile = await getOrCreateStaffProfile(user);
  profile.idCardPhoto = {
    url: uploaded.url,
    publicId: uploaded.key,
    format: uploaded.format,
    uploadedAt: new Date(),
  };
  await profile.save();

  return formatStaffProfileResponse(profile, user);
}

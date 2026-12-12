export const PROFILE_STEPS = [
  { id: "personal", label: "Personal" },
  { id: "contact", label: "Contact & parent" },
  { id: "address", label: "Address" },
  { id: "documents", label: "Documents" },
];

export const REQUIRED_PROFILE_FIELDS = [
  "fullName",
  "phone",
  "parentPhone",
  "permanentAddress",
  "enrollmentNumber",
  "department",
  "hostelBlock",
  "roomNumber",
  "parentName",
  "year",
  "livePhoto",
  "hostelCertificate",
];

const PHONE_PATTERN = /^\+?[0-9]{10,15}$/;
const ENROLLMENT_PATTERN = /^[A-Za-z0-9/_-]+$/;
export const MAX_CERTIFICATE_BYTES = 5 * 1024 * 1024;
const ALLOWED_CERTIFICATE_TYPES = ["application/pdf", "image/jpeg", "image/png"];

function hasText(value) {
  return typeof value === "string" && value.trim().length > 0;
}

export function getMissingFieldsFromProfile(profile) {
  if (!profile) return [...REQUIRED_PROFILE_FIELDS];

  if (Array.isArray(profile.missingFields)) {
    const validSet = new Set(REQUIRED_PROFILE_FIELDS);
    return [...new Set(profile.missingFields.filter((f) => validSet.has(f)))];
  }

  const missing = [];
  for (const field of REQUIRED_PROFILE_FIELDS) {
    if (field === "year") {
      if (typeof profile.year !== "number" || !Number.isInteger(profile.year)) {
        missing.push("year");
      }
    } else if (field === "livePhoto") {
      if (!hasText(profile.livePhoto?.url)) missing.push("livePhoto");
    } else if (field === "hostelCertificate") {
      if (!hasText(profile.hostelCertificate?.url)) missing.push("hostelCertificate");
    } else if (!hasText(profile[field])) {
      missing.push(field);
    }
  }
  return missing;
}

export function getProfileCompletion(profile) {
  const totalCount = REQUIRED_PROFILE_FIELDS.length;
  const missingFields = getMissingFieldsFromProfile(profile);
  const completedCount = Math.max(0, totalCount - missingFields.length);
  const percentage = Math.round((completedCount / totalCount) * 100);
  const isComplete =
    typeof profile?.isComplete === "boolean" ? profile.isComplete : missingFields.length === 0;

  return {
    percentage,
    completedCount,
    totalCount,
    isComplete,
    missingFields,
  };
}

export function validateProfileStep(stepId, values) {
  const errors = {};

  if (stepId === "personal") {
    const fullName = (values.fullName || "").trim();
    const enrollmentNumber = (values.enrollmentNumber || "").trim();
    const department = (values.department || "").trim();
    const yearValue = Number(values.year);

    if (fullName.length < 2 || fullName.length > 100) {
      errors.fullName = "Full name must be between 2 and 100 characters.";
    }
    if (enrollmentNumber.length < 3 || enrollmentNumber.length > 30) {
      errors.enrollmentNumber = "Enrollment number must be between 3 and 30 characters.";
    } else if (!ENROLLMENT_PATTERN.test(enrollmentNumber)) {
      errors.enrollmentNumber =
        "Enrollment number may only contain letters, numbers, slashes, underscores, and hyphens.";
    }
    if (department.length < 2 || department.length > 100) {
      errors.department = "Department must be between 2 and 100 characters.";
    }
    if (!Number.isInteger(yearValue) || yearValue < 1 || yearValue > 6) {
      errors.year = "Year must be a whole number between 1 and 6.";
    }
  }

  if (stepId === "contact") {
    const phone = (values.phone || "").trim();
    const parentName = (values.parentName || "").trim();
    const parentPhone = (values.parentPhone || "").trim();

    if (!PHONE_PATTERN.test(phone)) {
      errors.phone = "Phone number must be 10 to 15 digits.";
    }
    if (parentName.length < 2 || parentName.length > 100) {
      errors.parentName = "Parent name must be between 2 and 100 characters.";
    }
    if (!PHONE_PATTERN.test(parentPhone)) {
      errors.parentPhone = "Parent phone number must be 10 to 15 digits.";
    } else if (phone && parentPhone === phone) {
      errors.parentPhone = "Parent phone must be different from student phone.";
    }
  }

  if (stepId === "address") {
    const permanentAddress = (values.permanentAddress || "").trim();
    const hostelBlock = (values.hostelBlock || "").trim();
    const roomNumber = (values.roomNumber || "").trim();

    if (permanentAddress.length < 5 || permanentAddress.length > 500) {
      errors.permanentAddress = "Permanent address must be between 5 and 500 characters.";
    }
    if (hostelBlock.length < 1 || hostelBlock.length > 50) {
      errors.hostelBlock = "Hostel block is required (max 50 characters).";
    }
    if (roomNumber.length < 1 || roomNumber.length > 20) {
      errors.roomNumber = "Room number is required (max 20 characters).";
    }
  }

  return errors;
}

export function buildStepPayload(stepId, values) {
  if (stepId === "personal") {
    return {
      fullName: values.fullName.trim(),
      enrollmentNumber: values.enrollmentNumber.trim().toUpperCase(),
      department: values.department.trim(),
      year: Number(values.year),
    };
  }

  if (stepId === "contact") {
    return {
      phone: values.phone.trim(),
      parentName: values.parentName.trim(),
      parentPhone: values.parentPhone.trim(),
    };
  }

  if (stepId === "address") {
    return {
      permanentAddress: values.permanentAddress.trim(),
      hostelBlock: values.hostelBlock.trim(),
      roomNumber: values.roomNumber.trim(),
    };
  }

  return {};
}

const ERROR_CODE_MESSAGES = {
  VALIDATION_ERROR: "Please fix the highlighted fields.",
  CONFLICT: "This enrollment number is already linked to another profile.",
  DUPLICATE_KEY: "This enrollment number is already linked to another profile.",
  FILE_TOO_LARGE: "File exceeds the 5 MB size limit.",
  INVALID_FILE_TYPE: "Invalid file type. Allowed types: PDF, JPG, PNG.",
  UNAUTHORIZED: "Your session has expired. Please log in again.",
  FORBIDDEN: "You do not have permission to update this profile.",
};

export function extractProfileApiError(error) {
  const apiError = error?.response?.data?.error;
  const code = apiError?.code;
  const fieldErrors = {};

  if (Array.isArray(apiError?.details)) {
    for (const detail of apiError.details) {
      if (detail?.path && detail?.message && !fieldErrors[detail.path]) {
        fieldErrors[detail.path] = detail.message;
      }
    }
  }

  const message =
    (code && ERROR_CODE_MESSAGES[code]) ||
    apiError?.message ||
    "Could not save your profile. Please try again.";

  return { message, fieldErrors };
}

const ALLOWED_CERTIFICATE_EXTENSIONS = /\.(pdf|jpe?g|png)$/i;

export function validateCertificateFile(file) {
  if (!file) return "Please select a certificate file.";
  const hasValidMime = ALLOWED_CERTIFICATE_TYPES.includes(file.type);
  const hasValidExt = !file.name || ALLOWED_CERTIFICATE_EXTENSIONS.test(file.name);
  if (!hasValidMime || !hasValidExt) {
    return "Certificate must be a PDF, JPG, or PNG file.";
  }
  if (file.size > MAX_CERTIFICATE_BYTES) {
    return "Certificate file must be 5 MB or smaller.";
  }
  return "";
}

export function dataUrlToFile(dataUrl, filename = "live-photo.png") {
  const [header, base64] = String(dataUrl).split(",");
  const mimeMatch = /data:([^;]+);/.exec(header || "");
  const mimeType = mimeMatch ? mimeMatch[1] : "image/png";
  const binary = atob(base64 || "");
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new File([bytes], filename, { type: mimeType });
}

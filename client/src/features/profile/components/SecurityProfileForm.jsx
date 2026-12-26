import { useEffect, useState } from "react";
import { toast } from "sonner";
import Button from "../../../components/ui/Button.jsx";
import Input from "../../../components/ui/Input.jsx";
import Skeleton from "../../../components/ui/Skeleton.jsx";
import { useAuth } from "../../auth/hooks/useAuth.js";
import {
  useStaffProfile,
  useUpdateStaffProfile,
  useUploadIdCardPhoto,
} from "../hooks/useStaffProfile.js";
import { extractProfileApiError, MAX_CERTIFICATE_BYTES } from "../utils/profileValidation.js";

const PHONE_PATTERN = /^\+?[0-9]{10,15}$/;
const SECURITY_ID_PATTERN = /^[A-Za-z0-9/_-]+$/;
const ALLOWED_PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"];
const ALLOWED_PHOTO_EXTENSIONS = /\.(jpe?g|png|webp)$/i;

function validateIdCardPhotoFile(file) {
  if (!file) return "Please select an image file.";
  const hasValidMime = ALLOWED_PHOTO_TYPES.includes(file.type);
  const hasValidExt = !file.name || ALLOWED_PHOTO_EXTENSIONS.test(file.name);
  if (!hasValidMime || !hasValidExt) {
    return "ID card photo must be a JPG, PNG, or WebP image.";
  }
  if (file.size > MAX_CERTIFICATE_BYTES) {
    return "ID card photo must be 5 MB or smaller.";
  }
  return "";
}

export default function SecurityProfileForm() {
  const { user } = useAuth();
  const { data, isLoading, isError, refetch } = useStaffProfile();
  const updateStaffProfile = useUpdateStaffProfile();
  const uploadIdCardPhoto = useUploadIdCardPhoto();

  const profile = data?.profile;

  const [phone, setPhone] = useState("");
  const [securityIdNumber, setSecurityIdNumber] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState("");
  const [photoError, setPhotoError] = useState("");
  const [photoPreviewUrl, setPhotoPreviewUrl] = useState("");
  const [photoProgress, setPhotoProgress] = useState(null);

  useEffect(() => {
    if (profile) {
      setPhone(profile.phone || "");
      setSecurityIdNumber(profile.securityIdNumber || "");
    }
  }, [profile]);

  useEffect(() => {
    return () => {
      if (photoPreviewUrl) {
        URL.revokeObjectURL(photoPreviewUrl);
      }
    };
  }, [photoPreviewUrl]);

  if (isLoading) {
    return (
      <section className="glass profile-panel" role="status">
        <span className="sr-only">Loading staff profile...</span>
        <div className="stack">
          <Skeleton width="45%" height="22px" />
          <Skeleton variant="card" height="180px" />
        </div>
      </section>
    );
  }

  if (isError && !profile) {
    return (
      <section className="card profile-panel" role="alert">
        <p className="field-error">Could not load your staff profile. Please try again.</p>
        <Button type="button" variant="secondary" onClick={() => refetch()}>
          Retry
        </Button>
      </section>
    );
  }

  const displayName = profile?.name || user?.name || "Security staff";
  const username = profile?.username || user?.username || "";
  const email = profile?.email || user?.email || "";
  const savedPhotoUrl = profile?.idCardPhoto?.url || "";
  const previewSrc = photoPreviewUrl || savedPhotoUrl;

  async function handleSubmit(event) {
    event.preventDefault();
    const errors = {};
    const trimmedPhone = phone.trim();
    const trimmedSecurityId = securityIdNumber.trim();

    if (trimmedPhone && !PHONE_PATTERN.test(trimmedPhone)) {
      errors.phone = "Phone number must be 10 to 15 digits.";
    }
    if (trimmedSecurityId) {
      if (trimmedSecurityId.length < 3 || trimmedSecurityId.length > 30) {
        errors.securityIdNumber = "Security ID number must be between 3 and 30 characters.";
      } else if (!SECURITY_ID_PATTERN.test(trimmedSecurityId)) {
        errors.securityIdNumber =
          "Security ID number may only contain letters, numbers, slashes, underscores, and hyphens.";
      }
    }

    if (!trimmedPhone && !trimmedSecurityId) {
      setFormError("Enter a phone number or security ID number to save.");
      return;
    }

    setFieldErrors(errors);
    setFormError("");
    if (Object.keys(errors).length > 0) return;

    const payload = {};
    if (trimmedPhone) payload.phone = trimmedPhone;
    if (trimmedSecurityId) payload.securityIdNumber = trimmedSecurityId.toUpperCase();

    try {
      await updateStaffProfile.mutateAsync(payload);
      toast.success("Staff profile saved.");
    } catch (error) {
      const parsed = extractProfileApiError(error);
      setFieldErrors(parsed.fieldErrors);
      setFormError(parsed.message);
      toast.error(parsed.message);
    }
  }

  async function handlePhotoChange(event) {
    const file = event.target.files?.[0] || null;
    if (!file) return;

    const validationError = validateIdCardPhotoFile(file);
    if (validationError) {
      setPhotoError(validationError);
      event.target.value = "";
      return;
    }

    setPhotoError("");
    if (photoPreviewUrl) {
      URL.revokeObjectURL(photoPreviewUrl);
    }
    const nextPreview = typeof URL.createObjectURL === "function" ? URL.createObjectURL(file) : "";
    setPhotoPreviewUrl(nextPreview);
    setPhotoProgress(0);

    try {
      await uploadIdCardPhoto.mutateAsync({
        file,
        onProgress: (percent) => setPhotoProgress(percent),
      });
      setPhotoProgress(100);
      toast.success("ID card photo uploaded.");
    } catch (error) {
      const parsed = extractProfileApiError(error);
      setPhotoError(parsed.message);
      toast.error(parsed.message);
    } finally {
      setPhotoProgress(null);
    }
  }

  const progressValue =
    typeof photoProgress === "number" ? Math.max(0, Math.min(100, photoProgress)) : 0;

  return (
    <section className="glass profile-panel">
      {formError && (
        <p className="field-error" role="alert">
          {formError}
        </p>
      )}

      <form className="form-stack" onSubmit={handleSubmit} noValidate>
        <div className="profile-fields">
          <Input label="Name" name="name" value={displayName} readOnly disabled />
          <Input label="Username" name="username" value={username} readOnly disabled />
        </div>
        <Input label="Email" name="email" type="email" value={email} readOnly disabled />
        <div className="profile-fields">
          <Input
            label="Phone number"
            name="phone"
            type="tel"
            value={phone}
            onChange={(e) => {
              setPhone(e.target.value);
              setFieldErrors((prev) => ({ ...prev, phone: undefined }));
              setFormError("");
            }}
            error={fieldErrors.phone}
            placeholder="10 to 15 digits"
          />
          <Input
            label="Security ID number"
            name="securityIdNumber"
            value={securityIdNumber}
            onChange={(e) => {
              setSecurityIdNumber(e.target.value);
              setFieldErrors((prev) => ({ ...prev, securityIdNumber: undefined }));
              setFormError("");
            }}
            error={fieldErrors.securityIdNumber}
            placeholder="e.g. SEC-001"
          />
        </div>
        <div className="form-actions-row">
          <Button type="submit" disabled={updateStaffProfile.isPending}>
            {updateStaffProfile.isPending ? "Saving..." : "Save profile"}
          </Button>
        </div>
      </form>

      <hr className="section-divider" />

      <div className="form-stack">
        <Input
          label="ID card photo (JPG, PNG, or WebP, max 5 MB)"
          type="file"
          accept="image/jpeg,image/png,image/webp"
          disabled={uploadIdCardPhoto.isPending}
          error={photoError}
          onChange={handlePhotoChange}
        />

        {uploadIdCardPhoto.isPending && (
          <div className="upload-progress">
            <div className="profile-progress-meta">
              <span className="field-hint">Uploading ID card photo...</span>
              <span className="field-hint">{progressValue}%</span>
            </div>
            <div
              className="profile-progress-track"
              role="progressbar"
              aria-label="ID card photo upload progress"
              aria-valuenow={progressValue}
              aria-valuemin={0}
              aria-valuemax={100}
            >
              <div className="profile-progress-fill" style={{ width: `${progressValue}%` }} />
            </div>
          </div>
        )}

        {previewSrc && (
          <img src={previewSrc} alt="Security ID card photo" className="camera-preview" />
        )}
      </div>
    </section>
  );
}

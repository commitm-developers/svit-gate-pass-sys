import { useEffect, useId, useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import Button from "../../../components/ui/Button.jsx";
import Input from "../../../components/ui/Input.jsx";
import Skeleton from "../../../components/ui/Skeleton.jsx";
import { ROUTES } from "../../../constants/routes.js";
import { useAuth } from "../../auth/hooks/useAuth.js";
import {
  useProfile,
  useUpdateProfile,
  useUploadHostelCertificate,
  useUploadLivePhoto,
} from "../hooks/useProfile.js";
import {
  buildStepPayload,
  dataUrlToFile,
  extractProfileApiError,
  getProfileCompletion,
  PROFILE_STEPS,
  validateProfileStep,
} from "../utils/profileValidation.js";
import CameraCapture from "./CameraCapture.jsx";
import CertificateUpload from "./CertificateUpload.jsx";
import ProfileSteps from "./ProfileSteps.jsx";

function toFormValues(profile, fallbackName = "") {
  return {
    fullName: profile?.fullName || fallbackName,
    enrollmentNumber: profile?.enrollmentNumber || "",
    department: profile?.department || "",
    year: profile?.year ? String(profile.year) : "",
    phone: profile?.phone || "",
    parentName: profile?.parentName || "",
    parentPhone: profile?.parentPhone || "",
    permanentAddress: profile?.permanentAddress || "",
    hostelBlock: profile?.hostelBlock || "",
    roomNumber: profile?.roomNumber || "",
  };
}

export default function StudentProfileForm() {
  const { user } = useAuth();
  const { data, isLoading, isError, refetch } = useProfile();
  const updateProfile = useUpdateProfile();
  const uploadLivePhoto = useUploadLivePhoto();
  const uploadCertificate = useUploadHostelCertificate();

  const profile = data?.profile;
  const fallbackName = user?.name || "";
  const addressId = useId();
  const addressErrorId = `${addressId}-error`;

  const [currentStep, setCurrentStep] = useState(0);
  const [values, setValues] = useState(() => toFormValues(profile, fallbackName));
  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState("");
  const [photoError, setPhotoError] = useState("");
  const [certificateError, setCertificateError] = useState("");
  const [certificateProgress, setCertificateProgress] = useState(null);
  const [pendingPhotoFile, setPendingPhotoFile] = useState(null);
  const [photoCleared, setPhotoCleared] = useState(false);
  const [pendingCertificateFile, setPendingCertificateFile] = useState(null);
  const [isSavingDocuments, setIsSavingDocuments] = useState(false);

  useEffect(() => {
    if (profile) {
      setValues(toFormValues(profile, fallbackName));
    }
  }, [profile, fallbackName]);

  if (isLoading) {
    return (
      <section className="glass profile-panel" role="status">
        <span className="sr-only">Loading your profile...</span>
        <div className="stack">
          <Skeleton width="55%" height="22px" />
          <Skeleton height="10px" />
          <Skeleton variant="card" height="220px" />
        </div>
      </section>
    );
  }

  if (isError && !profile) {
    return (
      <section className="card profile-panel" role="alert">
        <p className="field-error">Could not load your profile. Please try again.</p>
        <Button type="button" variant="secondary" onClick={() => refetch()}>
          Retry
        </Button>
      </section>
    );
  }

  const step = PROFILE_STEPS[currentStep];
  const completion = getProfileCompletion(profile);
  const username = profile?.username || user?.username || "";
  const email = profile?.email || user?.email || "";

  function updateField(name, value) {
    setValues((prev) => ({ ...prev, [name]: value }));
    setFieldErrors((prev) => {
      if (!prev[name]) return prev;
      const next = { ...prev };
      delete next[name];
      return next;
    });
    setFormError("");
  }

  function goToStep(index) {
    setFieldErrors({});
    setFormError("");
    setCurrentStep(index);
  }

  async function handleSaveStep(event) {
    event.preventDefault();
    const errors = validateProfileStep(step.id, values);
    setFieldErrors(errors);
    setFormError("");

    if (Object.keys(errors).length > 0) {
      return;
    }

    try {
      const payload = buildStepPayload(step.id, values);
      await updateProfile.mutateAsync(payload);
      toast.success("Profile saved.");
      if (currentStep < PROFILE_STEPS.length - 1) {
        setCurrentStep((prev) => prev + 1);
      }
    } catch (error) {
      const parsed = extractProfileApiError(error);
      setFieldErrors(parsed.fieldErrors);
      setFormError(parsed.message);
      toast.error(parsed.message);
    }
  }

  function handlePhotoCapture(dataUrl) {
    setPhotoError("");
    const file = dataUrlToFile(dataUrl, "live-photo.png");
    setPendingPhotoFile(file);
    setPhotoCleared(false);
  }

  function handlePhotoRetake() {
    setPhotoError("");
    setPendingPhotoFile(null);
    setPhotoCleared(true);
  }

  function handleCertificateChange(file) {
    setCertificateError("");
    setPendingCertificateFile(file || null);
  }

  async function handleSaveDocuments(event) {
    event.preventDefault();
    const hasPhoto = Boolean(pendingPhotoFile || (!photoCleared && profile?.livePhoto?.url));
    const hasCertificate = Boolean(pendingCertificateFile || profile?.hostelCertificate?.url);

    let missing = false;
    if (!hasPhoto) {
      setPhotoError("Please capture a live photo before saving.");
      missing = true;
    } else {
      setPhotoError("");
    }

    if (!hasCertificate) {
      setCertificateError("Please select a hostel certificate before saving.");
      missing = true;
    } else {
      setCertificateError("");
    }

    if (missing) {
      return;
    }

    if (!pendingPhotoFile && !pendingCertificateFile) {
      toast.success("Documents are already saved.");
      return;
    }

    setFormError("");
    setIsSavingDocuments(true);
    try {
      if (pendingPhotoFile) {
        await uploadLivePhoto.mutateAsync(pendingPhotoFile);
        setPendingPhotoFile(null);
        setPhotoCleared(false);
      }

      if (pendingCertificateFile) {
        setCertificateProgress(0);
        await uploadCertificate.mutateAsync({
          file: pendingCertificateFile,
          onProgress: (percent) => setCertificateProgress(percent),
        });
        setCertificateProgress(100);
        setPendingCertificateFile(null);
      }

      toast.success("Documents saved.");
    } catch (error) {
      const parsed = extractProfileApiError(error);
      setFormError(parsed.message);
      toast.error(parsed.message);
    } finally {
      setCertificateProgress(null);
      setIsSavingDocuments(false);
    }
  }

  return (
    <section className="glass profile-panel">
      <ProfileSteps
        currentStep={currentStep}
        onStepChange={goToStep}
        percentage={completion.percentage}
        isComplete={completion.isComplete}
      />

      {formError && (
        <p className="field-error" role="alert">
          {formError}
        </p>
      )}

      {step.id !== "documents" ? (
        <form className="form-stack" onSubmit={handleSaveStep} noValidate>
          {step.id === "personal" && (
            <>
              <Input
                label="Full name"
                name="fullName"
                value={values.fullName}
                onChange={(e) => updateField("fullName", e.target.value)}
                error={fieldErrors.fullName}
                required
              />
              <Input label="Username" name="username" value={username} readOnly disabled />
              <Input
                label="Enrollment number"
                name="enrollmentNumber"
                value={values.enrollmentNumber}
                onChange={(e) => updateField("enrollmentNumber", e.target.value)}
                error={fieldErrors.enrollmentNumber}
                placeholder="e.g. SVIT2024CS001"
                required
              />
              <div className="profile-fields">
                <Input
                  label="Department"
                  name="department"
                  value={values.department}
                  onChange={(e) => updateField("department", e.target.value)}
                  error={fieldErrors.department}
                  placeholder="e.g. Computer Engineering"
                  required
                />
                <Input
                  label="Year"
                  name="year"
                  type="number"
                  min={1}
                  max={6}
                  step={1}
                  value={values.year}
                  onChange={(e) => updateField("year", e.target.value)}
                  error={fieldErrors.year}
                  placeholder="1 to 6"
                  required
                />
              </div>
            </>
          )}

          {step.id === "contact" && (
            <>
              <Input label="Email" name="email" type="email" value={email} readOnly disabled />
              <Input
                label="Phone number"
                name="phone"
                type="tel"
                inputMode="numeric"
                maxLength={10}
                value={values.phone}
                onChange={(e) => updateField("phone", e.target.value.replace(/\D/g, "").slice(0, 10))}
                error={fieldErrors.phone}
                placeholder="10-digit mobile number"
                required
              />
              <Input
                label="Parent name"
                name="parentName"
                value={values.parentName}
                onChange={(e) => updateField("parentName", e.target.value)}
                error={fieldErrors.parentName}
                required
              />
              <Input
                label="Parent phone number"
                name="parentPhone"
                type="tel"
                inputMode="numeric"
                maxLength={10}
                value={values.parentPhone}
                onChange={(e) =>
                  updateField("parentPhone", e.target.value.replace(/\D/g, "").slice(0, 10))
                }
                error={fieldErrors.parentPhone}
                placeholder="10-digit mobile number"
                required
              />
            </>
          )}

          {step.id === "address" && (
            <>
              <div className="field">
                <label htmlFor={addressId}>Permanent address</label>
                <textarea
                  id={addressId}
                  name="permanentAddress"
                  className="input textarea"
                  rows={3}
                  value={values.permanentAddress}
                  onChange={(e) => updateField("permanentAddress", e.target.value)}
                  aria-invalid={fieldErrors.permanentAddress ? true : undefined}
                  aria-describedby={fieldErrors.permanentAddress ? addressErrorId : undefined}
                  required
                />
                {fieldErrors.permanentAddress ? (
                  <span id={addressErrorId} className="field-error">
                    {fieldErrors.permanentAddress}
                  </span>
                ) : null}
              </div>
              <div className="profile-fields">
                <Input
                  label="Hostel block"
                  name="hostelBlock"
                  value={values.hostelBlock}
                  onChange={(e) => updateField("hostelBlock", e.target.value)}
                  error={fieldErrors.hostelBlock}
                  placeholder="e.g. Block A"
                  required
                />
                <Input
                  label="Room number"
                  name="roomNumber"
                  value={values.roomNumber}
                  onChange={(e) => updateField("roomNumber", e.target.value)}
                  error={fieldErrors.roomNumber}
                  placeholder="e.g. 204"
                  required
                />
              </div>
            </>
          )}

          <div className="form-actions-row">
            {currentStep > 0 && (
              <Button
                type="button"
                variant="secondary"
                onClick={() => goToStep(currentStep - 1)}
                disabled={updateProfile.isPending}
              >
                Back
              </Button>
            )}
            <Button type="submit" disabled={updateProfile.isPending}>
              {updateProfile.isPending ? "Saving..." : "Save & continue"}
            </Button>
          </div>
        </form>
      ) : (
        <form className="form-stack" onSubmit={handleSaveDocuments} noValidate>
          <div className="profile-fields">
            <CameraCapture
              onCapture={handlePhotoCapture}
              onRetake={handlePhotoRetake}
              existingPhotoUrl={photoCleared ? "" : profile?.livePhoto?.url || ""}
              isUploading={isSavingDocuments && Boolean(pendingPhotoFile)}
              uploadError={photoError}
            />
            <CertificateUpload
              onChange={handleCertificateChange}
              existingCertificate={profile?.hostelCertificate}
              isUploading={isSavingDocuments && Boolean(pendingCertificateFile)}
              uploadProgress={certificateProgress}
              error={certificateError}
            />
          </div>

          {completion.isComplete && !photoCleared && !pendingPhotoFile && !pendingCertificateFile ? (
            <div className="profile-complete-banner" role="status">
              <p>Your profile is 100% complete. You can now request a gate pass.</p>
              <Link to={ROUTES.CREATE_PASS}>Request a gate pass</Link>
            </div>
          ) : (
            <p className="field-hint">
              {pendingPhotoFile || pendingCertificateFile
                ? "Click Save & continue to store your photo and hostel certificate."
                : `Missing ${completion.missingFields.length} of ${completion.totalCount} required items: ${completion.missingFields.join(", ")}.`}
            </p>
          )}

          <div className="form-actions-row">
            <Button
              type="button"
              variant="secondary"
              onClick={() => goToStep(currentStep - 1)}
              disabled={isSavingDocuments}
            >
              Back
            </Button>
            <Button type="submit" disabled={isSavingDocuments}>
              {isSavingDocuments ? "Saving..." : "Save & continue"}
            </Button>
          </div>
        </form>
      )}
    </section>
  );
}

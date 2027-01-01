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
  useSubmitVerification,
  useUpdateProfile,
  useUploadFeeReceipt,
  useUploadHostelCertificate,
  useUploadLivePhoto,
} from "../hooks/useProfile.js";
import {
  buildStepPayload,
  dataUrlToFile,
  DEPARTMENT_OPTIONS,
  extractProfileApiError,
  getProfileCompletion,
  PROFILE_STEPS,
  validateProfileStep,
} from "../utils/profileValidation.js";
import LivenessCamera from "./LivenessCamera.jsx";
import CertificateUpload from "./CertificateUpload.jsx";
import ProfileSteps from "./ProfileSteps.jsx";

function toFormValues(profile, fallbackName = "") {
  return {
    fullName: profile?.fullName || fallbackName,
    department: profile?.department || "",
    year: profile?.year ? String(profile.year) : "",
    phone: profile?.phone || "",
    parentName: profile?.parentName || "",
    parentPhone: profile?.parentPhone || "",
    permanentAddress: profile?.permanentAddress || "",
    roomNumber: profile?.roomNumber || "",
  };
}

export default function StudentProfileForm() {
  const { user } = useAuth();
  const { data, isLoading, isError, refetch } = useProfile();
  const updateProfile = useUpdateProfile();
  const submitVerification = useSubmitVerification();
  const uploadLivePhoto = useUploadLivePhoto();
  const uploadCertificate = useUploadHostelCertificate();
  const uploadFeeReceipt = useUploadFeeReceipt();

  const profile = data?.profile;
  const fallbackName = user?.name || "";
  const addressId = useId();
  const addressErrorId = `${addressId}-error`;
  const departmentId = useId();
  const departmentErrorId = `${departmentId}-error`;

  const [currentStep, setCurrentStep] = useState(0);
  const [values, setValues] = useState(() => toFormValues(profile, fallbackName));
  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState("");
  const [photoError, setPhotoError] = useState("");
  const [certificateError, setCertificateError] = useState("");
  const [certificateProgress, setCertificateProgress] = useState(null);
  const [feeReceiptError, setFeeReceiptError] = useState("");
  const [feeReceiptProgress, setFeeReceiptProgress] = useState(null);
  const [pendingPhotoFile, setPendingPhotoFile] = useState(null);
  const [photoCleared, setPhotoCleared] = useState(false);
  const [pendingCertificateFile, setPendingCertificateFile] = useState(null);
  const [pendingFeeReceiptFile, setPendingFeeReceiptFile] = useState(null);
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
  const hasPendingFiles = Boolean(
    pendingPhotoFile || pendingCertificateFile || pendingFeeReceiptFile,
  );
  const isDocumentsSavedComplete = completion.isComplete && !photoCleared && !hasPendingFiles;
  const isVerified = profile?.verificationStatus === "VERIFIED";
  const isRejected = profile?.verificationStatus === "REJECTED";
  const isSubmittedPending = Boolean(
    profile?.verificationStatus === "PENDING" && profile?.verificationRequestedAt,
  );
  const showVerifyAction = isDocumentsSavedComplete && !isVerified && !isSubmittedPending;

  async function handleSubmitForVerification() {
    setFormError("");
    try {
      await submitVerification.mutateAsync();
      toast.success("Profile sent to admin for verification.");
    } catch (error) {
      const parsed = extractProfileApiError(error);
      setFormError(parsed.message);
      toast.error(parsed.message);
    }
  }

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

  function handlePhotoCapture(captured) {
    setPhotoError("");
    const file =
      typeof captured === "string" ? dataUrlToFile(captured, "live-photo.png") : captured || null;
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

  function handleFeeReceiptChange(file) {
    setFeeReceiptError("");
    setPendingFeeReceiptFile(file || null);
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

    if (!pendingPhotoFile && !pendingCertificateFile && !pendingFeeReceiptFile) {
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

      if (pendingFeeReceiptFile) {
        setFeeReceiptProgress(0);
        await uploadFeeReceipt.mutateAsync({
          file: pendingFeeReceiptFile,
          onProgress: (percent) => setFeeReceiptProgress(percent),
        });
        setFeeReceiptProgress(100);
        setPendingFeeReceiptFile(null);
      }

      toast.success("Documents saved.");
    } catch (error) {
      const parsed = extractProfileApiError(error);
      setFormError(parsed.message);
      toast.error(parsed.message);
    } finally {
      setCertificateProgress(null);
      setFeeReceiptProgress(null);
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
              <div className="profile-fields">
                <div className="field">
                  <label htmlFor={departmentId}>Department</label>
                  <select
                    id={departmentId}
                    name="department"
                    className={`input${fieldErrors.department ? " input-error" : ""}`}
                    value={values.department}
                    onChange={(e) => updateField("department", e.target.value)}
                    aria-invalid={fieldErrors.department ? true : undefined}
                    aria-describedby={fieldErrors.department ? departmentErrorId : undefined}
                    required
                  >
                    <option value="">Select department</option>
                    {DEPARTMENT_OPTIONS.map((option) => (
                      <option key={option} value={option}>
                        {option}
                      </option>
                    ))}
                  </select>
                  {fieldErrors.department ? (
                    <span id={departmentErrorId} className="field-error">
                      {fieldErrors.department}
                    </span>
                  ) : null}
                </div>
                <Input
                  label="Year"
                  name="year"
                  type="number"
                  min={1}
                  max={4}
                  step={1}
                  value={values.year}
                  onChange={(e) => updateField("year", e.target.value)}
                  error={fieldErrors.year}
                  placeholder="1 to 4"
                  required
                />
              </div>
              <Input
                label="Room number"
                name="roomNumber"
                value={values.roomNumber}
                onChange={(e) => updateField("roomNumber", e.target.value)}
                error={fieldErrors.roomNumber}
                placeholder="e.g. 204"
                required
              />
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
                onChange={(e) =>
                  updateField("phone", e.target.value.replace(/\D/g, "").slice(0, 10))
                }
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
            <LivenessCamera
              onCapture={handlePhotoCapture}
              onRetake={handlePhotoRetake}
              existingPhotoUrl={photoCleared ? "" : profile?.livePhoto?.url || ""}
              isUploading={isSavingDocuments && Boolean(pendingPhotoFile)}
              uploadError={photoError}
            />
            <CertificateUpload
              onChange={handleCertificateChange}
              existingCertificate={profile?.hostelCertificate}
              viewUrl="/api/v1/profile/documents/hostelCertificate"
              isUploading={isSavingDocuments && Boolean(pendingCertificateFile)}
              uploadProgress={certificateProgress}
              error={certificateError}
            />
            <CertificateUpload
              onChange={handleFeeReceiptChange}
              existingCertificate={profile?.feeReceipt}
              viewUrl="/api/v1/profile/documents/feeReceipt"
              isUploading={isSavingDocuments && Boolean(pendingFeeReceiptFile)}
              uploadProgress={feeReceiptProgress}
              error={feeReceiptError}
              label="Fee receipt (PDF, JPG, or PNG, max 5 MB)"
              dropzoneText="Upload hostel fee receipt"
              updateLabel="Update fee receipt"
              documentLabel="fee receipt"
              uploadingText="Uploading fee receipt..."
            />
          </div>

          {isDocumentsSavedComplete ? (
            isVerified ? (
              <div className="profile-complete-banner" role="status">
                <p>Your profile is verified. You can now request a gate pass.</p>
                <Link to={ROUTES.CREATE_PASS}>Request a gate pass</Link>
              </div>
            ) : isSubmittedPending ? (
              <div className="profile-complete-banner" role="status">
                <p>
                  Your profile has been sent to the admin for verification. You can request a gate
                  pass once it is verified.
                </p>
              </div>
            ) : isRejected ? (
              <div className="profile-complete-banner" role="alert">
                <p>
                  Your profile was rejected by an admin
                  {profile?.verificationRemarks ? `: ${profile.verificationRemarks}. ` : ". "}
                  Edit your details if needed and click Verify to resubmit.
                </p>
              </div>
            ) : (
              <div className="profile-complete-banner" role="status">
                <p>
                  Your profile is 100% complete. Once the admin verifies your profile, you will be
                  able to request a gate pass.
                </p>
              </div>
            )
          ) : (
            <p className="field-hint">
              {hasPendingFiles
                ? "Click Save & continue to store your documents."
                : `Missing ${completion.missingFields.length} of ${completion.totalCount} required items: ${completion.missingFields.join(", ")}.`}
            </p>
          )}

          <div className="form-actions-row">
            <Button
              type="button"
              variant="secondary"
              onClick={() => goToStep(currentStep - 1)}
              disabled={isSavingDocuments || submitVerification.isPending}
            >
              Back
            </Button>
            {isDocumentsSavedComplete && isSubmittedPending ? (
              <Button type="button" disabled>
                Sent
              </Button>
            ) : showVerifyAction ? (
              <Button
                type="button"
                onClick={handleSubmitForVerification}
                disabled={submitVerification.isPending}
              >
                {submitVerification.isPending ? "Submitting..." : "Verify"}
              </Button>
            ) : (
              <Button type="submit" disabled={isSavingDocuments}>
                {isSavingDocuments ? "Saving..." : "Save & continue"}
              </Button>
            )}
          </div>
        </form>
      )}
    </section>
  );
}

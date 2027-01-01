import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import Button from "../../../components/ui/Button.jsx";
import Input from "../../../components/ui/Input.jsx";
import Loader from "../../../components/ui/Loader.jsx";
import { ROUTES } from "../../../constants/routes.js";
import { parseIstDateTimeLocal, toIstDateTimeInputValue } from "../../../utils/ist.js";
import { useAuth } from "../../auth/hooks/useAuth.js";
import { useProfile } from "../../profile/hooks/useProfile.js";
import { useQrSettings } from "../../settings/hooks/useQrSettings.js";
import { useCreatePass } from "../hooks/usePasses.js";

function formatToday(date) {
  return new Intl.DateTimeFormat("en-IN", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone: "Asia/Kolkata",
  }).format(date);
}

export default function PassForm({ onSuccess }) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { data: profileData, isLoading: isProfileLoading } = useProfile();
  const { data: qrSettings } = useQrSettings();
  const profile = profileData?.profile;
  const createPass = useCreatePass();
  const submittingRef = useRef(false);

  const [purpose, setPurpose] = useState("");
  const [destination, setDestination] = useState("");
  const [outTime, setOutTime] = useState("");
  const [inTime, setInTime] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});
  const [now] = useState(() => new Date());

  // The QR activation lead time comes from the backend settings rather
  // than a hard-coded value; use it to suggest the default out time.
  useEffect(() => {
    if (outTime || !qrSettings || !Number.isFinite(qrSettings.qrActivationDelayMs)) return;
    const suggested = new Date(Date.now() + qrSettings.qrActivationDelayMs);
    setOutTime(toIstDateTimeInputValue(suggested));
  }, [outTime, qrSettings]);

  const isProfileIncomplete = Boolean(profile && !profile.isComplete);
  const isProfilePending = Boolean(
    profile && profile.isComplete && profile.verificationStatus === "PENDING",
  );
  const isProfileRejected = Boolean(profile && profile.verificationStatus === "REJECTED");
  const isProfileBlocked = isProfileIncomplete || isProfilePending || isProfileRejected;
  const roomLabel = [
    profile?.hostelBlock || profile?.hostelName,
    profile?.roomNumber || profile?.roomNo,
  ]
    .filter(Boolean)
    .join(" · ");

  async function submit(event) {
    event.preventDefault();

    // Guard against double-click/double-submit before React Query's
    // pending state has re-rendered the (now disabled) button.
    if (submittingRef.current) return;

    const errors = {};
    const outDate = parseIstDateTimeLocal(outTime);
    const inDate = parseIstDateTimeLocal(inTime);

    if (!outDate || Number.isNaN(outDate.getTime())) {
      errors.outTime = "Out time is required.";
    } else if (outDate.getTime() <= Date.now()) {
      errors.outTime = "Out time must be in the future.";
    }

    if (!inDate || Number.isNaN(inDate.getTime())) {
      errors.inTime = "In time is required.";
    } else if (
      outDate &&
      !Number.isNaN(outDate.getTime()) &&
      inDate.getTime() <= outDate.getTime()
    ) {
      errors.inTime = "In time must be after out time.";
    }

    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    submittingRef.current = true;
    try {
      const data = await createPass.mutateAsync({
        purpose: purpose.trim() || undefined,
        destination: destination.trim() || undefined,
        outTime: outDate.toISOString(),
        inTime: inDate.toISOString(),
      });
      toast.success(
        data?.pass?.status === "PENDING"
          ? "Gate pass request sent for admin approval."
          : "Gate pass created.",
      );
      if (onSuccess) {
        onSuccess(data);
      } else {
        navigate(ROUTES.HISTORY);
      }
    } catch (error) {
      toast.error(
        error.response?.data?.error?.message || "Could not create the gate pass. Please try again.",
      );
    } finally {
      submittingRef.current = false;
    }
  }

  return (
    <form className="form-stack glass pass-form-card" onSubmit={submit}>
      <div className="pass-form-section">
        <p className="pass-form-date">Today: {formatToday(now)}</p>

        {isProfileLoading ? (
          <Loader label="Loading your profile..." />
        ) : (
          <div className="pass-student-summary">
            <div className="pass-student-item">
              <span>Name</span>
              <strong>{profile?.fullName || user?.name || "—"}</strong>
            </div>
            <div className="pass-student-item">
              <span>Room</span>
              <strong>{roomLabel || "—"}</strong>
            </div>
            <div className="pass-student-item">
              <span>Phone</span>
              <strong>{profile?.phone || "—"}</strong>
            </div>
          </div>
        )}
      </div>

      {isProfileIncomplete && (
        <p className="field-error" role="alert">
          Your profile is incomplete. <Link to={ROUTES.PROFILE}>Complete your profile</Link> before
          creating a pass.
        </p>
      )}

      {isProfilePending && (
        <p className="field-error" role="alert">
          {profile.verificationRequestedAt ? (
            "Your profile has been sent to the admin for verification. You can request a gate pass once it is verified."
          ) : (
            <>
              Your profile is 100% complete. Once the admin verifies your profile, you will be able
              to request a gate pass. <Link to={ROUTES.PROFILE}>Submit for verification</Link>.
            </>
          )}
        </p>
      )}

      {isProfileRejected && (
        <p className="field-error" role="alert">
          Your profile was rejected by an admin
          {profile.verificationRemarks ? `: ${profile.verificationRemarks}. ` : ". "}
          <Link to={ROUTES.PROFILE}>Edit and resubmit your profile</Link> for verification.
        </p>
      )}

      <div className="pass-form-section">
        <h2 className="pass-form-heading">Trip details</h2>
        <div className="profile-fields">
          <Input
            label="Reason for leaving"
            value={purpose}
            onChange={(event) => setPurpose(event.target.value)}
          />
          <Input
            label="Destination"
            value={destination}
            onChange={(event) => setDestination(event.target.value)}
          />
        </div>
      </div>

      <div className="pass-form-section">
        <h2 className="pass-form-heading">Schedule</h2>
        <div className="profile-fields">
          <div>
            <Input
              label="Out time"
              type="datetime-local"
              required
              value={outTime}
              onChange={(event) => setOutTime(event.target.value)}
            />
            {fieldErrors.outTime && (
              <p className="field-error" role="alert">
                {fieldErrors.outTime}
              </p>
            )}
          </div>
          <div>
            <Input
              label="In time"
              type="datetime-local"
              required
              value={inTime}
              onChange={(event) => setInTime(event.target.value)}
            />
            {fieldErrors.inTime && (
              <p className="field-error" role="alert">
                {fieldErrors.inTime}
              </p>
            )}
          </div>
        </div>
      </div>

      <p className="field-helper">
        Your QR code becomes active 1 hour before your selected out time and expires after your
        selected in time.
      </p>
      <Button disabled={createPass.isPending || isProfileLoading || isProfileBlocked}>
        {createPass.isPending ? "Creating pass..." : "Create gate pass"}
      </Button>
    </form>
  );
}

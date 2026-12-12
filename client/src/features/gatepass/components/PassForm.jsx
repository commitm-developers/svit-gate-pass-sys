import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import Button from "../../../components/ui/Button.jsx";
import Input from "../../../components/ui/Input.jsx";
import Loader from "../../../components/ui/Loader.jsx";
import { ROUTES } from "../../../constants/routes.js";
import { useAuth } from "../../auth/hooks/useAuth.js";
import { useProfile } from "../../profile/hooks/useProfile.js";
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
  const profile = profileData?.profile;
  const createPass = useCreatePass();

  const [purpose, setPurpose] = useState("");
  const [destination, setDestination] = useState("");
  const [outTime, setOutTime] = useState("");
  const [inTime, setInTime] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});
  const [now] = useState(() => new Date());

  const isProfileIncomplete = Boolean(profile && !profile.isComplete);
  const roomLabel = [
    profile?.hostelBlock || profile?.hostelName,
    profile?.roomNumber || profile?.roomNo,
  ]
    .filter(Boolean)
    .join(" · ");

  async function submit(event) {
    event.preventDefault();

    const errors = {};
    const outDate = outTime ? new Date(outTime) : null;
    const inDate = inTime ? new Date(inTime) : null;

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

    try {
      const data = await createPass.mutateAsync({
        purpose: purpose.trim() || undefined,
        destination: destination.trim() || undefined,
        outTime: outDate.toISOString(),
        inTime: inDate.toISOString(),
      });
      toast.success("Gate pass created.");
      if (onSuccess) {
        onSuccess(data);
      } else {
        navigate(ROUTES.HISTORY);
      }
    } catch (error) {
      toast.error(
        error.response?.data?.error?.message || "Could not create the gate pass. Please try again.",
      );
    }
  }

  return (
    <form className="form-stack card" onSubmit={submit}>
      <p>Today: {formatToday(now)}</p>

      {isProfileLoading ? (
        <Loader label="Loading your profile..." />
      ) : (
        <div>
          <p>
            <strong>Name:</strong> {profile?.fullName || user?.name || "—"}
          </p>
          <p>
            <strong>Room:</strong> {roomLabel || "—"}
          </p>
          <p>
            <strong>Phone:</strong> {profile?.phone || "—"}
          </p>
        </div>
      )}

      {isProfileIncomplete && (
        <p className="field-error" role="alert">
          Your profile is incomplete. <Link to={ROUTES.PROFILE}>Complete your profile</Link> before
          creating a pass.
        </p>
      )}

      <Input
        label="Reason for leaving (optional)"
        value={purpose}
        onChange={(event) => setPurpose(event.target.value)}
      />
      <Input
        label="Destination (optional)"
        value={destination}
        onChange={(event) => setDestination(event.target.value)}
      />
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
      <p className="muted">
        Your QR code becomes active 1 hour before your selected out time and expires after your
        selected in time.
      </p>
      <Button disabled={createPass.isPending || isProfileLoading || isProfileIncomplete}>
        {createPass.isPending ? "Creating pass..." : "Create gate pass"}
      </Button>
    </form>
  );
}

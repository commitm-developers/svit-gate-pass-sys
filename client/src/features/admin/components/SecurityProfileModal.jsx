import { useState } from "react";
import Button from "../../../components/ui/Button.jsx";
import Input from "../../../components/ui/Input.jsx";
import Loader from "../../../components/ui/Loader.jsx";
import Modal from "../../../components/ui/Modal.jsx";

export default function SecurityProfileModal({
  open,
  security,
  isLoading,
  isResetting,
  onResetPassword,
  onClose,
}) {
  const [password, setPassword] = useState("");
  const [passwordError, setPasswordError] = useState("");
  const user = security?.user;
  const profile = security?.profile;
  const userId = user?.id || user?._id;

  async function handleReset(event) {
    event.preventDefault();
    if (!password || password.length < 8) {
      setPasswordError("Password must be at least 8 characters.");
      return;
    }
    setPasswordError("");
    const ok = await onResetPassword?.(userId, password);
    if (ok) setPassword("");
  }

  return (
    <Modal open={open} title={user?.name || user?.username || "Security profile"} onClose={onClose}>
      {isLoading ? (
        <Loader label="Loading security profile..." />
      ) : !user ? (
        <p className="muted">No security details available.</p>
      ) : (
        <div className="form-stack">
          <div className="row-between">
            <div>
              <p>
                <strong>Username:</strong> @{user.username}
              </p>
              <p>
                <strong>Email:</strong> {user.email}
              </p>
              <p>
                <strong>Status:</strong> {user.isActive !== false ? "Active" : "Deactivated"}
              </p>
              <p>
                <strong>Security ID:</strong> {profile?.securityIdNumber || "—"}
              </p>
              <p>
                <strong>Phone:</strong> {profile?.phone || "—"}
              </p>
            </div>
            {profile?.idCardPhoto?.url && (
              <img
                src={profile.idCardPhoto.url}
                alt={`${user.name || user.username} ID card`}
                width={96}
                height={96}
                className="student-thumb"
              />
            )}
          </div>

          <form className="form-stack" onSubmit={handleReset}>
            <Input
              label="New password"
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              error={passwordError}
            />
            <Button type="submit" disabled={isResetting}>
              {isResetting ? "Resetting..." : "Reset password"}
            </Button>
          </form>
        </div>
      )}
    </Modal>
  );
}

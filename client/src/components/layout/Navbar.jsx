import { useEffect, useRef, useState } from "react";
import { BadgeCheck, DoorOpen, LogOut, User } from "lucide-react";
import { Link } from "react-router-dom";
import { ROLES } from "../../constants/roles.js";
import { useAuth } from "../../features/auth/hooks/useAuth.js";
import { useProfile } from "../../features/profile/hooks/useProfile.js";
import { getHomeRoute } from "../../utils/routeForRole.js";
import Button from "../ui/Button.jsx";
import Logo from "../ui/Logo.jsx";

function getInitials(name, email) {
  const source = String(name || email || "").trim();
  if (!source) return "";
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

/**
 * Slim frosted-glass top bar showing the brand logo, user avatar with hover profile card,
 * and sign-out action.
 */
export default function Navbar() {
  const { user, logout } = useAuth();
  const isStudent = user?.role === ROLES.STUDENT;
  const { data: profileData } = useProfile({ enabled: isStudent });

  const profile = isStudent ? profileData?.profile : null;
  const displayName = profile?.fullName || user?.name || user?.email || "User";
  const email = profile?.email || user?.email || "";
  const roomNumber = profile?.roomNumber || "";
  const rawPhotoUrl = profile?.livePhoto?.url || user?.photoUrl || "";
  const isProfileVerified = profile?.verificationStatus === "VERIFIED";
  const initials = getInitials(displayName, email);

  const [isOpen, setIsOpen] = useState(false);
  const [photoFailed, setPhotoFailed] = useState(false);
  const containerRef = useRef(null);
  const closeTimerRef = useRef(null);

  const photoUrl = rawPhotoUrl && !photoFailed ? rawPhotoUrl : "";

  useEffect(() => {
    setPhotoFailed(false);
  }, [rawPhotoUrl]);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current) {
        clearTimeout(closeTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!isOpen) return undefined;

    function handleKeyDown(event) {
      if (event.key === "Escape") {
        setIsOpen(false);
      }
    }

    function handleOutsideClick(event) {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    }

    document.addEventListener("keydown", handleKeyDown);
    document.addEventListener("mousedown", handleOutsideClick);
    document.addEventListener("touchstart", handleOutsideClick);

    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("mousedown", handleOutsideClick);
      document.removeEventListener("touchstart", handleOutsideClick);
    };
  }, [isOpen]);

  function openMenu() {
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    setIsOpen(true);
  }

  function scheduleClose() {
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
    }
    closeTimerRef.current = setTimeout(() => {
      setIsOpen(false);
      closeTimerRef.current = null;
    }, 160);
  }

  function handleLogout() {
    setIsOpen(false);
    logout();
  }

  const homeRoute = getHomeRoute(user?.role);

  return (
    <div className="navbar-wrap">
      <header className="navbar">
        <Link className="brand-link" to={homeRoute}>
          <Logo variant="full" size="sm" className="navbar-logo" decorative />
          <span className="brand-text">
            <span className="brand-subtitle">SVIT Gate Pass System</span>
          </span>
        </Link>
        <div className="navbar-user">
          <div
            ref={containerRef}
            className="navbar-profile-wrap"
            onMouseEnter={openMenu}
            onMouseLeave={scheduleClose}
          >
            <button
              type="button"
              className="navbar-profile-trigger"
              aria-haspopup="true"
              aria-expanded={isOpen}
              onClick={() => setIsOpen((prev) => !prev)}
            >
              <span className="navbar-avatar" aria-hidden="true">
                {photoUrl ? (
                  <img
                    src={photoUrl}
                    alt=""
                    className="navbar-avatar-img"
                    onError={() => setPhotoFailed(true)}
                  />
                ) : initials ? (
                  <span className="navbar-avatar-initials">{initials}</span>
                ) : (
                  <User size={16} />
                )}
              </span>
              <span className="navbar-user-name">{displayName}</span>
            </button>

            <div
              className={`navbar-profile-card${isOpen ? " is-open" : ""}`}
              role="menu"
              aria-label="User profile"
              aria-hidden={!isOpen}
            >
              <div className="navbar-profile-top">
                <span className="navbar-profile-circle">
                  {photoUrl ? (
                    <img
                      src={photoUrl}
                      alt={displayName}
                      className="navbar-profile-circle-img"
                      onError={() => setPhotoFailed(true)}
                    />
                  ) : initials ? (
                    <span className="navbar-profile-circle-initials">{initials}</span>
                  ) : (
                    <User size={24} aria-hidden="true" />
                  )}
                </span>

                <div className="navbar-profile-details">
                  <div className="navbar-profile-name-row">
                    <span className="navbar-profile-fullname" title={displayName}>
                      {displayName}
                    </span>
                    {isProfileVerified ? (
                      <BadgeCheck
                        size={16}
                        className="navbar-profile-verified"
                        aria-label="Verified profile"
                      />
                    ) : null}
                  </div>

                  {email ? (
                    <p className="navbar-profile-email" title={email}>
                      {email}
                    </p>
                  ) : null}
                </div>
              </div>

              <div className="navbar-profile-bottom-row">
                {roomNumber ? (
                  <span className="navbar-profile-meta">
                    <DoorOpen size={14} aria-hidden="true" />
                    <span>Room: {roomNumber}</span>
                  </span>
                ) : (
                  <span />
                )}

                <Button
                  type="button"
                  variant="secondary"
                  className="navbar-profile-logout"
                  onClick={handleLogout}
                  tabIndex={isOpen ? 0 : -1}
                >
                  <span>Logout</span>
                  <LogOut size={15} aria-hidden="true" />
                </Button>
              </div>
            </div>
          </div>
        </div>
      </header>
    </div>
  );
}

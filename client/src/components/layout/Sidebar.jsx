import {
  ClipboardCheck,
  GraduationCap,
  History,
  LayoutDashboard,
  PlusCircle,
  QrCode,
  ShieldCheck,
  UserRound,
} from "lucide-react";
import { NavLink } from "react-router-dom";
import { ROUTES } from "../../constants/routes.js";
import { ROLES } from "../../constants/roles.js";
import { useAuth } from "../../features/auth/hooks/useAuth.js";

const ROLE_LINKS = {
  [ROLES.STUDENT]: [
    { label: "Dashboard", shortLabel: "Home", to: ROUTES.STUDENT, Icon: LayoutDashboard },
    { label: "My profile", shortLabel: "Profile", to: ROUTES.PROFILE, Icon: UserRound },
    { label: "Request a pass", shortLabel: "New Pass", to: ROUTES.CREATE_PASS, Icon: PlusCircle },
    { label: "Pass history", shortLabel: "History", to: ROUTES.HISTORY, Icon: History },
  ],
  [ROLES.SECURITY]: [
    { label: "Dashboard", shortLabel: "Home", to: ROUTES.SECURITY, Icon: LayoutDashboard },
    { label: "Verify a pass", shortLabel: "Scanner", to: ROUTES.SCANNER, Icon: QrCode },
    { label: "My profile", shortLabel: "Profile", to: ROUTES.SECURITY_PROFILE, Icon: UserRound },
  ],
  [ROLES.ADMIN]: [
    { label: "Dashboard", shortLabel: "Home", to: ROUTES.ADMIN, Icon: LayoutDashboard },
    {
      label: "Student verify",
      shortLabel: "Students verify",
      to: ROUTES.STUDENTS_VERIFY,
      Icon: GraduationCap,
    },
    {
      label: "GatePass Verify",
      shortLabel: "Pass verify",
      to: ROUTES.GATEPASS_VERIFY,
      Icon: ClipboardCheck,
    },
    { label: "Security staff", shortLabel: "Staff", to: ROUTES.SECURITY_STAFF, Icon: ShieldCheck },
    { label: "My profile", shortLabel: "Profile", to: ROUTES.ADMIN_PROFILE, Icon: UserRound },
  ],
};

/**
 * Floating glass sidebar navigation for desktop viewports (>= 1024px)
 * and fixed glass bottom tab bar for mobile viewports (< 1024px).
 */
export default function Sidebar() {
  const { user } = useAuth();
  const items = ROLE_LINKS[user?.role] || [];

  return (
    <>
      <aside className="sidebar">
        <nav aria-label="Main navigation">
          {items.map(({ label, to, Icon }) => (
            <NavLink
              key={to}
              to={to}
              end
              className={({ isActive }) => (isActive ? "nav-link nav-link-active" : "nav-link")}
            >
              <Icon size={18} className="nav-link-icon" aria-hidden="true" />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>
      </aside>

      <nav className="mobile-bottom-nav" aria-label="Mobile navigation">
        {items.map(({ label, shortLabel, to, Icon }) => (
          <NavLink
            key={to}
            to={to}
            end
            aria-label={label}
            className={({ isActive }) =>
              isActive ? "mobile-nav-link mobile-nav-link-active" : "mobile-nav-link"
            }
          >
            <Icon size={20} className="nav-link-icon" aria-hidden="true" />
            <span>{shortLabel}</span>
          </NavLink>
        ))}
      </nav>
    </>
  );
}

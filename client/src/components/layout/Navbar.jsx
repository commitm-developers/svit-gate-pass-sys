import { LogOut } from "lucide-react";
import { Link } from "react-router-dom";
import { useAuth } from "../../features/auth/hooks/useAuth.js";
import { getHomeRoute } from "../../utils/routeForRole.js";
import Button from "../ui/Button.jsx";
import Logo from "../ui/Logo.jsx";

/**
 * Slim frosted-glass top bar showing the brand mark, current user name, and sign-out action.
 */
export default function Navbar() {
  const { user, logout } = useAuth();
  const homeRoute = getHomeRoute(user?.role);

  return (
    <div className="navbar-wrap">
      <header className="navbar">
        <Link className="brand-link" to={homeRoute}>
          <Logo variant="mark" size="sm" surface="light" decorative />
          <span className="brand-text">
            <strong className="brand-title">SGPS</strong>
            <span className="brand-subtitle">SVIT Gate Pass System</span>
          </span>
        </Link>
        <div className="navbar-user">
          <span className="navbar-user-name">{user?.name || user?.email}</span>
          <Button variant="ghost" className="navbar-signout-button" onClick={logout}>
            <LogOut size={17} aria-hidden="true" />
            <span className="logout-label">Sign out</span>
          </Button>
        </div>
      </header>
    </div>
  );
}

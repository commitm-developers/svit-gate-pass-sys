import { Link, Outlet } from "react-router-dom";
import Logo from "../ui/Logo.jsx";

export default function PublicLayout() {
  return (
    <div className="public-shell" data-testid="public-layout">
      <header className="public-brand-header">
        <Link to="/" aria-label="SGPS - SVIT Gate Pass System">
          <Logo variant="full" size="lg" surface="dark" />
        </Link>
      </header>
      <Outlet />
    </div>
  );
}

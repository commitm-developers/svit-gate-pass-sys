import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Menu, X } from "lucide-react";
import { Link } from "react-router-dom";
import { sgpsLogo } from "../../../assets/index.js";
import { ROUTES } from "../../../constants/routes.js";

const NAV_LINKS = [
  { href: "#overview", label: "Overview" },
  { href: "#features", label: "Features" },
  { href: "#how-it-works", label: "How it works" },
  { href: "#portals", label: "Portals" },
];

export default function LandingNavbar({ dashboardRoute = null }) {
  const [menuOpen, setMenuOpen] = useState(false);

  function closeMenu() {
    setMenuOpen(false);
  }

  return (
    <header className="lp-header">
      <nav className="lp-nav lp-container" aria-label="Primary">
        <Link
          to={ROUTES.HOME}
          className="lp-brand"
          aria-label="SGPS - SVIT Gate Pass System"
          onClick={closeMenu}
        >
          <img
            src={sgpsLogo}
            alt="SGPS - SVIT Gate Pass System"
            width={108}
            height={36}
            className="lp-brand-logo"
          />
        </Link>

        <ul className="lp-nav-links">
          {NAV_LINKS.map((item) => (
            <li key={item.href}>
              <a href={item.href} className="lp-nav-link">
                {item.label}
              </a>
            </li>
          ))}
        </ul>

        <div className="lp-nav-actions">
          {dashboardRoute ? (
            <Link to={dashboardRoute} className="lp-btn lp-btn-primary">
              Go to Dashboard
            </Link>
          ) : (
            <>
              <Link to={ROUTES.LOGIN} className="lp-nav-text-link">
                Sign in
              </Link>
              <Link to={ROUTES.REGISTER} className="lp-btn lp-btn-primary">
                Get started
              </Link>
            </>
          )}
        </div>

        <button
          type="button"
          className="lp-menu-toggle"
          aria-label={menuOpen ? "Close navigation menu" : "Open navigation menu"}
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen((open) => !open)}
        >
          {menuOpen ? <X size={20} aria-hidden="true" /> : <Menu size={20} aria-hidden="true" />}
        </button>
      </nav>

      <AnimatePresence>
        {menuOpen && (
          <motion.div
            className="lp-mobile-menu"
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
          >
            <ul className="lp-mobile-links">
              {NAV_LINKS.map((item) => (
                <li key={item.href}>
                  <a href={item.href} className="lp-mobile-link" onClick={closeMenu}>
                    {item.label}
                  </a>
                </li>
              ))}
            </ul>
            <div className="lp-mobile-actions">
              {dashboardRoute ? (
                <Link to={dashboardRoute} className="lp-btn lp-btn-primary" onClick={closeMenu}>
                  Go to Dashboard
                </Link>
              ) : (
                <>
                  <Link to={ROUTES.LOGIN} className="lp-btn lp-btn-secondary" onClick={closeMenu}>
                    Sign in
                  </Link>
                  <Link
                    to={ROUTES.REGISTER}
                    className="lp-btn lp-btn-primary"
                    onClick={closeMenu}
                  >
                    Get started
                  </Link>
                </>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}

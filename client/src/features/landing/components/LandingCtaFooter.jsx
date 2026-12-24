import { motion } from "framer-motion";
import { Link } from "react-router-dom";
import { sgpsLogo } from "../../../assets/index.js";
import { ROUTES } from "../../../constants/routes.js";

const EASE = [0.22, 1, 0.36, 1];

export default function LandingCtaFooter({ dashboardRoute = null }) {
  const year = new Date().getFullYear();

  return (
    <>
      <section className="lp-section" aria-label="Get started">
        <div className="lp-container">
          <motion.div
            className="lp-cta-banner"
            initial={{ opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.45, ease: EASE }}
          >
            <h2 className="lp-cta-title">Ready to get started?</h2>
            <p className="lp-cta-subtitle">
              Sign in with your SVIT account or register as a student to create your first gate
              pass.
            </p>
            <div className="lp-cta-actions">
              {dashboardRoute ? (
                <Link to={dashboardRoute} className="lp-btn lp-btn-primary lp-btn-lg">
                  Go to Dashboard
                </Link>
              ) : (
                <>
                  <Link to={ROUTES.LOGIN} className="lp-btn lp-btn-primary lp-btn-lg">
                    Sign in
                  </Link>
                  <Link to={ROUTES.REGISTER} className="lp-cta-link">
                    Register as a student
                  </Link>
                </>
              )}
            </div>
          </motion.div>
        </div>
      </section>

      <footer className="lp-footer">
        <div className="lp-container lp-footer-inner">
          <Link to={ROUTES.HOME} className="lp-brand" aria-label="SGPS - SVIT Gate Pass System">
            <img
              src={sgpsLogo}
              alt="SGPS - SVIT Gate Pass System"
              width={96}
              height={32}
              className="lp-brand-logo lp-brand-logo-sm"
            />
          </Link>

          {/* <nav className="lp-footer-links" aria-label="Footer">
            <Link to="/about" target="_blank" rel="noopener noreferrer">About Us</Link>
            <Link to="/contact" target="_blank" rel="noopener noreferrer">Contact Us</Link>
            <Link to={ROUTES.LOGIN}>Sign in</Link>
            <Link to={ROUTES.REGISTER}>Register</Link>
          </nav> */}

          <nav className="lp-footer-links" aria-label="Footer">
            <Link to="/about" target="_blank" rel="noopener noreferrer">
              About Us
            </Link>

            <Link to="/contact" target="_blank" rel="noopener noreferrer">
              Contact Us
            </Link>

            <Link to={ROUTES.LOGIN}>Sign in</Link>
            <Link to={ROUTES.REGISTER}>Register</Link>
          </nav>

          <p className="lp-footer-copy">© {year} SVIT Gate Pass System</p>
        </div>
      </footer>
    </>
  );
}

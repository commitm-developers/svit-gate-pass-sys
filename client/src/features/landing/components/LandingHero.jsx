import { useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { Link } from "react-router-dom";
import { sgpsIcon } from "../../../assets/index.js";
import { ROUTES } from "../../../constants/routes.js";

const EASE = [0.22, 1, 0.36, 1];

export default function LandingHero({ dashboardRoute = null }) {
  const prefersReducedMotion = useReducedMotion();
  const [videoFailed, setVideoFailed] = useState(false);

  return (
    <section id="overview" className="lp-hero" aria-label="Overview">
      <div className="lp-container">
        <motion.div
          className="lp-hero-copy"
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.55, ease: EASE }}
        >
          <img
            src={sgpsIcon}
            alt=""
            width={48}
            height={48}
            aria-hidden="true"
            className="lp-hero-icon"
          />
          <h1 className="lp-hero-title">Campus gate passes, made simple.</h1>
          <p className="lp-hero-subtitle">
            Request, verify, and track student entry and exit in real time—with paperless QR passes
            built for SVIT.
          </p>

          <div className="lp-hero-actions">
            <Link to={dashboardRoute || ROUTES.LOGIN} className="lp-btn lp-btn-primary lp-btn-lg">
              {dashboardRoute ? "Go to Dashboard" : "Sign in to portal"}
            </Link>
            <a href="#how-it-works" className="lp-btn lp-btn-secondary lp-btn-lg">
              Learn more
            </a>
          </div>
        </motion.div>

        <motion.div
          className="lp-showcase-wrap"
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.65, delay: 0.12, ease: EASE }}
        >
          <div className="lp-showcase-frame">
            <div className="lp-showcase-fallback" aria-hidden={!videoFailed}>
              <img
                src="/images/landing/student-dashboard.png"
                alt="SVIT Gate Pass System student dashboard preview"
                className="lp-showcase-image"
                loading="eager"
                decoding="async"
              />
            </div>

            {!videoFailed && !prefersReducedMotion && (
              <video
                className="lp-showcase-video"
                src="/videos/hero-campus.mp4"
                autoPlay
                muted
                loop
                playsInline
                preload="metadata"
                aria-hidden="true"
                onError={() => setVideoFailed(true)}
              />
            )}
          </div>
        </motion.div>
      </div>
    </section>
  );
}

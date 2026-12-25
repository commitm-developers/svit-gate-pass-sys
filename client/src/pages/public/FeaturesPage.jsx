import { MotionConfig, motion } from "framer-motion";
import { ArrowDown } from "lucide-react";
import { sgpsIcon } from "../../assets/index.js";
import { useAuth } from "../../features/auth/hooks/useAuth.js";
import FeaturesCapabilities from "../../features/landing/components/FeaturesCapabilities.jsx";
import FeaturesComparison from "../../features/landing/components/FeaturesComparison.jsx";
import FeaturesPassSimulator from "../../features/landing/components/FeaturesPassSimulator.jsx";
import FeaturesPortals from "../../features/landing/components/FeaturesPortals.jsx";
import LandingCtaFooter from "../../features/landing/components/LandingCtaFooter.jsx";
import LandingNavbar from "../../features/landing/components/LandingNavbar.jsx";
import { getHomeRoute } from "../../utils/routeForRole.js";

const EASE = [0.22, 1, 0.36, 1];

const HERO_FACTS = [
  { value: "3 portals", label: "Student, Security & Admin" },
  { value: "6 pass states", label: "Full lifecycle state machine" },
  { value: "Zero PII in QR", label: "Signed pass ID & nonce only" },
  { value: "Live tracking", label: "Out Now alerts & CSV export" },
];

/**
 * Public features overview page showcasing SGPS capabilities, interactive pass demo, and role portals.
 */
export default function FeaturesPage() {
  const auth = useAuth();
  const dashboardRoute = auth?.user ? getHomeRoute(auth.user.role) : null;

  return (
    <MotionConfig reducedMotion="user">
      <div className="lp-page" data-testid="features-page">
        <title>Features | SVIT Gate Pass System</title>
        <LandingNavbar dashboardRoute={dashboardRoute} />

        <main>
          <section id="overview" className="fp-hero" aria-labelledby="features-title">
            <div className="lp-container">
              <motion.div
                className="lp-hero-copy"
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.5, ease: EASE }}
              >
                <div className="fp-hero-eyebrow">
                  <img src={sgpsIcon} alt="" width={22} height={22} aria-hidden="true" />
                  <span>SVIT Gate Pass System</span>
                </div>

                <h1 id="features-title" className="lp-hero-title">
                  One gate pass. Three perspectives.
                </h1>

                <p className="lp-hero-subtitle">
                  See how students plan outings from their phones, security guards verify QR passes
                  at the gate, and hostel staff keep live campus records.
                </p>

                <div className="lp-hero-actions">
                  <a href="#how-it-works" className="lp-btn lp-btn-primary lp-btn-lg">
                    Try interactive pass
                  </a>
                  <a href="#portals" className="lp-btn lp-btn-secondary lp-btn-lg">
                    Explore portals
                    <ArrowDown size={16} className="ml-1.5" aria-hidden="true" />
                  </a>
                </div>
              </motion.div>

              <motion.dl
                className="fp-hero-metrics"
                initial={{ opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.55, delay: 0.08, ease: EASE }}
              >
                {HERO_FACTS.map((fact) => (
                  <div key={fact.value} className="fp-metric-pill">
                    <dt className="fp-metric-value">{fact.value}</dt>
                    <dd className="fp-metric-label">{fact.label}</dd>
                  </div>
                ))}
              </motion.dl>
            </div>
          </section>

          <FeaturesCapabilities />
          <FeaturesPassSimulator />
          <FeaturesPortals />
          <FeaturesComparison />
        </main>

        <LandingCtaFooter dashboardRoute={dashboardRoute} />
      </div>
    </MotionConfig>
  );
}

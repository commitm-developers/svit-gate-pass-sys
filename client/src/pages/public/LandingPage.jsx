import { MotionConfig } from "framer-motion";
import { useAuth } from "../../features/auth/hooks/useAuth.js";
import LandingCtaFooter from "../../features/landing/components/LandingCtaFooter.jsx";
import LandingFeatures from "../../features/landing/components/LandingFeatures.jsx";
import LandingHero from "../../features/landing/components/LandingHero.jsx";
import LandingHowItWorks from "../../features/landing/components/LandingHowItWorks.jsx";
import LandingNavbar from "../../features/landing/components/LandingNavbar.jsx";
import LandingRolePortals from "../../features/landing/components/LandingRolePortals.jsx";
import { getHomeRoute } from "../../utils/routeForRole.js";

export default function LandingPage() {
  const auth = useAuth();
  const dashboardRoute = auth?.user ? getHomeRoute(auth.user.role) : null;

  return (
    <MotionConfig reducedMotion="user">
      <div className="lp-page" data-testid="landing-page">
        <LandingNavbar dashboardRoute={dashboardRoute} />
        <main>
          <LandingHero dashboardRoute={dashboardRoute} />
          <LandingFeatures />
          <LandingHowItWorks />
          <LandingRolePortals />
          <LandingCtaFooter dashboardRoute={dashboardRoute} />
        </main>
      </div>
    </MotionConfig>
  );
}

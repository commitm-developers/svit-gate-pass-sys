import { useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Check, GraduationCap, ShieldCheck, UserCog } from "lucide-react";

const EASE = [0.22, 1, 0.36, 1];

const ROLES = [
  {
    id: "students",
    label: "Students",
    icon: GraduationCap,
    tone: "student",
    heading: "Request and manage passes from your phone",
    summary:
      "Create passes in seconds, show your QR at the gate, and keep a complete record of every outing.",
    points: [
      "Complete your profile with live photo and hostel certificate",
      "Generate signed QR passes with instant PNG download",
      "View active status, history filters, and past pass slips",
      "Cancel unused passes before exit",
    ],
    image: "/images/landing/student-dashboard.png",
    alt: "Student portal dashboard preview",
  },
  {
    id: "security",
    label: "Security Staff",
    icon: ShieldCheck,
    tone: "security",
    heading: "Verify students quickly at the campus gate",
    summary:
      "Built for mobile browsers so guards can scan QR codes, confirm identity, and record entry or exit reliably.",
    points: [
      "Scan QR passes with the camera or search by pass number",
      "Confirm exit and return with large, clear action buttons",
      "Automatic alerts for expired, reused, or cancelled passes",
      "Track students currently out and overdue returns live",
    ],
    image: "/images/landing/security-dashboard.png",
    alt: "Security portal dashboard preview",
  },
  {
    id: "administrators",
    label: "Administrators",
    icon: UserCog,
    tone: "admin",
    heading: "Clear oversight for the hostel office",
    summary:
      "Monitor hostel occupancy, verify student profiles, manage security accounts, and export clean records.",
    points: [
      "See total strength, present count, and active outings live",
      "Review daily, weekly, monthly, and yearly pass trends",
      "Verify student profiles and manage security staff accounts",
      "Export filtered pass records to CSV",
    ],
    image: "/images/landing/admin-dashboard.png",
    alt: "Administrator portal dashboard preview",
  },
];

export default function LandingRolePortals() {
  const prefersReducedMotion = useReducedMotion();
  const [activeId, setActiveId] = useState(ROLES[0].id);
  const activeRole = ROLES.find((role) => role.id === activeId) || ROLES[0];

  return (
    <section
      id="portals"
      className="lp-section lp-section-surface"
      aria-labelledby="portals-title"
    >
      <div className="lp-container">
        <motion.div
          className="lp-section-head"
          initial={{ opacity: 0, y: 14 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: 0.45, ease: EASE }}
        >
          <h2 id="portals-title" className="lp-section-title">
            Built for every role on campus
          </h2>
          <p className="lp-section-subtitle">
            Each team gets a focused workspace with only the tools they need.
          </p>
        </motion.div>

        <div className="lp-role-selector" role="tablist" aria-label="Role portals">
          {ROLES.map((role) => {
            const Icon = role.icon;
            const isActive = role.id === activeId;
            return (
              <motion.button
                key={role.id}
                type="button"
                role="tab"
                id={`lp-tab-${role.id}`}
                aria-selected={isActive}
                aria-controls={`lp-panel-${role.id}`}
                className={`lp-role-btn lp-role-btn--${role.tone}${isActive ? " is-active" : ""}`}
                onClick={() => setActiveId(role.id)}
                whileHover={prefersReducedMotion ? undefined : { y: -2, scale: 1.02 }}
                whileTap={prefersReducedMotion ? undefined : { scale: 0.98 }}
                transition={{ duration: 0.18, ease: EASE }}
              >
                {isActive && (
                  <motion.span
                    layoutId="lp-role-active-bg"
                    className={`lp-role-btn-bg lp-role-btn-bg--${role.tone}`}
                    transition={{ type: "spring", stiffness: 380, damping: 32 }}
                  />
                )}
                <span className="lp-role-btn-content">
                  <span className="lp-role-btn-icon" aria-hidden="true">
                    <Icon size={18} />
                  </span>
                  <span>{role.label}</span>
                </span>
              </motion.button>
            );
          })}
        </div>

        <AnimatePresence mode="wait">
          <motion.div
            key={activeRole.id}
            id={`lp-panel-${activeRole.id}`}
            role="tabpanel"
            aria-labelledby={`lp-tab-${activeRole.id}`}
            className="lp-portal-card"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.24, ease: EASE }}
          >
            <div className="lp-portal-copy">
              <h3 className="lp-portal-heading">{activeRole.heading}</h3>
              <p className="lp-portal-summary">{activeRole.summary}</p>
              <ul className="lp-portal-points">
                {activeRole.points.map((point) => (
                  <li key={point}>
                    <Check size={16} className="lp-check-icon" aria-hidden="true" />
                    <span>{point}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="lp-portal-preview">
              <img
                src={activeRole.image}
                alt={activeRole.alt}
                className="lp-portal-image"
                loading="lazy"
                decoding="async"
              />
            </div>
          </motion.div>
        </AnimatePresence>
      </div>
    </section>
  );
}

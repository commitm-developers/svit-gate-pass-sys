import { useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ArrowUpRight, Check, Expand, GraduationCap, ShieldCheck, UserCog } from "lucide-react";
import Modal from "../../../components/ui/Modal.jsx";

const EASE = [0.22, 1, 0.36, 1];

const ROLES = [
  {
    id: "student",
    name: "Student",
    badge: "Student portal",
    icon: GraduationCap,
    heading: "Plan outings from your phone",
    summary:
      "Complete your profile once, generate signed QR passes in seconds, and track every outing from request to return.",
    image: "/images/landing/student-dashboard.png",
    previewPath: "app.svit-gate-pass/student",
    items: [
      "Save hostel block, room number, live photo, and hostel certificate.",
      "Pick a destination, outing time, and expected return deadline.",
      "Generate a signed QR pass with instant PNG slip download.",
      "Track live progress (Generated → Out → Returned) and punctuality.",
      "Cancel an unused pass anytime before leaving campus.",
      "Filter and review past gate passes in your personal history.",
    ],
  },
  {
    id: "security",
    name: "Security",
    badge: "Gate verification portal",
    icon: ShieldCheck,
    heading: "Check each pass quickly at the gate",
    summary:
      "Built for mobile gate phones with fast QR scanning, manual fallback lookup, and one-tap exit and return confirmation.",
    image: "/images/landing/security-dashboard.png",
    previewPath: "app.svit-gate-pass/security",
    items: [
      "Scan a student's QR pass directly with the device camera.",
      "Search manually by pass number or student username when needed.",
      "Verify identity against the student's live profile photo.",
      "Confirm exit and record the exact departure timestamp atomically.",
      "Confirm return upon arrival—even when a pass is flagged overdue.",
      "Monitor live total strength, present count, and students outside.",
    ],
  },
  {
    id: "admin",
    name: "Admin",
    badge: "Hostel administration portal",
    icon: UserCog,
    heading: "Full visibility for the hostel office",
    summary:
      "Oversee campus occupancy, verify student documents, manage guard accounts, and export filtered records cleanly.",
    image: "/images/landing/admin-dashboard.png",
    previewPath: "app.svit-gate-pass/admin",
    items: [
      "Track live campus strength, present students, and active outings.",
      "Compare daily, weekly, monthly, and yearly pass activity trends.",
      "Search the student directory by name, enrollment, or hostel block.",
      "Inspect student photos and uploaded hostel certificates.",
      "Create, update, and deactivate security staff accounts.",
      "Export filtered pass records directly to a CSV spreadsheet.",
    ],
  },
];

/**
 * Interactive tabbed showcase of the Student, Security, and Admin portals with a full-preview modal.
 */
export default function FeaturesPortals() {
  const prefersReducedMotion = useReducedMotion();
  const [activeIndex, setActiveIndex] = useState(0);
  const [previewOpen, setPreviewOpen] = useState(false);

  const activeRole = ROLES[activeIndex];

  function handleTabKeyDown(event) {
    const nextIndex = {
      ArrowLeft: (activeIndex + ROLES.length - 1) % ROLES.length,
      ArrowRight: (activeIndex + 1) % ROLES.length,
      Home: 0,
      End: ROLES.length - 1,
    }[event.key];

    if (typeof nextIndex !== "number") return;
    event.preventDefault();
    setActiveIndex(nextIndex);
    event.currentTarget.querySelectorAll('[role="tab"]')[nextIndex]?.focus();
  }

  return (
    <section
      id="portals"
      className="lp-section lp-section-surface"
      aria-labelledby="portals-heading"
    >
      <div className="lp-container">
        <motion.div
          className="lp-section-head"
          initial={{ opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: 0.45, ease: EASE }}
        >
          <h2 id="portals-heading" className="lp-section-title">
            Three role-focused workspaces
          </h2>
          <p className="lp-section-subtitle">
            Each role signs in to a dedicated portal with only the actions and data they need.
          </p>
        </motion.div>

        <div
          className="lp-role-selector"
          role="tablist"
          aria-label="Choose a portal"
          onKeyDown={handleTabKeyDown}
        >
          {ROLES.map((role, index) => {
            const Icon = role.icon;
            const isActive = index === activeIndex;
            return (
              <motion.button
                key={role.id}
                id={`${role.id}-tab`}
                type="button"
                role="tab"
                aria-selected={isActive}
                aria-controls={`${role.id}-panel`}
                tabIndex={isActive ? 0 : -1}
                className={`lp-role-btn lp-role-btn--${role.id}${isActive ? " is-active" : ""}`}
                onClick={() => setActiveIndex(index)}
                whileHover={prefersReducedMotion ? undefined : { y: -2, scale: 1.01 }}
                whileTap={prefersReducedMotion ? undefined : { scale: 0.99 }}
                transition={{ duration: 0.16, ease: EASE }}
              >
                {isActive && (
                  <motion.span
                    layoutId="fp-portal-active-bg"
                    className={`lp-role-btn-bg lp-role-btn-bg--${role.id}`}
                    transition={{ type: "spring", stiffness: 380, damping: 32 }}
                  />
                )}
                <span className="lp-role-btn-content">
                  <span className="lp-role-btn-icon" aria-hidden="true">
                    <Icon size={17} />
                  </span>
                  <span>{role.name}</span>
                </span>
              </motion.button>
            );
          })}
        </div>

        <AnimatePresence mode="wait">
          <motion.div
            key={activeRole.id}
            role="tabpanel"
            id={`${activeRole.id}-panel`}
            aria-labelledby={`${activeRole.id}-tab`}
            tabIndex={0}
            className="lp-portal-card"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.22, ease: EASE }}
          >
            <div className="lp-portal-copy">
              <span className={`fp-portal-badge fp-portal-badge--${activeRole.id}`}>
                <activeRole.icon size={14} aria-hidden="true" />
                {activeRole.badge}
              </span>
              <h3 className="lp-portal-heading">{activeRole.heading}</h3>
              <p className="lp-portal-summary">{activeRole.summary}</p>
              <ul className="lp-portal-points">
                {activeRole.items.map((item) => (
                  <li key={item}>
                    <Check
                      size={16}
                      className={`lp-check-icon fp-check-icon--${activeRole.id}`}
                      aria-hidden="true"
                    />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <figure className="m-0 min-w-0">
              <div className="fp-browser-frame">
                <div className="fp-browser-bar" aria-hidden="true">
                  <span className="fp-browser-dots">
                    <span />
                    <span />
                    <span />
                  </span>
                  <span className="fp-browser-url">{activeRole.previewPath}</span>
                </div>
                <img
                  src={activeRole.image}
                  alt={`${activeRole.name} dashboard preview`}
                  className="lp-portal-image"
                  loading="lazy"
                  decoding="async"
                />
              </div>

              <figcaption className="fp-preview-actions">
                <p className="fp-preview-caption">
                  Actual {activeRole.name.toLowerCase()} interface
                </p>
                <button
                  type="button"
                  className="fp-preview-btn"
                  onClick={() => setPreviewOpen(true)}
                >
                  <Expand size={14} aria-hidden="true" />
                  Inspect full preview
                </button>
              </figcaption>
            </figure>
          </motion.div>
        </AnimatePresence>
      </div>

      <Modal
        open={previewOpen}
        title={`${activeRole.name} dashboard preview`}
        onClose={() => setPreviewOpen(false)}
        className="fp-modal-wide"
      >
        <p>{activeRole.summary}</p>
        <img
          src={activeRole.image}
          alt={`${activeRole.name} dashboard full-size preview`}
          className="fp-modal-preview-img"
        />
        <div className="fp-modal-footer">
          <a
            href={activeRole.image}
            target="_blank"
            rel="noopener noreferrer"
            className="lp-btn lp-btn-secondary"
          >
            Open image in new tab
            <ArrowUpRight size={15} className="ml-1.5" aria-hidden="true" />
          </a>
          <button
            type="button"
            className="lp-btn lp-btn-primary"
            onClick={() => setPreviewOpen(false)}
          >
            Done
          </button>
        </div>
      </Modal>
    </section>
  );
}

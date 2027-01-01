import { motion, useReducedMotion } from "framer-motion";
import { Activity, QrCode, ScanLine } from "lucide-react";
import { Link } from "react-router-dom";

const EASE = [0.22, 1, 0.36, 1];

const HIGHLIGHTS = [
  {
    icon: QrCode,
    title: "Paperless QR passes",
    description: "Instant digital passes generated right after a request.",
    accent: "indigo",
  },
  {
    icon: ScanLine,
    title: "Fast gate verification",
    description: "Security scans QR codes or searches manually in seconds.",
    accent: "teal",
  },
  {
    icon: Activity,
    title: "Clear live records",
    description: "Admins track movement history and who is currently out.",
    accent: "sky",
  },
];

export default function LandingFeatures() {
  const prefersReducedMotion = useReducedMotion();

  return (
    <section
      id="features"
      className="lp-section lp-section-surface"
      aria-labelledby="features-title"
    >
      <div className="lp-container">
        <motion.div
          className="lp-section-head"
          initial={{ opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.25 }}
          transition={{ duration: 0.48, ease: EASE }}
        >
          <h2 id="features-title" className="lp-section-title">
            Designed for fast, reliable gate operations
          </h2>
          <p className="lp-section-subtitle">
            Everything students, guards, and hostel administrators need without paper registers.
          </p>
        </motion.div>

        <div className="lp-highlights-grid">
          {HIGHLIGHTS.map((item, index) => {
            const Icon = item.icon;
            return (
              <motion.article
                key={item.title}
                className={`lp-feature-card lp-feature-${item.accent}`}
                initial={{ opacity: 0, y: 24, scale: 0.98 }}
                whileInView={{ opacity: 1, y: 0, scale: 1 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{ duration: 0.5, delay: index * 0.1, ease: EASE }}
                whileHover={prefersReducedMotion ? undefined : { y: -4, scale: 1.015 }}
              >
                <div className="lp-icon-tile" aria-hidden="true">
                  <Icon size={22} strokeWidth={1.9} />
                </div>
                <h3 className="lp-card-title">{item.title}</h3>
                <p className="lp-card-desc">{item.description}</p>
              </motion.article>
            );
          })}
        </div>
        <div className="mt-10 flex justify-center">
          <Link
            to="/features"
            target="_blank"
            rel="noopener noreferrer"
            className="lp-btn lp-btn-primary lp-btn-lg"
          >
            Explore All Features
          </Link>
        </div>
      </div>
    </section>
  );
}

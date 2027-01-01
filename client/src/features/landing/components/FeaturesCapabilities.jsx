import { motion, useReducedMotion } from "framer-motion";
import {
  Activity,
  Camera,
  FileSpreadsheet,
  History,
  LockKeyhole,
  QrCode,
  ScanLine,
  ShieldCheck,
  Timer,
  UserCheck,
} from "lucide-react";

const EASE = [0.22, 1, 0.36, 1];

const CAPABILITIES = [
  {
    icon: QrCode,
    title: "Signed QR gate passes",
    description:
      "Students create passes in seconds with a destination, outing time, and expected return—each backed by a signed QR token and downloadable pass slip.",
    accent: "indigo",
  },
  {
    icon: Camera,
    title: "Live photo & hostel proof",
    description:
      "Profiles pair a browser-captured live photo with an uploaded hostel certificate so guards and hostel staff can verify identity confidently.",
    accent: "teal",
  },
  {
    icon: ScanLine,
    title: "Camera QR & manual lookup",
    description:
      "Security guards scan QR passes directly on mobile browsers or fall back to searching by pass number or student username.",
    accent: "sky",
  },
  {
    icon: Activity,
    title: "Live Out-Now & overdue alerts",
    description:
      "Staff and administrators monitor present counts, students currently outside campus, and overdue returns in one live view.",
    accent: "amber",
  },
  {
    icon: Timer,
    title: "Expiry & grace automation",
    description:
      "Unused passes expire automatically after their validity window, and active outings flag as overdue once the return grace period ends.",
    accent: "rose",
  },
  {
    icon: FileSpreadsheet,
    title: "Activity trends & CSV export",
    description:
      "Administrators review daily, weekly, monthly, and yearly pass trends and export filtered movement records as clean CSV files.",
    accent: "slate",
  },
];

const SAFEGUARDS = [
  {
    icon: ShieldCheck,
    title: "Zero PII in QR codes",
    description:
      "QR tokens carry only a signed pass ID and nonce. Student names, photos, and pass details are fetched from the server on scan.",
  },
  {
    icon: LockKeyhole,
    title: "Role-based access & httpOnly auth",
    description:
      "Sessions use httpOnly cookies with explicit role checks—students manage only their own passes, while only security or admins verify scans.",
  },
  {
    icon: UserCheck,
    title: "Atomic exit & return checks",
    description:
      "Gate confirmations verify the expected pass status atomically so two guards scanning the same pass cannot record a double exit or entry.",
  },
  {
    icon: History,
    title: "Append-only scan logs",
    description:
      "Every accepted and rejected scan attempt is logged with timestamp, actor, outcome, and pass status for clear hostel accountability.",
  },
];

/**
 * Displays the core workflow capabilities and security safeguards of SGPS.
 */
export default function FeaturesCapabilities() {
  const prefersReducedMotion = useReducedMotion();

  return (
    <section
      id="features"
      className="lp-section lp-section-surface"
      aria-labelledby="features-section-title"
    >
      <div className="lp-container">
        <motion.div
          className="lp-section-head"
          initial={{ opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: 0.45, ease: EASE }}
        >
          <h2 id="features-section-title" className="lp-section-title">
            Everything built into the gate pass workflow
          </h2>
          <p className="lp-section-subtitle">
            Designed for mobile-first student requests, reliable gate checks, and clear hostel
            oversight.
          </p>
        </motion.div>

        <div className="lp-highlights-grid">
          {CAPABILITIES.map((item, index) => {
            const Icon = item.icon;
            return (
              <motion.article
                key={item.title}
                className={`lp-feature-card lp-feature-${item.accent} fp-feature-${item.accent}`}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.15 }}
                transition={{ duration: 0.42, delay: index * 0.05, ease: EASE }}
                whileHover={prefersReducedMotion ? undefined : { y: -3 }}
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

        <div className="fp-subhead">
          <h3 className="fp-subhead-title" id="safety-heading">
            Built-in safeguards on every scan
          </h3>
          <p className="fp-subhead-note">Enforced server-side across every gate pass request</p>
        </div>

        <div className="fp-safeguards-grid" aria-labelledby="safety-heading">
          {SAFEGUARDS.map(({ icon: Icon, title, description }) => (
            <article key={title} className="fp-safeguard-card">
              <div className="lp-icon-tile" aria-hidden="true">
                <Icon size={20} strokeWidth={1.9} />
              </div>
              <h4 className="lp-card-title">{title}</h4>
              <p className="lp-card-desc">{description}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

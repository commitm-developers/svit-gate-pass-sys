import { useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { ArrowRight, ClipboardList, MonitorCheck, QrCode } from "lucide-react";

const EASE = [0.22, 1, 0.36, 1];

const STEPS = [
  {
    number: "1",
    title: "Request",
    description: "Students submit destination and timing details.",
    detail: "Instant signed QR pass created",
    icon: ClipboardList,
  },
  {
    number: "2",
    title: "Verify",
    description: "Security scans the QR pass at exit and return.",
    detail: "Photo match & atomic status update",
    icon: QrCode,
  },
  {
    number: "3",
    title: "Monitor",
    description: "Staff and admins view real-time status and reports.",
    detail: "Live Out Now & CSV history",
    icon: MonitorCheck,
  },
];

export default function LandingHowItWorks() {
  const prefersReducedMotion = useReducedMotion();
  const [activeStep, setActiveStep] = useState(0);
  const progressPercent = ((activeStep + 1) / STEPS.length) * 100;

  return (
    <section id="how-it-works" className="lp-section" aria-labelledby="how-it-works-title">
      <div className="lp-container">
        <motion.div
          className="lp-section-head"
          initial={{ opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.25 }}
          transition={{ duration: 0.48, ease: EASE }}
        >
          <h2 id="how-it-works-title" className="lp-section-title">
            How it works
          </h2>
          <p className="lp-section-subtitle">
            A straightforward workflow from pass request to safe return.
          </p>
        </motion.div>

        <div className="lp-workflow-progress" aria-hidden="true">
          <div className="lp-workflow-track">
            <motion.div
              className="lp-workflow-fill"
              initial={{ width: "33.333%" }}
              animate={{ width: `${progressPercent}%` }}
              transition={{ duration: 0.35, ease: EASE }}
            />
          </div>
        </div>

        <ol className="lp-workflow-grid">
          {STEPS.map((step, index) => {
            const Icon = step.icon;
            const isActive = index === activeStep;
            const isCompleted = index < activeStep;
            return (
              <motion.li
                key={step.number}
                className="lp-workflow-item"
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{ duration: 0.48, delay: index * 0.12, ease: EASE }}
              >
                <motion.button
                  type="button"
                  aria-pressed={isActive}
                  className={`lp-workflow-card${isActive ? " is-active" : ""}${isCompleted ? " is-completed" : ""}`}
                  onClick={() => setActiveStep(index)}
                  whileHover={prefersReducedMotion ? undefined : { y: -3 }}
                  whileTap={prefersReducedMotion ? undefined : { scale: 0.99 }}
                >
                  <div className="lp-workflow-card-top">
                    <span className="lp-step-circle" aria-hidden="true">
                      {step.number}
                    </span>
                    <span className="lp-workflow-icon" aria-hidden="true">
                      <Icon size={18} />
                    </span>
                  </div>
                  <h3 className="lp-card-title">{step.title}</h3>
                  <p className="lp-card-desc">{step.description}</p>
                  <span className="lp-workflow-chip">{step.detail}</span>
                </motion.button>

                {index < STEPS.length - 1 && (
                  <div className="lp-workflow-connector" aria-hidden="true">
                    <ArrowRight size={18} />
                  </div>
                )}
              </motion.li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}

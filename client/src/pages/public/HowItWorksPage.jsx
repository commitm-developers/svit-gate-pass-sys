import {
  UserPlus,
  UserRound,
  FilePlus2,
  QrCode,
  LogOut,
  LogIn,
  ShieldCheck,
  Clock3,
} from "lucide-react";

import LandingNavbar from "../../features/landing/components/LandingNavbar.jsx";
import LandingCtaFooter from "../../features/landing/components/LandingCtaFooter.jsx";

const STEPS = [
  {
    number: "01",
    icon: UserPlus,
    title: "Create your student account",
    description:
      "Register using your username, email address, name and password. Once registered, sign in using your email or username and password.",
  },
  {
    number: "02",
    icon: UserRound,
    title: "Complete your profile",
    description:
      "Provide your student information, including contact details, enrollment number, department, academic year and hostel details where applicable. Upload the required profile photo and hostel certificate.",
  },
  {
    number: "03",
    icon: FilePlus2,
    title: "Create a gate pass",
    description:
      "Open the Create Pass section. Enter your purpose, destination, departure time and expected return time, then submit your request. Your profile must be complete, and an active pass must not already exist.",
  },
  {
    number: "04",
    icon: QrCode,
    title: "View your pass and QR code",
    description:
      "After successful pass creation, the system generates a unique pass number and QR verification token. Open your pass to view its details and present the QR code to security staff.",
  },
  {
    number: "05",
    icon: ShieldCheck,
    title: "Security verifies the pass",
    description:
      "Authorized security staff scan the QR code or look up the pass number. The system checks the pass status, validity window and verification token before allowing the relevant action.",
  },
  {
    number: "06",
    icon: LogOut,
    title: "Record your exit",
    description:
      "After successful verification, security staff confirm the exit through the security interface. The pass moves to the OUT status and the actual departure time is recorded.",
  },
  {
    number: "07",
    icon: LogIn,
    title: "Record your return",
    description:
      "When you return, security staff verify the pass again and confirm entry. The system records the actual return time and updates the pass status to RETURNED.",
  },
];

const NOTES = [
  {
    icon: Clock3,
    title: "Pass validity",
    description:
      "A pass can only be verified within its configured validity window. The system applies configured early check-in and overdue grace periods.",
  },
  {
    icon: ShieldCheck,
    title: "Secure verification",
    description:
      "QR verification and movement confirmation are separate operations. Scanning alone does not record an exit or return; authorized staff must confirm the action.",
  },
  {
    icon: FilePlus2,
    title: "Pass history",
    description:
      "Students can review their own pass records and current statuses through the student dashboard and pass history.",
  },
];

export default function HowItWorksPage() {
  return (
    <div className="lp-page info-page how-it-works-page" data-testid="how-it-works-page">
      <LandingNavbar />

      <main className="info-main">
        <section className="info-hero">
          <div className="lp-container">
            <div className="info-hero-icon">
              <QrCode size={30} />
            </div>

            <p className="info-eyebrow">THE PROCESS</p>

            <h1 className="info-title">How SGPS Works</h1>

            <p className="info-subtitle">
              From student registration to gate verification, understand how the SVIT Gate Pass
              System manages campus movement.
            </p>
          </div>
        </section>

        <section className="info-content lp-container">
          <div className="info-section-heading">
            <p className="info-section-eyebrow">STEP BY STEP</p>
            <h2>Your gate pass journey</h2>
            <p>Follow these steps to create, verify and complete a digital gate pass.</p>
          </div>

          <div className="process-list">
            {STEPS.map((step) => {
              const Icon = step.icon;

              return (
                <article className="process-card" key={step.number}>
                  <div className="process-number">{step.number}</div>

                  <div className="process-icon">
                    <Icon size={23} />
                  </div>

                  <div className="process-details">
                    <h3>{step.title}</h3>
                    <p>{step.description}</p>
                  </div>
                </article>
              );
            })}
          </div>

          <div className="info-section-heading info-notes-heading">
            <p className="info-section-eyebrow">GOOD TO KNOW</p>
            <h2>Important details</h2>
          </div>

          <div className="info-notes-grid">
            {NOTES.map((note) => {
              const Icon = note.icon;

              return (
                <article className="info-note-card" key={note.title}>
                  <div className="info-note-icon">
                    <Icon size={21} />
                  </div>

                  <h3>{note.title}</h3>
                  <p>{note.description}</p>
                </article>
              );
            })}
          </div>
        </section>
      </main>

      <LandingCtaFooter />
    </div>
  );
}

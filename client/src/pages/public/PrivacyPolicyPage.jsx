import {
  ShieldCheck,
  UserRound,
  FileText,
  QrCode,
  Database,
  LockKeyhole,
  Clock3,
  Mail,
} from "lucide-react";

import LandingNavbar from "../../features/landing/components/LandingNavbar.jsx";
import LandingCtaFooter from "../../features/landing/components/LandingCtaFooter.jsx";

const POLICY_SECTIONS = [
  {
    icon: UserRound,
    title: "1. Information We Collect",
    paragraphs: [
      "SGPS collects information needed to provide account access and manage campus gate pass activities.",
      "This may include your name, username, email address, account role and account status. Student profile information may include your phone number, parent or guardian contact details, permanent address, enrollment number, department, academic year and hostel details.",
      "The platform may also store profile photographs and hostel certificates submitted as part of the profile process.",
    ],
  },
  {
    icon: FileText,
    title: "2. Gate Pass Information",
    paragraphs: [
      "When a student creates a gate pass, the system records information such as the purpose of travel, destination, expected departure time, expected return time, pass number and pass status.",
      "The system may also record actual exit and return times, the staff members who confirm those movements, and relevant pass status changes.",
      "This information supports gate pass verification and campus movement management.",
    ],
  },
  {
    icon: QrCode,
    title: "3. QR Code and Verification",
    paragraphs: [
      "SGPS generates a verification token associated with a gate pass. Authorized security staff can use the QR code or pass number to verify pass information.",
      "A QR scan by itself does not record a student's exit or return. The corresponding movement must be confirmed through the authorized security interface.",
      "Verification is subject to the pass status and configured validity period.",
    ],
  },
  {
    icon: Database,
    title: "4. Activity and Technical Information",
    paragraphs: [
      "The system maintains records of relevant verification and movement-related actions, including whether an action succeeded or was rejected.",
      "These records may include the responsible user's account reference, action type, result, reason, related pass status, IP address and timestamp.",
      "Such information helps support system administration, verification and review of gate pass activity.",
    ],
  },
  {
    icon: LockKeyhole,
    title: "5. How We Protect Information",
    paragraphs: [
      "SGPS uses role-based access controls to restrict platform features and information according to assigned user permissions.",
      "Passwords are stored as password hashes rather than plain-text passwords. Authentication uses protected session cookies and configured token expiration.",
      "Uploaded profile documents are stored using private file storage when the configured storage service is available. The system can generate time-limited signed URLs for accessing these files.",
      "Users should keep their login credentials confidential and report suspected unauthorized access to the college's designated administrator.",
    ],
  },
  {
    icon: ShieldCheck,
    title: "6. How Information Is Used",
    paragraphs: [
      "Information collected through SGPS is used to provide account authentication, maintain student profiles, create and verify gate passes, record campus exit and return movements, and support authorized administrative activities.",
      "Information may also be used to investigate technical issues and review relevant system activity.",
    ],
  },
  {
    icon: Clock3,
    title: "7. Data Storage and Retention",
    paragraphs: [
      "Information is stored in the system's configured database and file-storage services.",
      "The retention period for account information, uploaded documents, gate pass records and activity logs depends on the applicable institutional policies and system administration practices.",
      "This policy does not specify a fixed retention period. For questions about record retention or deletion, contact the college's designated SGPS administrator.",
    ],
  },
  {
    icon: Mail,
    title: "8. Password Recovery and Communications",
    paragraphs: [
      "If password recovery is available, SGPS may generate a time-limited, single-use reset token to support password changes.",
      "Password recovery emails depend on the email service configured by the system administrator. Availability and delivery may therefore vary.",
    ],
  },
  {
    icon: UserRound,
    title: "9. Your Responsibilities",
    paragraphs: [
      "Provide accurate information when registering and completing your profile.",
      "Keep your login credentials private and use only the account assigned to you.",
      "Do not attempt to access information or functions outside your assigned permissions.",
      "Notify the designated college administrator if you identify an incorrect record, suspicious activity or a possible account security issue.",
    ],
  },
  {
    icon: FileText,
    title: "10. Changes to This Policy",
    paragraphs: [
      "This Privacy Policy may be updated when the SGPS platform, its features or applicable institutional practices change.",
      "Users should review this page periodically to remain informed about how information is handled.",
    ],
  },
];

export default function PrivacyPolicyPage() {
  return (
    <div className="lp-page info-page privacy-policy-page" data-testid="privacy-policy-page">
      <LandingNavbar />

      <main className="info-main">
        <section className="info-hero">
          <div className="lp-container">
            <div className="info-hero-icon">
              <ShieldCheck size={30} />
            </div>

            <p className="info-eyebrow">YOUR INFORMATION MATTERS</p>

            <h1 className="info-title">Privacy Policy</h1>

            <p className="info-subtitle">
              Understand how the SVIT Gate Pass System collects, uses, stores and protects
              information when you use the platform.
            </p>
          </div>
        </section>

        <section className="info-content lp-container">
          <div className="privacy-intro">
            <h2>About this policy</h2>

            <p>
              The SVIT Gate Pass System (SGPS) is designed to support digital gate pass management
              and campus movement verification. This policy explains the categories of information
              handled by the platform and the purposes for which that information is used.
            </p>

            <p>
              By using SGPS, you should understand the information described below and follow your
              institution's applicable rules and procedures.
            </p>
          </div>

          <div className="privacy-sections">
            {POLICY_SECTIONS.map((section) => {
              const Icon = section.icon;

              return (
                <article className="privacy-section" key={section.title}>
                  <div className="privacy-section-heading">
                    <div className="info-note-icon">
                      <Icon size={21} />
                    </div>

                    <h2>{section.title}</h2>
                  </div>

                  <div className="privacy-section-body">
                    {section.paragraphs.map((paragraph, index) => (
                      <p key={index}>{paragraph}</p>
                    ))}
                  </div>
                </article>
              );
            })}
          </div>

          <div className="privacy-contact">
            <h2>Questions about this policy?</h2>

            <p>
              For questions about your information, data corrections, retention or privacy-related
              concerns, contact your college's designated SGPS administrator or technical support
              team.
            </p>
          </div>
        </section>
      </main>

      <LandingCtaFooter />
    </div>
  );
}

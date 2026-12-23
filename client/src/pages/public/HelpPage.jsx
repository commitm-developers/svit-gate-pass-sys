import { useMemo, useState } from "react";
import { Search, ChevronDown, HelpCircle, X } from "lucide-react";

import LandingNavbar from "../../features/landing/components/LandingNavbar.jsx";
import LandingCtaFooter from "../../features/landing/components/LandingCtaFooter.jsx";

const FAQS = [
  // STUDENTS
  {
    category: "Students",
    question: "How can I create a gate pass?",
    answer:
      "Sign in using your student account and open the Create Pass section. Enter your destination, reason, departure time and expected return time. Review your details and submit your request.",
  },
  {
    category: "Students",
    question: "Where can I see my gate pass?",
    answer:
      "After signing in, open your student dashboard or pass history to view your submitted gate pass requests and their current status.",
  },
  {
    category: "Students",
    question: "How does QR verification work?",
    answer:
      "Each approved gate pass contains a unique QR code. Security staff can scan this code to verify the pass details and check its validity.",
  },
  {
    category: "Students",
    question: "What should I do if my QR code is not scanning?",
    answer:
      "Increase your screen brightness, clean your display and make sure the complete QR code is visible. If the issue continues, contact the security staff at the gate.",
  },
  {
    category: "Students",
    question: "Can I cancel my gate pass request?",
    answer:
      "If cancellation is supported by your current pass status, use the cancellation option in your dashboard. Otherwise, contact the concerned authority.",
  },
  {
    category: "Students",
    question: "Can I edit my submitted gate pass?",
    answer:
      "Submitted pass details may not be editable. Contact the concerned authority if you need to correct any information.",
  },
  {
    category: "Students",
    question: "How can I check my pass approval status?",
    answer:
      "Log in to your student dashboard and open your pass history. You can check the status displayed against your submitted request.",
  },
  {
    category: "Students",
    question: "What happens if I return late?",
    answer:
      "Your actual return time may be recorded during verification. If you expect a delay, inform the appropriate hostel or college authority.",
  },
  {
    category: "Students",
    question: "Can I use an expired gate pass?",
    answer:
      "An expired pass should not be treated as valid permission to leave or enter. Contact the appropriate authority for assistance.",
  },

  // SECURITY
  {
    category: "Security",
    question: "How does security verify a student's pass?",
    answer:
      "Security staff can scan the student's QR code using the verification interface to check the associated pass information.",
  },
  {
    category: "Security",
    question: "Can security monitor student movement?",
    answer:
      "Authorized security staff can access available pass and movement information through their assigned dashboard.",
  },
  {
    category: "Security",
    question: "What should security do if a QR code is invalid?",
    answer:
      "Do not approve movement based only on an invalid QR code. Check the student's details and pass status through the authorized system and follow college procedures.",
  },
  {
    category: "Security",
    question: "Can security check previous gate pass records?",
    answer:
      "Authorized staff may access available pass records according to their assigned permissions.",
  },
  {
    category: "Security",
    question: "How is student entry recorded?",
    answer:
      "When the system supports return verification, security staff can scan the student's pass and record the return movement.",
  },

  // ADMINISTRATION
  {
    category: "Administration",
    question: "Can administrators monitor gate pass activity?",
    answer:
      "Administrators can use the management dashboard to review available gate pass information and activity records.",
  },
  {
    category: "Administration",
    question: "Can administrators manage student accounts?",
    answer:
      "Authorized administrators can manage student information and account access according to their assigned permissions.",
  },
  {
    category: "Administration",
    question: "Can administrators view reports?",
    answer:
      "The system may provide access to available pass activity and reporting information through the administration dashboard.",
  },
  {
    category: "Administration",
    question: "Who can approve gate pass requests?",
    answer:
      "Gate pass approval depends on the college's configured authorization workflow and assigned staff permissions.",
  },

  // ACCOUNT
  {
    category: "Account",
    question: "How do I log in to SGPS?",
    answer:
      "Open the SGPS platform and enter your registered login credentials. Access depends on your assigned user role.",
  },
  {
    category: "Account",
    question: "What should I do if I forget my password?",
    answer:
      "Use the available password recovery facility if enabled. Otherwise, contact the system administrator for assistance.",
  },
  {
    category: "Account",
    question: "Can I access SGPS from my mobile phone?",
    answer:
      "Yes, the platform is designed to be accessible through supported web browsers on mobile devices and desktop computers.",
  },

  // GENERAL
  {
    category: "General",
    question: "What is the SVIT Gate Pass System?",
    answer:
      "SGPS is a digital gate pass and campus movement management platform designed to simplify gate pass requests and verification.",
  },
  {
    category: "General",
    question: "Who can use the SGPS platform?",
    answer:
      "The platform is designed for students, security personnel and administrators with their respective access permissions.",
  },
  {
    category: "General",
    question: "Is my personal information secure?",
    answer:
      "The system is intended to provide role-based access to information. Users should keep their login credentials private and follow institutional security guidelines.",
  },
  {
    category: "General",
    question: "Whom should I contact if I face a technical issue?",
    answer:
      "Contact your college's designated SGPS administrator or technical support team and explain the issue you are experiencing.",
  },
];

const CATEGORIES = ["All", "Students", "Security", "Administration", "Account", "General"];

export default function HelpPage() {
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("All");

  const filteredFAQs = useMemo(() => {
    const query = search.trim().toLowerCase();

    return FAQS.filter((faq) => {
      const matchesCategory = category === "All" || faq.category === category;

      const matchesSearch =
        !query ||
        faq.question.toLowerCase().includes(query) ||
        faq.answer.toLowerCase().includes(query) ||
        faq.category.toLowerCase().includes(query);

      return matchesCategory && matchesSearch;
    });
  }, [search, category]);

  const clearFilters = () => {
    setSearch("");
    setCategory("All");
  };

  return (
    <div className="lp-page help-page" data-testid="help-page">
      <LandingNavbar />

      <main className="help-main">
        <section className="help-hero">
          <div className="lp-container">
            <div className="help-hero-icon">
              <HelpCircle size={30} />
            </div>

            <p className="help-eyebrow">SUPPORT CENTER</p>

            <h1 className="help-title">How can we help you?</h1>

            <p className="help-subtitle">
              Find quick answers to your questions about the SVIT Gate Pass System.
            </p>

            <div className="help-search">
              <Search size={20} />

              <input
                type="search"
                placeholder="Search your question..."
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                aria-label="Search frequently asked questions"
              />

              {search && (
                <button
                  type="button"
                  className="help-search-clear"
                  onClick={() => setSearch("")}
                  aria-label="Clear search"
                >
                  <X size={17} />
                </button>
              )}
            </div>
          </div>
        </section>

        <section className="help-content lp-container">
          <div className="help-categories" aria-label="FAQ categories">
            {CATEGORIES.map((item) => (
              <button
                key={item}
                type="button"
                className={`help-category ${category === item ? "is-active" : ""}`}
                onClick={() => setCategory(item)}
                aria-pressed={category === item}
              >
                {item}
              </button>
            ))}
          </div>

          <div className="help-results">
            <div className="help-section-heading">
              <div>
                <h2>Frequently Asked Questions</h2>
                <span>{filteredFAQs.length} questions found</span>
              </div>
            </div>

            {filteredFAQs.length > 0 ? (
              <div className="help-faq-list">
                {filteredFAQs.map((faq, index) => (
                  <details className="help-faq-item" key={faq.question}>
                    <summary>
                      <span className="help-faq-number">{String(index + 1).padStart(2, "0")}</span>

                      <span className="help-faq-question">{faq.question}</span>

                      <ChevronDown size={20} className="help-faq-chevron" />
                    </summary>

                    <div className="help-faq-answer">
                      <p>{faq.answer}</p>
                    </div>
                  </details>
                ))}
              </div>
            ) : (
              <div className="help-empty">
                <Search size={28} />

                <h3>No questions found</h3>

                <p>
                  We couldn't find any questions matching your search. Try another keyword or
                  category.
                </p>

                <button type="button" onClick={clearFilters}>
                  Clear filters
                </button>
              </div>
            )}
          </div>
        </section>
      </main>

      <LandingCtaFooter />
    </div>
  );
}

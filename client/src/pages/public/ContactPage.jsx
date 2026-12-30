import { useState } from "react";
import { Link } from "react-router-dom";
import { MotionConfig, motion } from "framer-motion";
import {
  ArrowUpRight,
  ChevronDown,
  Clock3,
  Code2,
  Copy,
  Mail,
  MapPin,
  Phone,
  Send,
  ShieldCheck,
} from "lucide-react";
import { sgpsLogo } from "../../assets/index.js";
import { ROUTES } from "../../constants/routes.js";

const supportEmails = ["prashant.commitm@gmail.com", "sushant.commitm@gmail.com"];
const supportPhones = ["+91 96379 96827", "+91 99211 95085"];
const college = "Sir Visvesvaraya Institute of Technology, Chincholi";
const address = "Tal. Sinnar, Dist. Nashik, Maharashtra 422102, India";
const mapUrl =
  "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(`${college}, ${address}`);

const topics = [
  "Login and registration",
  "Gate pass issues",
  "QR code and scanning",
  "Profile verification",
  "Feedback and suggestions",
  "Other",
];

const faqs = [
  [
    "How do I create a gate pass?",
    "Sign in as a student and complete your hostel profile. Choose Request a pass, enter your destination, reason and travel times, then submit. If you already have an active pass, open it from your dashboard.",
  ],
  [
    "What if my QR code won’t scan?",
    "Show your pass number to the guard. They can look up the pass manually and check your details at the gate.",
  ],
  [
    "How do I reset my password?",
    "Choose Forgot password on the sign-in page and enter your registered email. If the reset email does not arrive, check your spam folder before contacting support.",
  ],
  [
    "Why is my profile verification pending?",
    "An administrator reviews your profile. Check that your photo and hostel certificate are uploaded and readable. Contact the hostel office if you need an update.",
  ],
];

function ContactDetails() {
  return (
    <aside
      aria-labelledby="support-heading"
      className="relative isolate overflow-hidden bg-linear-to-br from-indigo-950 via-indigo-800 to-violet-700 px-6 py-8 text-white! sm:p-10"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-40 -bottom-44 -z-10 size-96 rounded-full border border-white/20 shadow-[0_0_0_32px_#ffffff0a,0_0_0_64px_#ffffff08,0_0_0_96px_#ffffff08]"
      />
      <h2 id="support-heading" className="text-2xl! font-semibold! tracking-tight text-white!">
        SGPS support
      </h2>
      <p className="mt-2 text-sm! leading-6! text-white!">
        For help at the gate right now, speak to the guard on duty.
      </p>

      <div className="my-7 space-y-6 border-y border-white/20 py-7">
        <div className="flex gap-3">
          <Mail size={20} className="mt-1 shrink-0" aria-hidden="true" />
          <div className="min-w-0">
            <p className="text-sm! font-medium! text-indigo-100!">Email support</p>
            {supportEmails.map((email) => (
              <a
                key={email}
                href={`mailto:${email}`}
                className="block w-fit max-w-full wrap-anywhere py-1.5 text-sm font-medium text-white! underline-offset-4 hover:underline"
              >
                {email}
              </a>
            ))}
          </div>
        </div>
        <div className="flex gap-3">
          <Phone size={20} className="mt-1 shrink-0" aria-hidden="true" />
          <div>
            <p className="text-sm! font-medium! text-indigo-100!">Call the project team</p>
            {supportPhones.map((phone) => (
              <a
                key={phone}
                href={`tel:${phone.replace(/\s/g, "")}`}
                className="block w-fit py-1.5 text-base font-semibold text-white! underline-offset-4 hover:underline"
              >
                {phone}
              </a>
            ))}
          </div>
        </div>
        <div className="flex gap-3">
          <MapPin size={20} className="mt-1 shrink-0" aria-hidden="true" />
          <address className="text-sm leading-6 not-italic">
            <strong className="block font-semibold text-white!">{college}</strong>
            <span className="block text-white!">{address}</span>
            <a
              href={mapUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-2 inline-flex items-center gap-1 font-medium text-white! underline underline-offset-4"
            >
              Open in Google Maps <ArrowUpRight size={15} aria-hidden="true" />
            </a>
          </address>
        </div>
        <div className="flex gap-3">
          <Clock3 size={20} className="mt-1 shrink-0" aria-hidden="true" />
          <p className="text-sm! leading-6! text-white!">
            We aim to reply within <strong>72 hours</strong> of receiving your message with next
            steps or a request for more details.
          </p>
        </div>
      </div>
      <a
        href="https://github.com/commitm-developers"
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center gap-2 text-sm font-medium text-white! underline-offset-4 hover:underline"
      >
        <Code2 size={20} aria-hidden="true" /> Commit-m Developers on GitHub
        <ArrowUpRight size={15} aria-hidden="true" />
      </a>
    </aside>
  );
}

const privacy =
  "This form opens a draft in your email app, which may save a copy. SGPS does not store your message in its database. If you send the draft as addressed, both support contacts will receive your name, email address, subject and message. You can remove a recipient before sending. Only include information needed to answer your question.";

const inputStyle =
  "mt-1.5 block w-full min-w-0 rounded-xl! border! border-slate-300! bg-white! px-3.5! py-3! text-base! font-normal! text-slate-900! placeholder:text-slate-400 focus:border-violet-600! focus:outline-2 focus:outline-violet-200";
const labelStyle = "block min-w-0 text-sm! font-medium! text-slate-800!";

function ContactForm() {
  const [draft, setDraft] = useState("");
  const [feedback, setFeedback] = useState("");

  function prepareDraft(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const name = form.get("name").trim();
    const email = form.get("email").trim();
    const message = form.get("message").trim();
    if (!name || !message) {
      setFeedback("Please enter your name and a message.");
      return;
    }
    const subject = "SGPS | " + form.get("topic");
    const body = [message, "", name, email].join("\r\n");
    const text = subject + "\r\n" + body;
    setDraft(text);
    setFeedback(
      "Review the draft and press Send in your email app. If no app opens, copy the draft below.",
    );
    window.location.href = `mailto:${supportEmails.join(",")}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  }

  async function copyDraft() {
    try {
      await navigator.clipboard.writeText(draft);
      setFeedback("Draft copied. Paste it into an email to the support addresses below.");
    } catch {
      setFeedback("Select the draft below and copy it manually.");
    }
  }

  return (
    <form
      aria-labelledby="message-heading"
      className="min-w-0 space-y-4 p-6 sm:p-10"
      onSubmit={prepareDraft}
      onChange={() => {
        setDraft("");
        setFeedback("");
      }}
    >
      <div>
        <h2
          id="message-heading"
          className="text-2xl! font-semibold! tracking-tight text-slate-950!"
        >
          Write a message
        </h2>
        <p className="mt-2 text-sm! leading-6! text-slate-600!">
          Your email app will open a draft addressed to both support contacts. Review it before
          sending.
        </p>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <label className={labelStyle}>
          Full name
          <input
            className={inputStyle}
            name="name"
            autoComplete="name"
            required
            maxLength={70}
            placeholder="Your name"
          />
        </label>
        <label className={labelStyle}>
          Email address
          <input
            className={inputStyle}
            name="email"
            type="email"
            autoComplete="email"
            required
            maxLength={120}
            placeholder="you@example.com"
          />
        </label>
      </div>
      <label className={labelStyle}>
        Subject
        <select className={inputStyle} name="topic" defaultValue="" required>
          <option disabled value="">
            Choose a topic
          </option>
          {topics.map((topic) => (
            <option key={topic} value={topic}>
              {topic}
            </option>
          ))}
        </select>
      </label>
      <label className={labelStyle}>
        Message
        <textarea
          className={inputStyle + " resize-y"}
          rows={4}
          name="message"
          required
          maxLength={500}
          placeholder="What happened, and what did you expect?"
        />
      </label>
      <p className="text-sm! leading-6! text-slate-600!">
        Leave out passwords, OTPs and QR codes.{" "}
        <a href="#privacy" className="font-medium text-violet-700! underline underline-offset-4">
          Privacy policy
        </a>
      </p>
      <button type="submit" className="lp-btn lp-btn-primary lp-btn-lg w-full gap-2">
        Open email draft <Send size={16} aria-hidden="true" />
      </button>
      <p role="status" className="text-sm! leading-6! text-slate-700! empty:hidden">
        {feedback}
      </p>
      {draft && (
        <div className="min-w-0 rounded-xl bg-violet-50 p-4 text-sm text-slate-800">
          <p className="font-medium wrap-anywhere">To {supportEmails.join(", ")}</p>
          <pre className="my-3 whitespace-pre-wrap wrap-anywhere font-sans text-sm">{draft}</pre>
          <button
            type="button"
            onClick={copyDraft}
            className="inline-flex min-h-10 items-center gap-2 font-medium text-violet-800!"
          >
            <Copy size={15} aria-hidden="true" /> Copy draft
          </button>
        </div>
      )}
    </form>
  );
}

function Questions() {
  return (
    <section
      id="faq"
      aria-labelledby="faq-title"
      className="mx-auto max-w-3xl scroll-mt-28 py-14 sm:py-20"
    >
      <h2 id="faq-title" className="lp-section-title mb-7 text-center">
        Common questions
      </h2>
      {faqs.map(([question, answer]) => (
        <details key={question} className="group border-b border-slate-200">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-5 text-base font-medium text-slate-900 [&::-webkit-details-marker]:hidden">
            {question}
            <ChevronDown
              size={18}
              aria-hidden="true"
              className="shrink-0 text-violet-700 motion-safe:transition-transform group-open:rotate-180"
            />
          </summary>
          <p className="pb-5 pr-5 text-sm! leading-7! text-slate-600!">{answer}</p>
        </details>
      ))}
    </section>
  );
}

export default function ContactPage() {
  return (
    <MotionConfig reducedMotion="user">
      <div className="lp-page">
        <title>Contact Us | SVIT Gate Pass System</title>
        <header className="lp-header">
          <nav className="lp-nav lp-container" aria-label="Primary">
            <Link to={ROUTES.HOME} className="lp-brand">
              <img
                src={sgpsLogo}
                alt="SVIT Gate Pass System home"
                className="lp-brand-logo"
                width={108}
                height={36}
              />
            </Link>
            <div className="flex items-center gap-4 text-sm font-medium sm:gap-7">
              <Link
                to="/about"
                target="_blank"
                rel="noopener noreferrer"
                className="hover:underline"
              >
                About Us
              </Link>
              <a href="#faq" className="hover:underline">
                FAQ
              </a>
            </div>
          </nav>
        </header>
        <main className="px-5 pb-12 sm:px-8">
          <div className="mx-auto max-w-2xl pt-10 pb-8 text-center sm:pt-14 sm:pb-10">
            <h1 className="text-4xl! font-semibold! tracking-tight text-slate-950! sm:text-5xl!">
              Get in touch
            </h1>
            <p className="mx-auto mt-4 max-w-xl leading-7! text-slate-600!">
              Need help with a gate pass, your account or profile verification? Send the SGPS team a
              message.
            </p>
          </div>
          <motion.div
            initial={{ y: 10 }}
            animate={{ y: 0 }}
            transition={{ duration: 0.3 }}
            className="mx-auto grid max-w-5xl overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-xl shadow-indigo-950/5 md:grid-cols-[0.9fr_1.1fr]"
          >
            <ContactDetails />
            <ContactForm />
          </motion.div>
          <Questions />
          <section
            id="privacy"
            aria-labelledby="privacy-title"
            className="mx-auto max-w-3xl scroll-mt-28 rounded-2xl bg-slate-50 p-6"
          >
            <h2
              id="privacy-title"
              className="flex items-center gap-2 text-base! font-semibold! text-slate-900!"
            >
              <ShieldCheck size={18} aria-hidden="true" className="shrink-0 text-violet-700" />
              Contact form privacy
            </h2>
            <p className="mt-2 text-sm! leading-6! text-slate-600!">{privacy}</p>
          </section>
        </main>
        <footer className="lp-footer">
          <div className="lp-container lp-footer-inner">
            <p className="lp-footer-copy">© {new Date().getFullYear()} SVIT Gate Pass System</p>
            <nav className="lp-footer-links" aria-label="Footer">
              <Link to={ROUTES.HOME}>Home</Link>
              <Link to="/about" target="_blank" rel="noopener noreferrer">
                About Us
              </Link>
            </nav>
          </div>
        </footer>
      </div>
    </MotionConfig>
  );
}

import { useState } from "react";
import { Link } from "react-router-dom";
import { MotionConfig } from "framer-motion";
import { ArrowDown, ArrowRight, ArrowUpRight, ClipboardList, ScanLine, Users } from "lucide-react";
import { sgpsIcon } from "../../assets/index.js";
import { useAuth } from "../../features/auth/hooks/useAuth.js";
import LandingCtaFooter from "../../features/landing/components/LandingCtaFooter.jsx";
import LandingNavbar from "../../features/landing/components/LandingNavbar.jsx";
import LandingRolePortals from "../../features/landing/components/LandingRolePortals.jsx";
import { getHomeRoute } from "../../utils/routeForRole.js";

// Enable the contact link after registering /contact in the router.
const CONTACT_READY = false;

const team = {
  name: "Commit-m Developers",
  size: 13,
  members: [
    {
      name: "Girge Prashant",
      role: "Team Director",
      github: "imprashantgirge",
      linkedin: "https://www.linkedin.com/in/prashant-girge-4t",
      photo: "",
    },
    // Add the other members here. Photos can use /images/team/filename.jpg.
  ],
};

// A small branching diagram for the team panel, inspired by Git history.
function TeamArtwork() {
  return (
    <svg
      viewBox="0 0 480 110"
      preserveAspectRatio="xMidYMax meet"
      className="pointer-events-none absolute inset-x-0 bottom-0 h-24 w-full [mask-image:linear-gradient(to_right,transparent,black_8%,black_92%,transparent)]"
      fill="none"
      aria-hidden="true"
    >
      <g strokeWidth="2">
        <path d="M-8 41H95C155 41 139 86 207 86H490" stroke="#c4b5fd" />
        <path d="M-8 86H95C155 86 139 41 207 41H490" stroke="#93c5fd" />
        <path d="M-8 65H241C304 65 294 12 352 12H490" stroke="#5eead4" />
        <path d="M259 41C320 41 294 86 373 86" stroke="#c4b5fd" />
      </g>
      {[
        [46, 41],
        [96, 41],
        [30, 86],
        [201, 86],
        [260, 86],
        [372, 86],
        [207, 41],
        [259, 41],
        [395, 41],
        [75, 65],
        [185, 65],
        [352, 12],
        [441, 12],
      ].map(([x, y]) => (
        <circle
          key={`${x}-${y}`}
          cx={x}
          cy={y}
          r="5"
          stroke="white"
          strokeWidth="2"
          fill="#5b39bc"
        />
      ))}
    </svg>
  );
}

function MemberCard({ member }) {
  const [photoFailed, setPhotoFailed] = useState(false);
  const initials = member.name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word[0])
    .join("")
    .toUpperCase();
  const profiles = [
    { label: "GitHub", url: member.github && `https://github.com/${member.github}` },
    { label: "LinkedIn", url: member.linkedin },
  ].filter(({ url }) => url);

  return (
    <article className="flex min-w-0 flex-col items-center justify-center gap-4 px-5 py-9 text-center sm:px-8">
      <div className="grid size-20 shrink-0 place-items-center overflow-hidden rounded-full bg-linear-to-br from-indigo-600 to-violet-700 text-2xl font-semibold text-white ring-4 ring-violet-100 ring-offset-4">
        {member.photo && !photoFailed ? (
          <img
            src={member.photo}
            alt=""
            loading="lazy"
            width={80}
            height={80}
            className="size-full object-cover"
            onError={() => setPhotoFailed(true)}
          />
        ) : (
          <span aria-hidden="true">{initials}</span>
        )}
      </div>
      <div className="mt-1">
        <h3 className="text-xl font-semibold tracking-tight text-slate-950">{member.name}</h3>
        <p className="mt-1 text-sm font-medium text-violet-700">{member.role}</p>
      </div>
      {profiles.length > 0 && (
        <div className="flex flex-wrap justify-center gap-2">
          {profiles.map(({ label, url }) => (
            <a
              key={label}
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`${member.name} on ${label} (opens in a new tab)`}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-slate-200 bg-white px-4 text-sm font-medium text-slate-800 transition-colors hover:border-violet-300 hover:bg-violet-50 hover:text-violet-800 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-violet-600"
            >
              {label}
              <ArrowUpRight size={15} aria-hidden="true" />
            </a>
          ))}
        </div>
      )}
    </article>
  );
}

function TeamSection() {
  const [director, ...members] = team.members;
  return (
    <section id="team" className="lp-section scroll-mt-24" aria-labelledby="team-title">
      <div className="lp-container">
        <div className="mx-auto max-w-5xl overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-lg shadow-indigo-950/5">
          <div className="grid md:grid-cols-2">
            <div className="relative isolate overflow-hidden bg-linear-to-br from-indigo-950 via-indigo-800 to-violet-700 px-7 pt-9 pb-28 text-white sm:px-12 sm:pt-12 md:px-8 lg:px-12">
              <p className="mb-3 flex items-center gap-2 text-sm font-medium text-white!">
                <Users size={18} aria-hidden="true" /> Meet our team
              </p>
              <h2
                id="team-title"
                className="text-3xl font-semibold tracking-tight text-balance sm:text-4xl text-white!"
              >
                {team.name}
              </h2>
              <p className="mt-4 max-w-sm text-base leading-7 text-white!">
                We’re a team of {team.size} building SGPS for the students, guards and hostel staff
                at SVIT.
              </p>
              <TeamArtwork />
            </div>
            <MemberCard member={director} />
          </div>
          {members.length > 0 && (
            <div className="grid gap-px border-t border-slate-200 bg-slate-200 sm:grid-cols-2 lg:grid-cols-3">
              {members.map((member) => (
                <div key={member.github || member.name} className="bg-white">
                  <MemberCard member={member} />
                </div>
              ))}
            </div>
          )}
        </div>
        {CONTACT_READY && (
          <div className="mt-8 text-center">
            <Link to="/contact" className="lp-btn lp-btn-primary lp-btn-lg">
              Contact Us <ArrowRight size={17} aria-hidden="true" />
            </Link>
          </div>
        )}
      </div>
    </section>
  );
}

const goals = [
  {
    icon: ClipboardList,
    accent: "indigo",
    title: "Less paperwork",
    description:
      "Students save their hostel details once. For each outing, they add their destination, reason and expected return time.",
  },
  {
    icon: ScanLine,
    accent: "teal",
    title: "A clear check at the gate",
    description:
      "Security staff scan the QR code or look up the pass by number. They check the student’s photo before confirming an exit or return.",
  },
  {
    icon: Users,
    accent: "sky",
    title: "An up-to-date headcount",
    description:
      "Hostel administrators can see who is still outside and which students are overdue, without counting entries in a register.",
  },
];

const exampleTrip = [
  {
    time: "3:00 PM",
    status: "Generated",
    detail: "A student creates a pass for a trip to the bookshop and plans to return by 5 PM.",
  },
  {
    time: "3:10 PM",
    status: "Out",
    detail:
      "A guard checks the pass and confirms the exit. The student now appears on the list of students outside campus.",
  },
  {
    time: "4:40 PM",
    status: "Returned",
    detail:
      "The student shows the same pass at the gate. The guard confirms the return and the outing ends.",
  },
];

export default function AboutPage() {
  const auth = useAuth();
  const dashboardRoute = auth?.user ? getHomeRoute(auth.user.role) : null;

  return (
    <MotionConfig reducedMotion="user">
      <div className="lp-page">
        <title>About | SVIT Gate Pass System</title>
        <LandingNavbar dashboardRoute={dashboardRoute} />

        <main>
          <section id="overview" className="lp-hero" aria-labelledby="about-title">
            <div className="lp-container">
              <div className="lp-hero-copy">
                <img src={sgpsIcon} alt="" width={48} height={48} className="lp-hero-icon" />
                <h1 id="about-title" className="lp-hero-title">
                  About the SVIT Gate Pass System
                </h1>
                <p className="lp-hero-subtitle">
                  The SVIT Gate Pass System (SGPS) replaces the hostel’s paper gate register with a
                  digital pass. Students, guards and hostel staff share one record of each outing,
                  from departure to return.
                </p>
                <div className="lp-hero-actions">
                  <a href="#how-it-works" className="lp-btn lp-btn-primary lp-btn-lg">
                    See an example
                  </a>
                  <a href="#portals" className="lp-btn lp-btn-secondary lp-btn-lg">
                    Explore the portals
                  </a>
                </div>
                <a
                  href="#team"
                  className="mt-6 inline-flex min-h-11 items-center gap-2 rounded-md text-sm font-medium text-violet-700 underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-violet-600"
                >
                  Meet our team <ArrowDown size={16} aria-hidden="true" />
                </a>
              </div>
            </div>
          </section>

          <section
            id="features"
            className="lp-section lp-section-surface"
            aria-labelledby="goals-title"
          >
            <div className="lp-container">
              <div className="lp-section-head">
                <h2 id="goals-title" className="lp-section-title">
                  Why we built SGPS
                </h2>
                <p className="lp-section-subtitle">
                  A paper register makes it hard to answer a simple question at shift change. Which
                  students are still out?
                </p>
              </div>
              <div className="lp-highlights-grid">
                {goals.map(({ icon: Icon, accent, title, description }) => (
                  <article key={title} className={`lp-feature-card lp-feature-${accent}`}>
                    <div className="lp-icon-tile" aria-hidden="true">
                      <Icon size={22} strokeWidth={1.9} />
                    </div>
                    <h3 className="lp-card-title">{title}</h3>
                    <p className="lp-card-desc">{description}</p>
                  </article>
                ))}
              </div>
            </div>
          </section>

          <section id="how-it-works" className="lp-section" aria-labelledby="trip-title">
            <div className="lp-container">
              <div className="lp-section-head">
                <h2 id="trip-title" className="lp-section-title">
                  How one outing works
                </h2>
                <p className="lp-section-subtitle">
                  Creating a pass and leaving campus are two separate events. Here’s an example.
                </p>
              </div>
              <ol className="mx-auto max-w-2xl">
                {exampleTrip.map(({ time, status, detail }) => (
                  <li key={status} className="group flex gap-4 sm:gap-6">
                    <span className="w-20 shrink-0 text-right text-sm font-semibold leading-6 tabular-nums">
                      {time}
                    </span>
                    <div className="flex flex-col items-center" aria-hidden="true">
                      <span className="mt-1.5 size-3 rounded-full bg-indigo-600 ring-4 ring-indigo-100 group-last:bg-teal-600 group-last:ring-teal-100" />
                      <span className="mt-2 w-px flex-1 bg-indigo-200 group-last:hidden" />
                    </div>
                    <div className="flex-1 pb-8 group-last:pb-0">
                      <h3 className="font-semibold leading-6">{status}</h3>
                      <p className="lp-card-desc">{detail}</p>
                    </div>
                  </li>
                ))}
              </ol>
            </div>
          </section>

          <LandingRolePortals />
          <TeamSection />
        </main>

        <LandingCtaFooter dashboardRoute={dashboardRoute} />
      </div>
    </MotionConfig>
  );
}

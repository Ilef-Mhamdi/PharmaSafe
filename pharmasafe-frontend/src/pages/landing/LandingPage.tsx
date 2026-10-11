// src/pages/landing/LandingPage.tsx
import type { ReactNode } from "react";
import {
  ArrowDown,
  ArrowRight,
  ClipboardList,
  Heart,
  Leaf,
  Sparkles,
  Users,
  type LucideIcon,
} from "lucide-react";
import { Link } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import { Logo } from "../../components/layout/Logo";
import { Pharmacy3D } from "../../components/landing/Pharmacy3D";
import {
  ComingNextSection,
  SafetyStrip,
  UnderTheHood,
} from "../../components/landing/LandingSections";

/* Tiny decorative previews shown inside the feature cards */

function AvatarStack() {
  const people = [
    { letter: "A", bg: "bg-matcha-300" },
    { letter: "M", bg: "bg-matcha-200" },
    { letter: "L", bg: "bg-matcha-100" },
  ];
  return (
    <div className="flex items-center">
      {people.map((p) => (
        <span
          key={p.letter}
          className={`-ml-2 flex h-9 w-9 items-center justify-center rounded-full border-2 border-matcha-50 text-xs font-extrabold text-matcha-900 first:ml-0 ${p.bg}`}
        >
          {p.letter}
        </span>
      ))}
      <span className="ml-3 text-xs font-bold text-matcha-800/80">+ allergies & prescriptions</span>
    </div>
  );
}

function MiniTimeline() {
  return (
    <div className="flex items-center gap-1.5">
      <span className="h-3 w-3 rounded-full bg-matcha-500" />
      <span className="h-0.5 w-6 rounded bg-matcha-300" />
      <span className="h-3 w-3 rounded-full bg-sky-400" />
      <span className="h-0.5 w-6 rounded bg-matcha-300" />
      <span className="h-3 w-3 rounded-full bg-matcha-700/50" />
      <span className="ml-2 text-xs font-bold text-matcha-800/80">start · change · stop</span>
    </div>
  );
}

function StatusChips() {
  return (
    <div className="flex items-center gap-2">
      <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-800">Draft</span>
      <span className="text-matcha-500">→</span>
      <span className="rounded-full bg-matcha-200 px-3 py-1 text-xs font-bold text-matcha-900">Confirmed</span>
    </div>
  );
}

const features: {
  title: string;
  description: string;
  icon: LucideIcon;
  preview: ReactNode;
}[] = [
  {
    title: "Patient records",
    description: "Details, allergies and prescriptions together, in one place.",
    icon: Users,
    preview: <AvatarStack />,
  },
  {
    title: "Medication history",
    description: "Every start, stop and dose change on a friendly timeline.",
    icon: Heart,
    preview: <MiniTimeline />,
  },
  {
    title: "Prescription tracking",
    description: "Draft, review and confirm prescriptions next to the record.",
    icon: ClipboardList,
    preview: <StatusChips />,
  },
];

export default function LandingPage() {
  const { session } = useAuth();
  const primaryHref = session ? "/dashboard" : "/register";
  const primaryLabel = session ? "Open dashboard" : "Get started";

  return (
    <main className="relative min-h-screen overflow-hidden bg-matcha-50 font-sans text-matcha-950">
      {/* Soft green atmosphere */}
      <div aria-hidden className="pointer-events-none absolute inset-0 -z-10">
        <div className="absolute -top-32 -left-32 h-[32rem] w-[32rem] rounded-full bg-matcha-200/70 blur-3xl animate-soft-pulse" />
        <div className="absolute top-1/3 -right-40 h-[36rem] w-[36rem] rounded-full bg-matcha-300/50 blur-3xl animate-soft-pulse [animation-delay:3s]" />
      </div>

      {/* Header */}
      <header className="relative z-20">
        <nav
          aria-label="Main navigation"
          className="mx-auto flex max-w-7xl items-center justify-between px-5 py-5 sm:px-8"
        >
          <Logo />
          <div className="flex items-center gap-2 sm:gap-3">
            {session ? (
              <Link
                to="/dashboard"
                className="rounded-full bg-matcha-100/80 px-5 py-2.5 text-sm font-bold text-matcha-900 shadow-soft backdrop-blur transition-all hover:-translate-y-0.5 hover:bg-matcha-100 focus:outline-none focus-visible:ring-4 focus-visible:ring-matcha-300"
              >
                Dashboard
              </Link>
            ) : (
              <>
                <Link
                  to="/login"
                  className="rounded-full px-4 py-2.5 text-sm font-bold text-matcha-900 transition-colors hover:bg-matcha-100/70 focus:outline-none focus-visible:ring-4 focus-visible:ring-matcha-300"
                >
                  Sign in
                </Link>
                <Link
                  to="/register"
                  className="group inline-flex items-center gap-1.5 rounded-full bg-matcha-600 px-5 py-2.5 text-sm font-bold text-matcha-50 ring-1 ring-matcha-700/20 shadow-soft transition-all hover:-translate-y-0.5 hover:bg-matcha-700 focus:outline-none focus-visible:ring-4 focus-visible:ring-matcha-300"
                >
                  Create account
                  <Sparkles className="h-3.5 w-3.5 transition-transform group-hover:rotate-12 group-hover:scale-110" />
                </Link>
              </>
            )}
          </div>
        </nav>
      </header>

      {/* Hero */}
      <section className="relative">
        <div className="mx-auto grid max-w-7xl items-center gap-8 px-5 pt-6 pb-14 sm:px-8 sm:pt-10 sm:pb-20 lg:grid-cols-[1fr_1.1fr] lg:gap-10">
          <div className="animate-fade-up">
            <p className="inline-flex items-center gap-2 rounded-full border border-matcha-300 bg-matcha-100/90 px-4 py-2 text-xs font-bold uppercase tracking-wider text-matcha-900 shadow-soft backdrop-blur">
              <Leaf className="h-4 w-4" aria-hidden />
              Medication workflow, made calm
            </p>

            <h1 className="mt-7 max-w-2xl font-display text-5xl font-black leading-[1.05] tracking-tight text-matcha-950 sm:text-6xl lg:text-7xl">
              A clearer view of every{" "}
              <span className="relative inline-block">
                <span className="relative z-10 bg-gradient-to-r from-matcha-700 via-matcha-600 to-matcha-800 bg-clip-text text-transparent">
                  patient's story.
                </span>
                <svg
                  aria-hidden
                  viewBox="0 0 300 20"
                  className="absolute -bottom-2 left-0 h-3 w-full text-matcha-400"
                  preserveAspectRatio="none"
                >
                  <path
                    d="M2 12 Q 75 2, 150 12 T 298 10"
                    stroke="currentColor"
                    strokeWidth="4"
                    fill="none"
                    strokeLinecap="round"
                  />
                </svg>
              </span>
            </h1>

            <p className="mt-7 max-w-xl text-lg leading-8 text-matcha-900/90">
              Bring patient records, medication changes, allergies, and
              prescriptions together in one{" "}
              <span className="font-bold text-matcha-700">simple, gentle</span>{" "}
              workspace for healthcare teams.
            </p>

            <div className="mt-9 flex flex-wrap items-center gap-x-6 gap-y-4">
              <Link
                to={primaryHref}
                className="group inline-flex h-14 items-center justify-center gap-2 rounded-2xl bg-matcha-600 px-7 text-base font-extrabold text-matcha-50 shadow-leaf transition-all hover:-translate-y-1 hover:bg-matcha-700 focus:outline-none focus-visible:ring-4 focus-visible:ring-matcha-300"
              >
                {primaryLabel}
                <ArrowRight className="h-5 w-5 transition-transform group-hover:translate-x-1" />
              </Link>
              <a
                href="#features"
                className="group inline-flex items-center gap-1.5 text-base font-bold text-matcha-800 transition-colors hover:text-matcha-950 focus:outline-none focus-visible:ring-4 focus-visible:ring-matcha-300 rounded-lg"
              >
                How it works
                <ArrowDown className="h-4 w-4 transition-transform group-hover:translate-y-0.5" />
              </a>
            </div>
          </div>

          {/* RIGHT: 3D model */}
          <div className="relative animate-fade-up [animation-delay:200ms]">
            <div
              aria-hidden
              className="pointer-events-none absolute inset-0 -z-10 flex items-center justify-center"
            >
              <div className="h-[75%] w-[75%] rounded-full bg-gradient-to-br from-matcha-200/80 via-matcha-100 to-matcha-200/70 blur-3xl" />
            </div>
            <Pharmacy3D />
          </div>
        </div>
      </section>

      {/* Features */}
      <section id="features" className="relative">
        <div className="mx-auto max-w-7xl px-5 py-16 sm:px-8 sm:py-20">
          <div className="mx-auto max-w-2xl text-center">
            <p className="inline-flex items-center gap-2 rounded-full bg-matcha-200 px-4 py-1.5 text-xs font-extrabold uppercase tracking-wider text-matcha-900">
              <Leaf className="h-3.5 w-3.5" aria-hidden />
              One connected workflow
            </p>
            <h2 className="mt-5 font-display text-4xl font-black tracking-tight text-matcha-950 sm:text-5xl">
              Everything in <span className="text-matcha-700">one calm place.</span>
            </h2>
          </div>

          <div className="mt-12 grid gap-6 md:grid-cols-3">
            {features.map(({ title, description, icon: Icon, preview }, i) => (
              <article
                key={title}
                className="group flex flex-col rounded-3xl border border-matcha-200 bg-matcha-50 p-7 shadow-soft transition-all duration-300 hover:-translate-y-2 hover:border-matcha-300 hover:shadow-leaf animate-fade-up"
                style={{ animationDelay: `${200 + i * 120}ms` }}
              >
                <span className="inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-matcha-200 text-matcha-800 transition-transform duration-300 group-hover:-rotate-6 group-hover:scale-110">
                  <Icon className="h-6 w-6" aria-hidden />
                </span>
                <h3 className="mt-6 font-display text-xl font-bold text-matcha-950">{title}</h3>
                <p className="mt-2 text-sm leading-6 text-matcha-900/80">{description}</p>
                <div className="mt-auto pt-6">
                  <div className="rounded-2xl bg-matcha-100/70 px-4 py-3">{preview}</div>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      <ComingNextSection />
      <SafetyStrip />
      <UnderTheHood />

      {/* CTA */}
      <section className="mx-auto max-w-7xl px-5 py-16 sm:px-8 sm:py-20">
        <div className="relative overflow-hidden rounded-[2.5rem] bg-gradient-to-br from-matcha-500 via-matcha-600 to-matcha-700 p-10 text-center shadow-leaf sm:p-14">
          <div
            aria-hidden
            className="absolute inset-0 opacity-20 [background-image:radial-gradient(circle_at_20%_30%,white_1.5px,transparent_1.5px),radial-gradient(circle_at_70%_60%,white_1.5px,transparent_1.5px)] [background-size:60px_60px,90px_90px]"
          />
          <div className="relative">
            <Leaf className="mx-auto h-10 w-10 text-matcha-100 animate-float" />
            <h2 className="mt-5 font-display text-3xl font-black text-matcha-50 drop-shadow-sm sm:text-4xl">
              Ready to make medication care feel lighter?
            </h2>
            <p className="mx-auto mt-3 max-w-md text-base font-medium text-matcha-100">
              Create an account and explore the patient workspace.
            </p>
            <div className="mt-7 flex justify-center">
              <Link
                to={primaryHref}
                className="group inline-flex h-14 items-center gap-2 rounded-2xl bg-matcha-50 px-7 text-base font-extrabold text-matcha-800 shadow-xl transition-all hover:-translate-y-1 hover:bg-matcha-100 hover:shadow-2xl focus:outline-none focus-visible:ring-4 focus-visible:ring-matcha-200"
              >
                {primaryLabel}
                <ArrowRight className="h-5 w-5 transition-transform group-hover:translate-x-1" />
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="mx-auto flex max-w-7xl flex-col items-center gap-3 px-5 pb-10 text-xs font-medium text-matcha-800/80 sm:flex-row sm:justify-between sm:px-8">
        <Logo />
        <p className="text-center sm:text-right">
          PharmaSafe supports healthcare workflows and does not replace
          professional clinical judgment.
        </p>
      </footer>
    </main>
  );
}
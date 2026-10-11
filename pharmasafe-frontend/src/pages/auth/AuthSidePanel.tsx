// src/pages/auth/AuthSidePanel.tsx
import { ClipboardList, Heart, Leaf, Users, type LucideIcon } from "lucide-react";
import { Logo } from "../../components/layout/Logo";

const perks: { icon: LucideIcon; title: string; text: string }[] = [
  {
    icon: Users,
    title: "Patient records in one place",
    text: "Details, allergies and prescriptions together.",
  },
  {
    icon: Heart,
    title: "Medication history, on a timeline",
    text: "Every start, stop and dose change at a glance.",
  },
  {
    icon: ClipboardList,
    title: "Prescriptions you review",
    text: "Draft first, confirm when you're happy with it.",
  },
];

export function AuthSidePanel() {
  return (
    <aside className="relative hidden w-1/2 flex-col justify-between overflow-hidden bg-gradient-to-br from-matcha-100 via-matcha-50 to-matcha-200/70 p-12 lg:flex xl:p-16">
      {/* soft atmosphere */}
      <div aria-hidden className="pointer-events-none absolute inset-0">
        <div className="absolute -top-24 -left-24 h-96 w-96 rounded-full bg-matcha-200/80 blur-3xl animate-soft-pulse" />
        <div className="absolute -bottom-32 -right-24 h-[28rem] w-[28rem] rounded-full bg-matcha-300/50 blur-3xl animate-soft-pulse [animation-delay:3s]" />
        <Leaf className="absolute right-14 top-20 h-14 w-14 text-matcha-300 animate-float" />
      </div>

      <div className="relative">
        <Logo />
      </div>

      <div className="relative max-w-lg">
        <p className="inline-flex items-center gap-2 rounded-full border border-matcha-300 bg-matcha-100/90 px-4 py-2 text-xs font-bold uppercase tracking-wider text-matcha-900 shadow-soft backdrop-blur">
          <Leaf className="h-4 w-4" aria-hidden />
          Medication workflow, made calm
        </p>

        <h2 className="mt-6 font-display text-4xl font-black leading-[1.1] tracking-tight text-matcha-950 xl:text-5xl">
          A calmer way to review{" "}
          <span className="relative inline-block">
            <span className="relative z-10 bg-gradient-to-r from-matcha-700 via-matcha-600 to-matcha-800 bg-clip-text text-transparent">
              medication.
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
        </h2>

        <ul className="mt-10 space-y-4">
          {perks.map(({ icon: Icon, title, text }) => (
            <li
              key={title}
              className="flex items-center gap-4 rounded-2xl border border-matcha-200 bg-matcha-50/80 p-4 shadow-soft backdrop-blur"
            >
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-matcha-200 text-matcha-800">
                <Icon className="h-5 w-5" aria-hidden />
              </span>
              <div>
                <p className="text-sm font-extrabold text-matcha-950">{title}</p>
                <p className="text-xs leading-5 text-matcha-900/75">{text}</p>
              </div>
            </li>
          ))}
        </ul>
      </div>

      <p className="relative text-xs font-medium text-matcha-800/80">
        Decision-support tool for healthcare professionals.
      </p>
    </aside>
  );
}
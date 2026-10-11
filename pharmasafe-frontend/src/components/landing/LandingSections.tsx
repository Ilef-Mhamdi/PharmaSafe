// src/components/landing/LandingSections.tsx
import type { ReactNode } from "react";
import { ChevronDown, FlaskConical, Leaf, ShieldCheck } from "lucide-react";
import { ModelViewer, type ModelOptions } from "./ModelViewer";

/* ---------- What's growing next (the two 3D models) ---------- */

const comingNext: {
  url: string;
  label: string;
  title: string;
  text: string;
  options: ModelOptions;
}[] = [
  {
    url: "/models/clipboard/Clipboard.fbx",
    label: "3D model of a clipboard with a pen",
    title: "Prescription reading",
    text: "Upload a prescription, check the extracted fields and fix anything before it's saved.",
    options: {
      size: 3.2,
      pbr: { prefix: "/models/clipboard/Clipboard_", parts: ["Paper", "Pen", "Tablet"] },
    },
  },
  {
    url: "/models/pills/Pills.fbx",
    label: "3D model of assorted pills",
    title: "Medication matching",
    text: "Photograph a medication and see possible matches, never a certain identification.",
    options: {
      size: 2.8,
      hide: ["ground", "floor", "plane", "shadow", "backdrop"],
      useMaps: false,
      palette: ["#F4C95D", "#FFFFFF", "#EE8B7A", "#7CC6A0", "#8EC5F2", "#F7E3D0"],
    },
  },
];

export function ComingNextSection() {
  return (
    <section id="coming-next" className="relative bg-matcha-100/60 backdrop-blur">
      <div className="mx-auto max-w-7xl px-5 py-16 sm:px-8 sm:py-20">
        <div className="mx-auto max-w-2xl text-center">
          <p className="inline-flex items-center gap-2 rounded-full bg-matcha-200 px-4 py-1.5 text-xs font-extrabold uppercase tracking-wider text-matcha-900">
            <Leaf className="h-3.5 w-3.5" aria-hidden />
            Growing next
          </p>
          <h2 className="mt-5 font-display text-4xl font-black tracking-tight text-matcha-950 sm:text-5xl">
            Gentle AI helpers, <span className="text-matcha-700">always reviewed.</span>
          </h2>
          <p className="mt-4 text-lg leading-8 text-matcha-900/80">
            Every AI step ends with a pharmacist's review.
          </p>
        </div>

        <div className="mt-12 grid gap-6 md:grid-cols-2">
          {comingNext.map((item) => (
            <article
              key={item.title}
              className="overflow-hidden rounded-3xl border border-matcha-200 bg-matcha-50/90 shadow-soft"
            >
              <div className="bg-gradient-to-br from-matcha-100 via-matcha-50 to-matcha-200/70">
                <ModelViewer
                  url={item.url}
                  label={item.label}
                  options={item.options}
                  className="h-64 sm:h-72"
                />
              </div>
              <div className="p-6">
                <div className="flex items-center justify-between gap-3">
                  <h3 className="font-display text-xl font-bold text-matcha-950">{item.title}</h3>
                  <span className="inline-flex shrink-0 items-center rounded-full bg-matcha-100 px-2.5 py-1 text-[11px] font-extrabold uppercase tracking-wide text-matcha-800 ring-1 ring-matcha-300">
                    Coming soon
                  </span>
                </div>
                <p className="mt-2 text-sm leading-6 text-matcha-900/80">{item.text}</p>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ---------- Safety strip ---------- */

export function SafetyStrip() {
  const pills = ["Doesn't prescribe", "Doesn't diagnose", "Pharmacist decides"];
  return (
    <section className="mx-auto max-w-7xl px-5 py-14 sm:px-8">
      <div className="flex flex-col items-center gap-5 rounded-[2rem] border border-matcha-300 bg-matcha-100/80 p-6 text-center shadow-soft md:flex-row md:justify-between md:p-8 md:text-left">
        <div className="flex flex-col items-center gap-4 md:flex-row">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-matcha-600 text-matcha-50">
            <ShieldCheck className="h-6 w-6" aria-hidden />
          </span>
          <div>
            <h2 className="font-display text-xl font-extrabold text-matcha-950 sm:text-2xl">
              Decision support, never decision making.
            </h2>
            <p className="mt-1 text-sm text-matcha-900/80">
              A qualified healthcare professional always has the final word.
            </p>
          </div>
        </div>
        <ul className="flex flex-wrap justify-center gap-2">
          {pills.map((p) => (
            <li
              key={p}
              className="rounded-full bg-matcha-50 px-4 py-2 text-xs font-bold text-matcha-900 ring-1 ring-matcha-300"
            >
              {p}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

/* ---------- Under the hood (collapsed by default) ---------- */

const aiComponents = [
  "Computer vision",
  "OCR & vision-language",
  "NLP extraction",
  "Knowledge graph",
  "Vector search",
  "Evidence-grounded RAG",
];
const sources = [
  "RxNorm",
  "DailyMed",
  "openFDA / FAERS",
  "Synthea (synthetic patients)",
  "NLM C3PI pill images",
];
const tech = [
  { name: "React" },
  { name: "TypeScript" },
  { name: "Tailwind CSS" },
  { name: "FastAPI" },
  { name: "PostgreSQL" },
  { name: "pgvector", planned: true },
  { name: "Neo4j", planned: true },
  { name: "PyTorch", planned: true },
];
const questions = [
  "Can multimodal AI extract medication details from images accurately?",
  "Does RxNorm normalization improve medication reconciliation?",
  "Does a knowledge graph plus vector search beat vector search alone?",
  "Can AI flag potential discrepancies with useful precision and recall?",
  "Does evidence-grounded RAG reduce unsupported answers?",
];

function Chip({ children, soft }: { children: ReactNode; soft?: boolean }) {
  return (
    <li
      className={`rounded-full px-3 py-1.5 text-xs font-bold ${
        soft
          ? "bg-matcha-100 text-matcha-700 ring-1 ring-matcha-200"
          : "bg-matcha-200/80 text-matcha-900"
      }`}
    >
      {children}
    </li>
  );
}

function HoodBlock({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="rounded-2xl border border-matcha-200 bg-matcha-100/50 p-5">
      <h3 className="font-display text-sm font-extrabold uppercase tracking-wide text-matcha-800">{title}</h3>
      <div className="mt-3">{children}</div>
    </div>
  );
}

export function UnderTheHood() {
  return (
    <section id="under-the-hood" className="mx-auto max-w-7xl px-5 pb-6 sm:px-8">
      <details className="group rounded-[2rem] border border-matcha-200 bg-matcha-50/90 shadow-soft">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-4 rounded-[2rem] p-6 focus:outline-none focus-visible:ring-4 focus-visible:ring-matcha-300 sm:p-7 [&::-webkit-details-marker]:hidden">
          <div className="flex items-center gap-4">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-matcha-200 text-matcha-800">
              <FlaskConical className="h-5 w-5" aria-hidden />
            </span>
            <div>
              <h2 className="font-display text-lg font-extrabold text-matcha-950 sm:text-xl">Under the hood</h2>
              <p className="text-sm text-matcha-900/80">
                AI components, data sources, research questions and technology.
              </p>
            </div>
          </div>
          <ChevronDown
            className="h-5 w-5 shrink-0 text-matcha-700 transition-transform duration-300 group-open:rotate-180"
            aria-hidden
          />
        </summary>

        <div className="grid gap-4 px-6 pb-7 sm:px-7 md:grid-cols-2">
          <HoodBlock title="AI components (in development)">
            <ul className="flex flex-wrap gap-2">
              {aiComponents.map((c) => (
                <Chip key={c}>{c}</Chip>
              ))}
            </ul>
            <p className="mt-3 text-xs leading-5 text-matcha-900/70">
              Rules, model predictions, retrieved evidence and LLM explanations are kept separate so every flag can
              be traced to its source.
            </p>
          </HoodBlock>

          <HoodBlock title="Data sources">
            <ul className="flex flex-wrap gap-2">
              {sources.map((s) => (
                <Chip key={s}>{s}</Chip>
              ))}
            </ul>
            <p className="mt-3 text-xs leading-5 text-matcha-900/70">
              Public and synthetic data only. Every record keeps its source.
            </p>
          </HoodBlock>

          <HoodBlock title="Research questions">
            <ol className="space-y-2">
              {questions.map((q, i) => (
                <li key={q} className="flex gap-2.5 text-sm leading-5 text-matcha-950">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-matcha-200 text-[11px] font-black text-matcha-900">
                    {i + 1}
                  </span>
                  {q}
                </li>
              ))}
            </ol>
            <p className="mt-3 text-xs leading-5 text-matcha-900/70">
              Results are reported only once measured.
            </p>
          </HoodBlock>

          <HoodBlock title="Technology">
            <ul className="flex flex-wrap gap-2">
              {tech.map((t) => (
                <Chip key={t.name} soft={t.planned}>
                  {t.name}
                  {t.planned && " (planned)"}
                </Chip>
              ))}
            </ul>
          </HoodBlock>
        </div>
      </details>
    </section>
  );
}
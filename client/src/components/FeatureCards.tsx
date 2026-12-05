import type { ReactNode } from "react";
import { FileTextIcon, LayersIcon, QuoteIcon } from "./Icons";

interface FeatureItem {
  title: string;
  description: string;
  icon: ReactNode;
}

const FEATURES: FeatureItem[] = [
  {
    title: "Requirement Classification",
    description:
      "Separates explicit client commitments from ambiguous wishes and unstated scope gaps.",
    icon: <LayersIcon className="h-5 w-5 text-indigo-600" />,
  },
  {
    title: "Evidence-Based Analysis",
    description:
      "Links every finding and follow-up question directly back to exact quotes from the client's message.",
    icon: <QuoteIcon className="h-5 w-5 text-indigo-600" />,
  },
  {
    title: "Clear Project Briefs",
    description:
      "Organizes confirmed scope, open questions, and assumptions into a client-ready project plan.",
    icon: <FileTextIcon className="h-5 w-5 text-indigo-600" />,
  },
];

export function FeatureCards() {
  return (
    <section id="features" aria-labelledby="features-heading" className="scroll-mt-24">
      <div className="mb-4">
        <h2
          id="features-heading"
          className="text-sm font-semibold uppercase tracking-wider text-slate-500"
        >
          How BriefReady Works
        </h2>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        {FEATURES.map((feature) => (
          <article
            key={feature.title}
            className="rounded-2xl border border-slate-200 bg-white p-5 transition hover:border-slate-300"
          >
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-indigo-100 bg-indigo-50">
              {feature.icon}
            </div>
            <h3 className="mt-4 text-base font-semibold text-slate-900">
              {feature.title}
            </h3>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
              {feature.description}
            </p>
          </article>
        ))}
      </div>
    </section>
  );
}

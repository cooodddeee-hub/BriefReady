import type { ReactNode } from "react";
import {
  DownloadIcon,
  FileTextIcon,
  HelpCircleIcon,
  QuoteIcon,
} from "./Icons";

interface FeatureItem {
  title: string;
  description: string;
  accentClass: string;
  icon: ReactNode;
}

const FEATURES: FeatureItem[] = [
  {
    title: "Evidence-Based Analysis",
    description:
      "Separates confirmed scope, ambiguous wishes, and missing gaps anchored to exact client quotes.",
    accentClass: "border-[#7657F6]/35 bg-[#7657F6]/15 text-[#B9A7FF]",
    icon: <QuoteIcon className="h-5 w-5" />,
  },
  {
    title: "Clarification Questions",
    description:
      "Turns every unclear commitment or unstated dependency into prioritized discovery questions.",
    accentClass: "border-[#27C6D9]/35 bg-[#27C6D9]/15 text-[#7AE8F5]",
    icon: <HelpCircleIcon className="h-5 w-5" />,
  },
  {
    title: "Editable Project Briefs",
    description:
      "Organizes goals, deliverables, milestones, scope bounds, and open decisions into an editable brief.",
    accentClass: "border-emerald-400/30 bg-emerald-500/12 text-emerald-300",
    icon: <FileTextIcon className="h-5 w-5" />,
  },
  {
    title: "PDF & DOCX Exports",
    description:
      "Exports clean client-ready PDF and Word documents alongside one-click plain-text copy.",
    accentClass: "border-amber-400/30 bg-amber-500/12 text-amber-200",
    icon: <DownloadIcon className="h-5 w-5" />,
  },
];

export function FeatureCards() {
  return (
    <section id="features" aria-labelledby="features-heading" className="scroll-mt-24">
      <div className="mb-5 flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <span className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#27C6D9]">
            Platform Capabilities
          </span>
          <h2
            id="features-heading"
            className="mt-1 text-lg font-semibold tracking-tight text-[#F5F7FF]"
          >
            How BriefReady Works
          </h2>
        </div>
        <p className="text-xs text-[#A6B1C9]">
          Every claim traces back to the original client message or flags review.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {FEATURES.map((feature) => (
          <article
            key={feature.title}
            className="brief-card-3d brief-surface rounded-2xl p-5"
          >
            <div
              className={`flex h-10 w-10 items-center justify-center rounded-xl border ${feature.accentClass}`}
            >
              {feature.icon}
            </div>
            <h3 className="mt-4 text-base font-semibold text-[#F5F7FF]">
              {feature.title}
            </h3>
            <p className="mt-1.5 text-sm leading-relaxed text-[#A6B1C9]">
              {feature.description}
            </p>
          </article>
        ))}
      </div>
    </section>
  );
}

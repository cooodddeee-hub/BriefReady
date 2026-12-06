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
    accentClass: "border-[#D66A3A]/35 bg-[#D66A3A]/15 text-[#A54827]",
    icon: <QuoteIcon className="h-5 w-5" />,
  },
  {
    title: "Clarification Questions",
    description:
      "Turns every unclear commitment or unstated dependency into prioritized discovery questions.",
    accentClass: "border-[#B8C5A2]/35 bg-[#B8C5A2]/15 text-[#A54827]",
    icon: <HelpCircleIcon className="h-5 w-5" />,
  },
  {
    title: "Editable Project Briefs",
    description:
      "Organizes goals, deliverables, milestones, scope bounds, and open decisions into an editable brief.",
    accentClass: "border-[#A9B996] bg-[#E5EBDD] text-[#53664A]",
    icon: <FileTextIcon className="h-5 w-5" />,
  },
  {
    title: "PDF & DOCX Exports",
    description:
      "Exports clean client-ready PDF and Word documents alongside one-click plain-text copy.",
    accentClass: "border-[#D99B78] bg-[#F5E5D9] text-[#77391F]",
    icon: <DownloadIcon className="h-5 w-5" />,
  },
];

export function FeatureCards() {
  return (
    <section id="features" aria-labelledby="features-heading" className="scroll-mt-24">
      <div className="mb-5 flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <span className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#53664A]">
            Platform Capabilities
          </span>
          <h2
            id="features-heading"
            className="mt-1 text-lg font-semibold tracking-tight text-[#22251F]"
          >
            How BriefReady Works
          </h2>
        </div>
        <p className="text-xs text-[#53594F]">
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
            <h3 className="mt-4 text-base font-semibold text-[#22251F]">
              {feature.title}
            </h3>
            <p className="mt-1.5 text-sm leading-relaxed text-[#53594F]">
              {feature.description}
            </p>
          </article>
        ))}
      </div>
    </section>
  );
}

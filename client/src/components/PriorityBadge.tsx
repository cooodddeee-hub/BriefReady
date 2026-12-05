import type {
  RequirementPriority,
} from "@briefready/shared";

const PRIORITY_STYLES: Record<RequirementPriority, string> = {
  high: "border-rose-400/35 bg-rose-500/15 text-rose-200",
  medium: "border-amber-400/35 bg-amber-500/15 text-amber-200",
  low: "border-white/15 bg-white/8 text-[#A6B1C9]",
};

export function PriorityBadge({
  priority,
}: {
  priority: RequirementPriority;
}) {
  const label = priority.charAt(0).toUpperCase() + priority.slice(1);
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${PRIORITY_STYLES[priority]}`}
    >
      {label} priority
    </span>
  );
}

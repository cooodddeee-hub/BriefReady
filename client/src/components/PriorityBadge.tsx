import type {
  RequirementPriority,
} from "@briefready/shared";

const PRIORITY_STYLES: Record<RequirementPriority, string> = {
  high: "border-rose-200 bg-rose-50 text-rose-700",
  medium: "border-amber-200 bg-amber-50 text-amber-800",
  low: "border-slate-200 bg-slate-100 text-slate-700",
};

export function PriorityBadge({
  priority,
}: {
  priority: RequirementPriority;
}) {
  const label = priority.charAt(0).toUpperCase() + priority.slice(1);
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium ${PRIORITY_STYLES[priority]}`}
    >
      {label} priority
    </span>
  );
}

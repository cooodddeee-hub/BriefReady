import type {
  RequirementPriority,
} from "@briefready/shared";

const PRIORITY_STYLES: Record<RequirementPriority, string> = {
  high: "border-[#CB8B7C] bg-[#F3DFD7] text-[#8F3D35]",
  medium: "border-[#D99B78] bg-[#F5E5D9] text-[#77391F]",
  low: "border-[#D5CFC1] bg-[#F3EFE6] text-[#53594F]",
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

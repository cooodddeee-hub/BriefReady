interface PaperLoadingProps {
  title: string;
  detail?: string;
  className?: string;
}

export function PaperLoading({
  title,
  detail,
  className = "",
}: PaperLoadingProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      className={`br-operation-card ${className}`.trim()}
    >
      <span className="br-paper-stack" aria-hidden="true">
        <span className="br-paper-sheet br-paper-sheet-back" />
        <span className="br-paper-sheet br-paper-sheet-middle" />
        <span className="br-paper-sheet br-paper-sheet-front">
          <span />
          <span />
          <span />
        </span>
      </span>
      <span className="min-w-0">
        <span className="block">{title}</span>
        {detail && <span className="mt-0.5 block text-sm text-[#4C5148]">{detail}</span>}
      </span>
    </div>
  );
}

import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  ClipboardListIcon,
  FileTextIcon,
  LayersIcon,
  MenuIcon,
  SparklesIcon,
  XIcon,
} from "./Icons";

export type ApiHealthState = "idle" | "checking" | "online" | "offline";
export type NavSectionId = "workspace" | "analysis" | "readiness" | "features";

interface NavItem {
  id: NavSectionId;
  label: string;
  href: string;
  icon: (props: { className?: string }) => ReactNode;
}

const NAV_ITEMS: NavItem[] = [
  { id: "workspace", label: "Request", href: "#workspace", icon: (props) => <SparklesIcon {...props} /> },
  { id: "analysis", label: "Findings", href: "#analysis", icon: (props) => <ClipboardListIcon {...props} /> },
  { id: "readiness", label: "Readiness", href: "#project-readiness", icon: (props) => <ClipboardListIcon {...props} /> },
  { id: "features", label: "How it works", href: "#features", icon: (props) => <LayersIcon {...props} /> },
];

interface AppShellProps {
  activeSection: NavSectionId;
  onSelectSection: (section: NavSectionId) => void;
  apiHealth: ApiHealthState;
  onCheckApiHealth: () => void;
  children: ReactNode;
}

function BrandMark() {
  return (
    <div className="flex min-w-0 items-center gap-2.5">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#D5CFC1] bg-[#FFFCF5] text-[#A54827] shadow-[0_3px_0_#E6DFD3]">
        <FileTextIcon className="h-5 w-5" />
      </span>
      <span className="flex min-w-0 flex-col leading-tight">
        <span className="font-semibold tracking-tight text-[#22251F]">BriefReady</span>
        <span className="hidden text-xs text-[#53594F] sm:block">Project Brief Studio</span>
      </span>
    </div>
  );
}

function ApiStatusBadge({
  status,
  onClick,
}: {
  status: ApiHealthState;
  onClick: () => void;
}) {
  const config: Record<ApiHealthState, { label: string; state: string }> = {
    idle: { label: "Check API", state: "idle" },
    checking: { label: "Checking…", state: "checking" },
    online: { label: "API connected", state: "online" },
    offline: { label: "API unavailable", state: "offline" },
  };
  const current = config[status];

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`${current.label}. Check backend health`}
      title="Check backend /api/health status"
      data-state={current.state}
      className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full border border-[#D5CFC1] bg-[#FFFCF5] px-3 text-xs font-medium text-[#4C5148] shadow-sm transition-colors hover:border-[#A54827]/50 hover:text-[#22251F] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A54827]"
    >
      <span
        aria-hidden="true"
        className={`h-2.5 w-2.5 rounded-full ${status === "online" ? "bg-[#53664A]" : status === "offline" ? "bg-[#8F3D35]" : status === "checking" ? "bg-[#A54827]" : "bg-[#8C9086]"}`}
      />
      <span className="hidden min-[390px]:inline">{current.label}</span>
      <span className="min-[390px]:hidden">API</span>
    </button>
  );
}

export function AppShell({
  activeSection,
  onSelectSection,
  apiHealth,
  onCheckApiHealth,
  children,
}: AppShellProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const menuRef = useRef<HTMLElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const closeRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    closeRef.current?.focus();

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setMobileMenuOpen(false);
        return;
      }
      if (event.key !== "Tab" || !menuRef.current) return;
      const focusable = Array.from(
        menuRef.current.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled])',
        ),
      );
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      if (mobileMenuOpen) triggerRef.current?.focus();
    };
  }, [mobileMenuOpen]);

  function handleNavClick(id: NavSectionId) {
    onSelectSection(id);
    setMobileMenuOpen(false);
  }

  const navigation = (mobile = false) => (
    <nav
      aria-label={mobile ? "Mobile navigation" : "Main navigation"}
      className={mobile ? "flex flex-col gap-1" : "hidden items-center gap-1 md:flex"}
    >
      {NAV_ITEMS.map((item, index) => (
        <a
          key={item.id}
          href={item.href}
          aria-current={activeSection === item.id ? "location" : undefined}
          onClick={() => handleNavClick(item.id)}
          className={`inline-flex min-h-11 items-center gap-2 rounded-full px-3.5 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A54827] ${
            activeSection === item.id
              ? "bg-[#22251F] text-[#FFFCF5] shadow-sm"
              : "text-[#4C5148] hover:bg-[#E8E2D6] hover:text-[#22251F]"
          } ${mobile ? "w-full rounded-xl px-3" : ""}`}
        >
          {mobile && <span className="text-xs text-[#A54827]">0{index + 1}</span>}
          <span>{item.label}</span>
          {mobile && item.icon({ className: "ml-auto h-4 w-4 text-[#53594F]" })}
        </a>
      ))}
    </nav>
  );

  return (
    <div className="min-h-screen overflow-x-clip bg-[#F3EFE6] text-[#22251F]">
      <header className="sticky top-0 z-30 border-b border-[#D5CFC1] bg-[#F3EFE6]/95 shadow-[0_5px_20px_-20px_rgba(34,37,31,0.6)] backdrop-blur-sm">
        <div className="mx-auto flex h-[4.5rem] max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button
              ref={triggerRef}
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#D5CFC1] bg-[#FFFCF5] text-[#22251F] shadow-sm transition hover:border-[#A54827]/45 hover:text-[#A54827] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A54827] md:hidden"
              aria-label="Open navigation menu"
              aria-expanded={mobileMenuOpen}
            >
              <MenuIcon className="h-5 w-5" />
            </button>
            <BrandMark />
          </div>

          {navigation()}

          <ApiStatusBadge status={apiHealth} onClick={onCheckApiHealth} />
        </div>
      </header>

      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 md:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="BriefReady navigation"
        >
          <button
            type="button"
            aria-label="Close navigation menu"
            className="absolute inset-0 h-full w-full cursor-default bg-[#22251F]/35"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside
            ref={menuRef}
            className="relative z-10 min-h-full w-[min(21rem,88vw)] border-r border-[#D5CFC1] bg-[#F3EFE6] p-5 shadow-[12px_0_32px_-20px_rgba(34,37,31,0.45)]"
          >
            <div className="mb-8 flex items-center justify-between gap-3">
              <BrandMark />
              <button
                ref={closeRef}
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-[#D5CFC1] bg-[#FFFCF5] text-[#22251F] hover:text-[#A54827] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A54827]"
                aria-label="Close navigation menu"
              >
                <XIcon className="h-5 w-5" />
              </button>
            </div>
            {navigation(true)}
            <div className="mt-8 border-t border-[#D5CFC1] pt-4 text-xs leading-relaxed text-[#53594F]">
              <p className="font-semibold text-[#22251F]">BriefReady</p>
              <p className="mt-1">Turn unclear requests into clear project plans.</p>
            </div>
          </aside>
        </div>
      )}

      <main className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8 lg:py-10">
        {children}
      </main>
    </div>
  );
}

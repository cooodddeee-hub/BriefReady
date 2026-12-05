import { useEffect, useState, type ReactNode } from "react";
import {
  ClipboardListIcon,
  FileTextIcon,
  LayersIcon,
  MenuIcon,
  SparklesIcon,
  XIcon,
} from "./Icons";

export type ApiHealthState = "idle" | "checking" | "online" | "offline";

export type NavSectionId = "workspace" | "analysis" | "features";

interface NavItem {
  id: NavSectionId;
  label: string;
  href: string;
  icon: (props: { className?: string }) => ReactNode;
}

const NAV_ITEMS: NavItem[] = [
  {
    id: "workspace",
    label: "Request Workspace",
    href: "#workspace",
    icon: (props) => <SparklesIcon {...props} />,
  },
  {
    id: "analysis",
    label: "Analysis Output",
    href: "#analysis",
    icon: (props) => <ClipboardListIcon {...props} />,
  },
  {
    id: "features",
    label: "How It Works",
    href: "#features",
    icon: (props) => <LayersIcon {...props} />,
  },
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
    <div className="flex items-center gap-3">
      <div className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/20 bg-gradient-to-br from-[#7657F6] via-[#5949DB] to-[#27C6D9] text-[#F5F7FF] shadow-md shadow-[#7657F6]/30">
        <FileTextIcon className="h-4 w-4" />
      </div>
      <div className="flex flex-col">
        <span className="text-sm font-semibold tracking-tight text-[#F5F7FF]">
          BriefReady
        </span>
        <span className="text-[11px] font-medium text-[#A6B1C9]">
          Project Brief Studio
        </span>
      </div>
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
  const config: Record<
    ApiHealthState,
    { label: string; dotClass: string; badgeClass: string }
  > = {
    idle: {
      label: "API Ready Check",
      dotClass: "bg-[#A6B1C9]",
      badgeClass:
        "border-white/15 bg-[#151F38]/80 text-[#A6B1C9] hover:border-white/25 hover:text-[#F5F7FF]",
    },
    checking: {
      label: "Checking API...",
      dotClass: "bg-[#27C6D9] animate-pulse",
      badgeClass:
        "border-[#7657F6]/40 bg-[#7657F6]/15 text-[#E1DCFF]",
    },
    online: {
      label: "API Connected",
      dotClass: "bg-emerald-400",
      badgeClass:
        "border-emerald-400/35 bg-emerald-500/12 text-emerald-200 hover:bg-emerald-500/20",
    },
    offline: {
      label: "API Unreachable",
      dotClass: "bg-amber-400",
      badgeClass:
        "border-amber-400/35 bg-amber-500/12 text-amber-200 hover:bg-amber-500/20",
    },
  };

  const current = config[status];

  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#27C6D9] cursor-pointer ${current.badgeClass}`}
      title="Check backend /api/health status"
    >
      <span className={`h-2 w-2 rounded-full ${current.dotClass}`} />
      <span>{current.label}</span>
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

  useEffect(() => {
    if (!mobileMenuOpen) {
      return;
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setMobileMenuOpen(false);
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [mobileMenuOpen]);

  function handleNavClick(id: NavSectionId) {
    onSelectSection(id);
    setMobileMenuOpen(false);
  }

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between p-4">
      <div>
        <div className="px-2 py-2">
          <BrandMark />
        </div>

        <div className="mt-6">
          <p className="px-3 text-[11px] font-semibold uppercase tracking-[0.16em] text-[#A6B1C9]/75">
            Workspace
          </p>
          <nav className="mt-2.5 space-y-1" aria-label="Main navigation">
            {NAV_ITEMS.map((item) => {
              const isActive = activeSection === item.id;
              return (
                <a
                  key={item.id}
                  href={item.href}
                  onClick={() => handleNavClick(item.id)}
                  className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
                    isActive
                      ? "border border-[#7657F6]/35 bg-[#7657F6]/15 text-[#F5F7FF] shadow-xs"
                      : "border border-transparent text-[#A6B1C9] hover:bg-white/6 hover:text-[#F5F7FF]"
                  }`}
                >
                  {item.icon({
                    className: `h-4 w-4 shrink-0 ${
                      isActive ? "text-[#27C6D9]" : "text-[#A6B1C9]/75"
                    }`,
                  })}
                  <span>{item.label}</span>
                </a>
              );
            })}
          </nav>
        </div>
      </div>

      <div className="rounded-xl border border-white/10 bg-[#151F38]/70 p-3.5">
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs font-semibold text-[#F5F7FF]">BriefReady</p>
          <span className="rounded-full border border-[#7657F6]/35 bg-[#7657F6]/15 px-2 py-0.5 text-[10px] font-medium text-[#D8CFFF]">
            Team S8UL
          </span>
        </div>
        <p className="mt-1.5 text-xs leading-relaxed text-[#A6B1C9]">
          Turn Unclear Requests Into Clear Project Plans.
        </p>
        <p className="mt-2 border-t border-white/10 pt-2 text-[11px] font-medium text-[#27C6D9]/90">
          CodeAstra India 2026
        </p>
      </div>
    </div>
  );

  return (
    <div className="relative min-h-screen overflow-x-clip bg-[#0B1020] text-[#F5F7FF] flex">
      {/* Ambient Non-Blocking Background Glow & Subtle Grid */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
      >
        <div className="brief-grid-bg absolute inset-0 opacity-60" />
        <div
          className="absolute -top-44 left-1/3 h-[34rem] w-[34rem] rounded-full blur-[140px]"
          style={{
            background:
              "radial-gradient(circle, rgba(118, 87, 246, 0.22) 0%, transparent 72%)",
          }}
        />
        <div
          className="absolute top-1/3 -right-32 h-[28rem] w-[28rem] rounded-full blur-[140px]"
          style={{
            background:
              "radial-gradient(circle, rgba(39, 198, 217, 0.14) 0%, transparent 72%)",
          }}
        />
      </div>

      {/* Desktop Sidebar */}
      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-20 lg:flex lg:w-64 lg:flex-col border-r border-white/10 bg-[#111A30]/95 backdrop-blur-xl">
        {sidebarContent}
      </aside>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Mobile navigation menu"
        >
          <div
            className="fixed inset-0 bg-[#050814]/75 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="fixed inset-y-0 left-0 z-50 w-72 border-r border-white/12 bg-[#111A30] shadow-2xl">
            <div className="flex items-center justify-end px-4 pt-3">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#A6B1C9] hover:bg-white/10 hover:text-[#F5F7FF] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#27C6D9] cursor-pointer"
                aria-label="Close navigation menu"
              >
                <XIcon className="h-5 w-5" />
              </button>
            </div>
            <div className="h-[calc(100%-3rem)]">{sidebarContent}</div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="relative z-10 flex flex-1 flex-col lg:pl-64 min-w-0">
        <header className="sticky top-0 z-10 border-b border-white/10 bg-[#0B1020]/85 backdrop-blur-xl">
          <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-white/15 bg-[#151F38] text-[#A6B1C9] hover:border-white/25 hover:text-[#F5F7FF] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#27C6D9] lg:hidden cursor-pointer"
                aria-label="Open navigation menu"
              >
                <MenuIcon className="h-5 w-5" />
              </button>

              <div className="lg:hidden">
                <BrandMark />
              </div>

              <div className="hidden lg:flex lg:items-center lg:gap-2">
                <span className="text-sm font-semibold text-[#F5F7FF]">
                  BriefReady
                </span>
                <span className="text-white/25">/</span>
                <span className="text-sm text-[#A6B1C9]">
                  Project Brief Studio
                </span>
              </div>
            </div>

            <nav
              className="hidden md:flex items-center gap-1"
              aria-label="Header navigation"
            >
              {NAV_ITEMS.map((item) => (
                <a
                  key={item.id}
                  href={item.href}
                  onClick={() => onSelectSection(item.id)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                    activeSection === item.id
                      ? "bg-[#7657F6]/20 text-[#F5F7FF] ring-1 ring-[#7657F6]/35"
                      : "text-[#A6B1C9] hover:bg-white/6 hover:text-[#F5F7FF]"
                  }`}
                >
                  {item.label}
                </a>
              ))}
            </nav>

            <div className="flex items-center gap-3">
              <ApiStatusBadge status={apiHealth} onClick={onCheckApiHealth} />
            </div>
          </div>
        </header>

        <main className="flex-1">
          <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8 lg:py-10">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}

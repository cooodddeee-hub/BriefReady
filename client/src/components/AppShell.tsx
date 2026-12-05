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
    <div className="flex items-center gap-2.5">
      <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-white shadow-xs">
        <FileTextIcon className="h-4 w-4" />
      </div>
      <div className="flex flex-col">
        <span className="text-sm font-semibold tracking-tight text-slate-900">
          BriefReady
        </span>
        <span className="text-[11px] font-medium text-slate-500">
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
      dotClass: "bg-slate-400",
      badgeClass:
        "border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100",
    },
    checking: {
      label: "Checking API...",
      dotClass: "bg-indigo-500 animate-pulse",
      badgeClass: "border-indigo-200 bg-indigo-50 text-indigo-700",
    },
    online: {
      label: "API Connected",
      dotClass: "bg-emerald-500",
      badgeClass:
        "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100",
    },
    offline: {
      label: "API Unreachable",
      dotClass: "bg-amber-500",
      badgeClass:
        "border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100",
    },
  };

  const current = config[status];

  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 cursor-pointer ${current.badgeClass}`}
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
          <p className="px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Workspace
          </p>
          <nav className="mt-2 space-y-1" aria-label="Main navigation">
            {NAV_ITEMS.map((item) => {
              const isActive = activeSection === item.id;
              return (
                <a
                  key={item.id}
                  href={item.href}
                  onClick={() => handleNavClick(item.id)}
                  className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition ${
                    isActive
                      ? "bg-indigo-50 text-indigo-700"
                      : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                  }`}
                >
                  {item.icon({
                    className: `h-4 w-4 shrink-0 ${
                      isActive ? "text-indigo-600" : "text-slate-400"
                    }`,
                  })}
                  <span>{item.label}</span>
                </a>
              );
            })}
          </nav>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
        <p className="text-xs font-semibold text-slate-800">BriefReady</p>
        <p className="mt-1 text-xs leading-relaxed text-slate-500">
          Turn Unclear Requests Into Clear Project Plans.
        </p>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-20 lg:flex lg:w-64 lg:flex-col border-r border-slate-200 bg-white">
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
            className="fixed inset-0 bg-slate-900/30 backdrop-blur-[1px]"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="fixed inset-y-0 left-0 z-50 w-72 border-r border-slate-200 bg-white shadow-xl">
            <div className="flex items-center justify-end px-4 pt-3">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 cursor-pointer"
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
      <div className="flex flex-1 flex-col lg:pl-64 min-w-0">
        <header className="sticky top-0 z-10 border-b border-slate-200 bg-white/95 backdrop-blur">
          <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 lg:hidden cursor-pointer"
                aria-label="Open navigation menu"
              >
                <MenuIcon className="h-5 w-5" />
              </button>

              <div className="lg:hidden">
                <BrandMark />
              </div>

              <div className="hidden lg:flex lg:items-center lg:gap-2">
                <span className="text-sm font-semibold text-slate-900">
                  BriefReady
                </span>
                <span className="text-slate-300">/</span>
                <span className="text-sm text-slate-500">
                  Client Request Analyzer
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
                  className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition ${
                    activeSection === item.id
                      ? "bg-slate-100 text-slate-900"
                      : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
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

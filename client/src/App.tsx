import { useEffect, useState, type ComponentType, type MouseEvent } from "react";
import { LiveWorkspace } from "./components/LiveWorkspace";
import { LandingPage } from "./components/LandingPage";
import { GuidedDemoPage } from "./components/GuidedDemoPage";
import {
  navigateTo,
  routeFromPathname,
  subscribeToPathChanges,
  type AppRoute,
} from "./lib/router";

export { isAnalysisStale, StaleAnalysisNotice } from "./components/LiveWorkspace";

const ROUTE_LINKS = [
  { path: "/" as const, label: "Home" },
  { path: "/demo" as const, label: "Guided Demo" },
  { path: "/workspace" as const, label: "Live Workspace" },
];

function RouteNavigation({ currentRoute }: { currentRoute: AppRoute }) {
  function handleClick(event: MouseEvent<HTMLAnchorElement>, path: "/" | "/demo" | "/workspace") {
    if (
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    ) {
      return;
    }

    event.preventDefault();
    navigateTo(path);
  }

  return (
    <nav aria-label="Main navigation" className="flex flex-wrap gap-3 border-b border-[#D5CFC1] bg-[#F3EFE6] px-4 py-3 sm:px-6">
      {ROUTE_LINKS.map(({ path, label }) => (
        <a
          key={path}
          href={path}
          aria-current={currentRoute === path ? "page" : undefined}
          onClick={(event) => handleClick(event, path)}
          className="inline-flex min-h-10 items-center rounded-lg px-3 text-sm font-medium text-[#22251F] underline decoration-[#A54827]/50 underline-offset-4 hover:text-[#A54827] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A54827]"
        >
          {label}
        </a>
      ))}
    </nav>
  );
}

interface RoutePageProps {
  pathname: string;
  /** Injectable for route-isolation tests; production always uses LiveWorkspace. */
  LiveWorkspaceComponent?: ComponentType;
}

export function RoutePage({
  pathname,
  LiveWorkspaceComponent = LiveWorkspace,
}: RoutePageProps) {
  const route = routeFromPathname(pathname);

  if (route === "/") {
    return <LandingPage />;
  }

  if (route === "/demo") {
    return <GuidedDemoPage />;
  }

  if (route === "/workspace") {
    return (
      <>
        <RouteNavigation currentRoute={route} />
        <LiveWorkspaceComponent />
      </>
    );
  }

  const page = {
    title: "Page not found",
    description: "This BriefReady route does not exist.",
  };

  return (
    <div className="min-h-screen bg-[#F3EFE6] text-[#22251F]">
      <RouteNavigation currentRoute={route} />
      <main className="mx-auto max-w-4xl px-5 py-16 sm:px-8">
        <h1 className="br-editorial-heading text-3xl sm:text-4xl">{page.title}</h1>
        <p className="mt-4 max-w-2xl text-base leading-relaxed text-[#4C5148]">{page.description}</p>
        {route === "not-found" && (
          <a className="mt-6 inline-flex min-h-11 items-center rounded-lg bg-[#A54827] px-4 font-medium text-white hover:bg-[#873B21] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A54827]" href="/">
            Return home
          </a>
        )}
      </main>
    </div>
  );
}

export function App() {
  const [pathname, setPathname] = useState(() =>
    typeof window === "undefined" ? "/" : window.location.pathname,
  );

  useEffect(() => {
    const updatePath = () => setPathname(window.location.pathname);
    return subscribeToPathChanges(updatePath);
  }, []);

  return <RoutePage pathname={pathname} />;
}

export default App;

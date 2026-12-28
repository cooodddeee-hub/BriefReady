export type AppRoute = "/" | "/workspace" | "not-found";
export type NavigationPath = "/" | "/workspace" | "/workspace?tour=start";

export interface HistoryNavigationHost {
  location: Pick<Location, "pathname">;
  history: Pick<History, "pushState">;
  addEventListener(type: "popstate", listener: () => void): void;
  removeEventListener(type: "popstate", listener: () => void): void;
  dispatchEvent(event: Event): boolean;
}

export function routeFromPathname(pathname: string): AppRoute {
  const normalized = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
  if (normalized === "/demo") return "/workspace";
  if (normalized === "/" || normalized === "/workspace") {
    return normalized;
  }
  return "not-found";
}

export function navigateTo(
  path: NavigationPath,
  host: HistoryNavigationHost = window,
): void {
  if (host.location.pathname === path) return;
  host.history.pushState(null, "", path);
  host.dispatchEvent(new Event("popstate"));
}

export function subscribeToPathChanges(
  listener: () => void,
  host: HistoryNavigationHost = window,
): () => void {
  host.addEventListener("popstate", listener);
  return () => host.removeEventListener("popstate", listener);
}

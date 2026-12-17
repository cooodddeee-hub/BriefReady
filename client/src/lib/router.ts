export type AppRoute = "/" | "/demo" | "/workspace" | "not-found";

export interface HistoryNavigationHost {
  location: Pick<Location, "pathname">;
  history: Pick<History, "pushState">;
  addEventListener(type: "popstate", listener: () => void): void;
  removeEventListener(type: "popstate", listener: () => void): void;
  dispatchEvent(event: Event): boolean;
}

export function routeFromPathname(pathname: string): AppRoute {
  const normalized = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
  if (normalized === "/" || normalized === "/demo" || normalized === "/workspace") {
    return normalized;
  }
  return "not-found";
}

export function navigateTo(
  path: "/" | "/demo" | "/workspace",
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

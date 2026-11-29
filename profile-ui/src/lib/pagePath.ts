const PAGES = new Set([
  "/work",
  "/about",
  "/contact",
  "/privacy",
  "/accessibility",
  "/termsconditions",
]);

/**
 * The served form of an internal link: public pages live at a trailing-slash URL (Firebase Hosting
 * redirects the bare form), so links and canonicals agree and crawlers skip the redirect hop.
 * Query and hash are kept; the home page, app routes (/resume, /admin ...) and external URLs are
 * returned unchanged.
 */
export function pagePath(to: string): string {
  const match = /^([^?#]*)([?#].*)?$/.exec(to);
  if (!match) return to;
  const path = match[1].replace(/\/+$/, "") || "/";
  const isPage = PAGES.has(path) || /^\/work\/[^/]+$/.test(path);
  return isPage ? `${path}/${match[2] ?? ""}` : to;
}

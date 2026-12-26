/**
 * Render-blocking boot script. scripts/prerender.mjs bundles this file into one small
 * same-origin asset (the CSP forbids inline scripts) that picks the look and season before
 * first paint. The prerendered HTML always carries the default look.
 */
import { applySeason, currentAppearance, DEFAULT_LOOK } from "./current";

/** Look id to stylesheet URL, injected at build time. */
declare const __LOOK_CSS__: Record<string, string>;

try {
  const root = document.documentElement;
  const { look, season } = currentAppearance();
  if (look !== DEFAULT_LOOK) {
    root.dataset.paradigm = look;
    const href = __LOOK_CSS__[look];
    if (href) {
      const link = document.createElement("link");
      link.rel = "stylesheet";
      link.href = href;
      link.setAttribute("blocking", "render");
      document.head.appendChild(link);
    }
  }
  if (season) applySeason(season);
  // The visitor's colour scheme, mirroring ThemeContext (same keys and legacy ids).
  const theme = localStorage.getItem("theme");
  const legacy = localStorage.getItem("portfolio-fui-theme");
  const dark =
    theme === "midnight" || theme === "ocean" || (!theme && legacy === "void")
      ? true
      : theme === "sunrise" ||
          theme === "woodland" ||
          (!theme && legacy === "cleanroom")
        ? false
        : matchMedia("(prefers-color-scheme: dark)").matches;
  if (look === "aether") root.dataset.fuiTheme = dark ? "void" : "cleanroom";
  else if (look !== "studio" || season)
    root.dataset.theme = dark ? "midnight" : "sunrise";
} catch {
  /* Storage or Intl unavailable: the prerendered default look stays. */
}

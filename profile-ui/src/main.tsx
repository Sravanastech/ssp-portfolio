import { SiteContentProvider } from "./content/SiteContent";
import { StrictMode, startTransition } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import { createBrowserRouter, RouterProvider } from "react-router-dom";
import AppRoutes from "./AppRoutes";
import AppReady from "./components/AppReady";
import AuthProvider from "./auth/AuthProvider";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { HelmetProvider } from "react-helmet-async";
import { ThemeProvider } from "./theme/ThemeContext";
import { ParadigmProvider } from "./theme/ParadigmContext";
import ErrorBoundary from "./components/ErrorBoundary";
import { prefetchAetherStyles } from "./theme/paradigmStyles";
import { applySeason, currentAppearance } from "./looks/current";
import { loadLook } from "./looks/lookModules";
import { startMonitoring } from "./lib/monitoring";
import { initTelemetry } from "./lib/telemetry";
import { applyPerfTier } from "./lib/perfTier";
import { devNote } from "./lib/devNote";
import { prefetchRoute } from "./lib/routePrefetch";
import { LazyAetherHomeStage, LazyAetherStage } from "./lib/stageChunks";
import { captureBootElapsed } from "./lib/bootContinuation";
import { parseStoredTheme, resolveTheme } from "./theme/themeConfig";
import {
  applyMotionAttribute,
  readStoredMotionReduced,
} from "./lib/motionPreference";

devNote();

// Low-end tier flag read by the lazy Aether stylesheet (no eager CSS depends on it).
applyPerfTier();
initTelemetry();

// Web-vitals observers are not needed for first render; start them when idle.
if (typeof window.requestIdleCallback === "function")
  window.requestIdleCallback(startMonitoring, { timeout: 3000 });
else window.setTimeout(startMonitoring, 1500);

/**
 * Mirrors ThemeContext's initial theme (same keys, legacy ids, "system" and OS fallback)
 * so the pre-paint Aether attribute never disagrees with React's choice.
 */
function prePaintFuiTheme(): "void" | "cleanroom" {
  const stored = localStorage.getItem("theme");
  let preference = parseStoredTheme(stored);
  if (!stored) {
    const legacy = localStorage.getItem("portfolio-fui-theme");
    if (legacy === "void") preference = "dark";
    else if (legacy === "cleanroom") preference = "light";
  }
  const prefersDark =
    window.matchMedia?.("(prefers-color-scheme: dark)").matches ?? false;
  return resolveTheme(preference ?? "system", prefersDark) === "midnight"
    ? "void"
    : "cleanroom";
}

// Reflect a stored "Reduce motion" choice before first paint (OS setting is handled in CSS).
try {
  applyMotionAttribute(readStoredMotionReduced());
} catch {
  /* Storage can be disabled; motion follows the OS. */
}

// Apply the look and season (visitor choice, then schedule, then default) before React's
// first paint and warm that look's chunks. Prerendered pages
// already run an equivalent external head script; this covers dev and client
// navigations. Module code only: the CSP forbids inline scripts.
let warmAetherChunks = false;
let warmLook: Promise<void> = Promise.resolve();
try {
  const { look, season } = currentAppearance();
  applySeason(season);
  const root = document.documentElement;
  if (look === "aether") {
    root.dataset.paradigm = "aether";
    root.dataset.fuiTheme = prePaintFuiTheme();
    void prefetchAetherStyles();
    warmAetherChunks = true;
  } else {
    root.dataset.paradigm = look;
    delete root.dataset.fuiTheme;
    warmLook = loadLook(look);
  }
} catch {
  /* Storage can be disabled; Studio stays the default. */
}

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
    },
  },
});

// Warm the current route's lazy chunk first so the prerendered page is replaced in one
// step (no skeleton flash or footer jump while the chunk loads). The prerendered DOM
// stays visible meanwhile; a failed fetch falls through to the normal Suspense path.
// The render runs as a transition so React time-slices it (yielding every few ms) instead
// of blocking the main thread in one long task; the prerendered DOM stays on screen
// until the whole tree is ready to commit.
// A data router (not <BrowserRouter>) so the Studio can block navigation with useBlocker.
// The app tree lives in one catch-all route; AppRoutes keeps its own <Routes>.
const router = createBrowserRouter([
  {
    path: "*",
    element: (
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <ErrorBoundary>
            <SiteContentProvider>
              <AppRoutes />
              <AppReady />
            </SiteContentProvider>
          </ErrorBoundary>
        </AuthProvider>
      </QueryClientProvider>
    ),
  },
]);

const mountApp = () => {
  const root = createRoot(document.getElementById("root")!);
  startTransition(() => {
    root.render(
      <StrictMode>
        <ThemeProvider>
          <HelmetProvider>
            <ParadigmProvider>
              <RouterProvider router={router} />
            </ParadigmProvider>
          </HelmetProvider>
        </ThemeProvider>
      </StrictMode>,
    );
  });
};

// Aether's lazy stage chunks too: otherwise their Suspense fallbacks would blank the
// prerendered HUD and hero for a tick when the DOM is replaced.
const warmAether = () =>
  warmAetherChunks
    ? Promise.all([
        LazyAetherStage.preload(),
        LazyAetherHomeStage.preload(),
      ]).catch(() => undefined)
    : Promise.resolve();

void Promise.all([
  prefetchRoute(window.location.pathname),
  warmAether(),
  warmLook,
]).then(() => {
  // Measure the prerendered boot's progress at the last moment before React replaces it.
  captureBootElapsed(document.getElementById("root"));
  mountApp();
}, mountApp);

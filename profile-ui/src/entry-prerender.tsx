/* eslint-disable react-refresh/only-export-components -- server entry, not a refreshed module */
import { prerender } from "react-dom/static";
import { Route, Routes, StaticRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { HelmetProvider } from "react-helmet-async";
import type { HelmetServerState } from "react-helmet-async";
import { ThemeProvider } from "./theme/ThemeContext";
import Layout from "./layouts/Layout";
import { ParadigmProvider } from "./theme/ParadigmContext";
import HomePage from "./pages/HomePage";
import AboutPage from "./pages/AboutPage";
import WorkPage from "./pages/WorkPage";
import ContactPage from "./pages/ContactPage";
import PrivacyPage from "./pages/PrivacyPage";
import AccessibilityPage from "./pages/AccessibilityPage";
import TermsAndConditions from "./pages/TermsAndConditions";
import ProjectPage from "./pages/ProjectPage";
import ErrorPage from "./pages/ErrorPage";
import { NOT_FOUND_ROUTE } from "./components/PageMetadata";
import { findStudyBySlug, projectSlug } from "./data/siteSettings";
import { ogCard } from "./data/ogCards";
import { SnapshotProvider } from "./content/SiteContent";
import { staticContent, type SiteContent } from "./content/siteContentContext";

const NotFound = () => (
  <ErrorPage code="404" message="Page not found" autoRedirect={false} />
);

// Routes come from the content actually being deployed (a release snapshot when present), not from
// bundled imports, so a case study added or re-slugged in Studio gets its page and sitemap entry.
const projectRoutes = [
  ...new Set(staticContent.caseStudies.map(projectSlug)),
].map((slug) => `/work/${slug}`);

const pages: Record<string, React.ComponentType> = {
  [NOT_FOUND_ROUTE]: NotFound,
  "/": HomePage,
  "/about": AboutPage,
  "/work": WorkPage,
  "/contact": ContactPage,
  "/privacy": PrivacyPage,
  "/accessibility": AccessibilityPage,
  "/termsconditions": TermsAndConditions,
};
/** Indexable routes (static pages and project pages). The 404 page is written separately. */
export const routes = [...Object.keys(staticContent.seo), ...projectRoutes];
export const notFoundRoute = NOT_FOUND_ROUTE;
/** Open Graph card text per indexable route (rendered to PNG by scripts/og-images.mjs). */
export const ogCards = routes.map((route) => ({
  route,
  ...ogCard(route, staticContent),
}));

export async function render(
  path: string,
  content: SiteContent = staticContent,
) {
  const Page = pages[path];
  const isProject = path.startsWith("/work/");
  // A project route must render a real case study: never write an error page to /work/<slug>/.
  if (isProject && !findStudyBySlug(content.caseStudies, path.slice(6)))
    throw new Error(
      `No case study for ${path}: refusing to prerender an error page`,
    );
  if (!isProject && !Page) throw new Error(`No page component for ${path}`);
  const client = new QueryClient();
  const helmetContext: { helmet?: HelmetServerState } = {};
  // prerender() waits for lazy chunks (Aether stage, home stage), unlike renderToString,
  // which would emit empty Suspense fallbacks for the lazy stages.
  // progressiveChunkSize: Infinity inlines every boundary (the default outlines large ones
  // into hidden divs plus inline swap scripts, which the CSP forbids and no-JS readers miss).
  const { prelude } = await prerender(
    <SnapshotProvider content={content}>
      <ThemeProvider>
        <HelmetProvider context={helmetContext}>
          <StaticRouter location={path}>
            <QueryClientProvider client={client}>
              <ParadigmProvider>
                <Layout>
                  {isProject ? (
                    <Routes>
                      <Route path="/work/:slug" element={<ProjectPage />} />
                    </Routes>
                  ) : (
                    <Page />
                  )}
                </Layout>
              </ParadigmProvider>
            </QueryClientProvider>
          </StaticRouter>
        </HelmetProvider>
      </ThemeProvider>
    </SnapshotProvider>,
    { progressiveChunkSize: Infinity },
  );
  const html = await new Response(prelude).text();
  client.clear();
  if (isProject && html.includes("Project not found"))
    throw new Error(`Prerendered an error page for ${path}`);
  return {
    html,
    head: helmetContext.helmet
      ? Object.values(helmetContext.helmet)
          .map((item) => item.toString())
          .join("\n")
      : "",
  };
}

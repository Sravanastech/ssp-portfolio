import { useSiteContent } from "@/content/siteContentContext";
import { pageModified } from "@/data/contentDates";
import {
  buildJsonLd,
  canonicalUrl,
  normalizeRoute,
  projectSlug,
  resolveMetadata,
} from "@/data/siteSettings";
import { Helmet } from "react-helmet-async";
import { useLocation } from "react-router-dom";

/** Route rendered into dist/404.html. Never indexable. */
export const NOT_FOUND_ROUTE = "/404";

const NON_INDEXED_APP_ROUTES = new Set<string>([
  "/resume",
  "/auth-callback",
  "/account",
  "/admin",
  "/admin/content",
  "/admin/inbox",
  "/admin/people",
  "/admin/settings/team",
  "/admin/settings/audit",
  "/admin/health",
  "/admin/inquiries",
  "/admin/team",
  "/admin/audit",
  "/admin/invite",
]);

const isNonIndexed = (route: string) =>
  NON_INDEXED_APP_ROUTES.has(route) || route.startsWith("/admin/content/");

export default function PageMetadata() {
  const content = useSiteContent();
  const { profile } = content;
  const { pathname } = useLocation();
  const route = normalizeRoute(pathname);
  const metadata = resolveMetadata(route, content);
  if (!metadata)
    return (
      <Helmet>
        {!isNonIndexed(route) && (
          <title>{`Page Not Found | ${profile.name}`}</title>
        )}
        <meta name="robots" content="noindex, noarchive" />
      </Helmet>
    );
  const url = canonicalUrl(route, profile.url);
  // Same naming as scripts/og-images.mjs (one card per route that has metadata).
  const ogSlug = route.replace(/^\/+|\/+$/g, "").replace(/\//g, "-") || "home";
  const image = `${profile.url}/og/${ogSlug}.png`;
  const jsonLd = buildJsonLd(route, metadata, {
    profile,
    caseStudies: content.caseStudies,
    modified: pageModified(route, content, projectSlug),
  });
  return (
    <Helmet>
      <title>{metadata.title}</title>
      <meta name="description" content={metadata.description} />
      <link rel="canonical" href={url} />
      <meta
        property="og:type"
        content={route === "/about" ? "profile" : "website"}
      />
      <meta property="og:title" content={metadata.title} />
      <meta property="og:description" content={metadata.description} />
      <meta property="og:url" content={url} />
      <meta property="og:site_name" content={profile.name} />
      <meta property="og:image" content={image} />
      <meta property="og:image:width" content="1200" />
      <meta property="og:image:height" content="630" />
      <meta
        property="og:image:alt"
        content={`${profile.name} — ${profile.role}`}
      />
      <meta name="twitter:card" content="summary_large_image" />
      <meta name="twitter:title" content={metadata.title} />
      <meta name="twitter:description" content={metadata.description} />
      <meta name="twitter:image" content={image} />
      <script type="application/ld+json">{JSON.stringify(jsonLd)}</script>
    </Helmet>
  );
}

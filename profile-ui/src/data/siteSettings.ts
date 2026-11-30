import { profile } from "./profile";
import { PROJECT_SLUGS } from "../routes";

export type PageMetadataEntry = { title: string; description: string };

export const publicMetadata: Record<string, PageMetadataEntry> = {
  "/": {
    title: `${profile.name} — Senior Software Engineer, Full Stack Lead`,
    description: `${profile.name} is a senior software engineer and full stack technical lead in Cincinnati, OH, building React, TypeScript, Java and Spring Boot applications.`,
  },
  "/work": {
    title: `Selected Work: Full Stack Case Studies | ${profile.name}`,
    description:
      "Case studies by Sravana S Parimi: banking application modernization, produce inspections, employee timekeeping and retail eCommerce, with outcomes.",
  },
  "/about": {
    title: `About Sravana Subramanyam Parimi (Sravan) | Engineer`,
    description: `About ${profile.fullName} (${profile.shortName}), ${profile.role} at ${profile.employer}: full stack engineering since ${profile.careerStartYear} and technical leadership.`,
  },
  "/contact": {
    title: `Contact ${profile.name} | Roles and Hiring Inquiries`,
    description: `Hiring for a senior full stack or technical lead role? Send ${profile.name} a message about the position, the team and the work, or email directly.`,
  },
  "/privacy": {
    title: `Privacy Policy | ${profile.name}`,
    description:
      "Read how Sravana S Parimi's portfolio handles contact inquiries, sign-in, and shared information, including retention and the service providers involved.",
  },
  "/accessibility": {
    title: `Accessibility Statement | ${profile.name}`,
    description:
      "How Sravana S Parimi's portfolio aims for WCAG 2.2 AA, how it is tested, its known limits, and how to report an accessibility barrier.",
  },
  "/termsconditions": {
    title: `Terms and Conditions | ${profile.name}`,
    description:
      "Read the terms of use for Sravana S Parimi's portfolio, including content and work references, third-party links, accuracy and limitation of liability.",
  },
};

export const navigation = [
  { href: "/", label: "Home" },
  { href: "/work", label: "Work" },
  { href: "/about", label: "About" },
  { href: "/contact", label: "Contact" },
];

// ---------------------------------------------------------------------------
// SEO helpers shared by PageMetadata (client + prerender) and the build scripts.
// ---------------------------------------------------------------------------

export { PROJECT_SLUGS };

/** Slugs of the bundled case studies, for releases that predate the `slug` field. */
const LEGACY_SLUG_BY_ID: Record<string, string> = {
  "application-modernization": PROJECT_SLUGS[0],
  "quality-inspection": PROJECT_SLUGS[1],
  "workforce-modernization": PROJECT_SLUGS[2],
  "ecommerce-shopify-vue": PROJECT_SLUGS[3],
  "business-web-applications": PROJECT_SLUGS[4],
};

export type StudyLike = {
  id: string;
  name: string;
  summary: string;
  preview?: string;
  slug?: string;
};

/**
 * The one slug resolver: explicit `slug`, else the bundled legacy mapping, else the identifier
 * (a Studio-created study has no slug but always an id that is a valid slug).
 */
export const projectSlug = (study: Pick<StudyLike, "id" | "slug">): string =>
  study.slug || LEGACY_SLUG_BY_ID[study.id] || study.id;

/** Canonical path of a case study page (trailing slash, like every served route). */
export const projectPath = (study: Pick<StudyLike, "id" | "slug">) =>
  `/work/${projectSlug(study)}/`;

/** Case study for a /work/<slug> URL parameter, or undefined. */
export const findStudyBySlug = <T extends Pick<StudyLike, "id" | "slug">>(
  caseStudies: readonly T[],
  slug: string | undefined,
): T | undefined => caseStudies.find((study) => projectSlug(study) === slug);

/** Route key without trailing slash ("/" stays "/"). */
export const normalizeRoute = (pathname: string) =>
  pathname.replace(/\/+$/, "") || "/";

/** Absolute URL in the served form: trailing slash for every non-root route. */
export const canonicalUrl = (route: string, origin = profile.url) => {
  const normalized = normalizeRoute(route);
  return normalized === "/" ? `${origin}/` : `${origin}${normalized}/`;
};

const clamp = (text: string, max: number) => {
  if (text.length <= max) return text;
  const cut = text.slice(0, max - 1);
  return `${cut.slice(0, cut.lastIndexOf(" ")).replace(/[,;:.\s]+$/, "")}…`;
};

/**
 * Title and description for a project detail page.
 * Title: `${project} | Sravana S Parimi`. Description: the project summary plus its preview, max 160 chars.
 */
export function projectMetadata(
  study: Pick<StudyLike, "name" | "summary" | "preview">,
): PageMetadataEntry {
  const body = [study.summary, study.preview].filter(Boolean).join(" ");
  return {
    title: `${study.name} | ${profile.name}`,
    description: clamp(`${body} By ${profile.name}.`, 160),
  };
}

/** Metadata for any indexable route (static pages and `/work/<slug>`), or undefined when not indexable. */
export function resolveMetadata(
  route: string,
  content: {
    seo: Record<string, PageMetadataEntry>;
    caseStudies: readonly StudyLike[];
  },
): PageMetadataEntry | undefined {
  const normalized = normalizeRoute(route);
  if (content.seo[normalized]) return content.seo[normalized];
  const match = /^\/work\/([^/]+)$/.exec(normalized);
  if (!match) return undefined;
  const study = findStudyBySlug(content.caseStudies, match[1]);
  return study ? projectMetadata(study) : undefined;
}

const EMPLOYER_URLS: Record<string, string> = {
  "Fifth Third Bank": "https://www.53.com",
};

/** Set at build time (vite define): true when public/images/sravana-parimi.webp exists. */
declare const __HAS_HEADSHOT__: boolean | undefined;
const hasHeadshot = () =>
  typeof __HAS_HEADSHOT__ !== "undefined" && __HAS_HEADSHOT__ === true;

const KNOWS_ABOUT = [
  "React",
  "TypeScript",
  "Java",
  "Spring Boot",
  "Next.js",
  "Vue.js",
  "Storybook",
  "AWS",
  "Shopify",
  "Full-stack web development",
  "Technical leadership",
];

const BREADCRUMB_LABELS: Record<string, string> = {
  "/work": "Work",
  "/about": "About",
  "/contact": "Contact",
  "/privacy": "Privacy Policy",
  "/accessibility": "Accessibility",
  "/termsconditions": "Terms and Conditions",
};

type Person = typeof profile;

/** One schema.org @graph for a route. Person and WebSite are shared across pages and linked by @id. */
export function buildJsonLd(
  route: string,
  metadata: PageMetadataEntry,
  content: {
    profile: Person;
    caseStudies: readonly StudyLike[];
    /** YYYY-MM-DD the page content last changed (WebPage.dateModified). */
    modified?: string;
  },
) {
  const { profile: p, caseStudies, modified } = content;
  const normalized = normalizeRoute(route);
  const url = canonicalUrl(normalized, p.url);
  const personId = `${p.url}/#person`;
  const websiteId = `${p.url}/#website`;
  const sameAs = [p.linkedin, p.github, p.githubProjects].filter(Boolean);
  const person = {
    "@type": "Person",
    "@id": personId,
    name: p.name,
    alternateName: [
      "Sravan Parimi",
      "Sravana Parimi",
      p.fullName,
      "DevSravana",
    ].filter(Boolean),
    givenName: "Sravana",
    additionalName: "Subramanyam",
    familyName: "Parimi",
    jobTitle: p.role,
    hasOccupation: {
      "@type": "Occupation",
      name: p.role,
      occupationLocation: { "@type": "City", name: p.location },
    },
    worksFor: {
      "@type": "Organization",
      name: p.employer,
      ...(EMPLOYER_URLS[p.employer]
        ? {
            url: EMPLOYER_URLS[p.employer],
            sameAs: [EMPLOYER_URLS[p.employer]],
          }
        : {}),
    },
    address: {
      "@type": "PostalAddress",
      addressLocality: "Cincinnati",
      addressRegion: "OH",
      addressCountry: "US",
    },
    url: `${p.url}/`,
    image: hasHeadshot()
      ? `${p.url}/images/sravana-parimi.webp`
      : `${p.url}/social-preview.png`,
    sameAs,
    knowsAbout: KNOWS_ABOUT,
  };
  const website = {
    "@type": "WebSite",
    "@id": websiteId,
    url: `${p.url}/`,
    name: p.name,
    alternateName: "Sravana Parimi Portfolio",
    inLanguage: "en",
    publisher: { "@id": personId },
  };
  const pageId = `${url}#webpage`;
  const projectPages = caseStudies.map((study) => ({
    study,
    slug: projectSlug(study),
  }));
  const page: Record<string, unknown> = {
    "@type": "WebPage",
    "@id": pageId,
    url,
    name: metadata.title,
    description: metadata.description,
    inLanguage: "en",
    isPartOf: { "@id": websiteId },
    about: { "@id": personId },
    ...(modified ? { dateModified: modified } : {}),
  };
  if (normalized === "/about") {
    page["@type"] = "ProfilePage";
    page.mainEntity = { "@id": personId };
  } else if (normalized === "/work") {
    page["@type"] = "CollectionPage";
    page.mainEntity = { "@id": `${url}#projects` };
  }
  const graph: Record<string, unknown>[] = [person, website, page];
  if (normalized === "/work") {
    graph.push({
      "@type": "ItemList",
      "@id": `${url}#projects`,
      itemListElement: projectPages.map(({ study, slug }, index) => ({
        "@type": "ListItem",
        position: index + 1,
        name: study.name,
        url: canonicalUrl(`/work/${slug}`, p.url),
      })),
    });
  }
  if (normalized !== "/") {
    const trail: { name: string; url: string }[] = [
      { name: "Home", url: `${p.url}/` },
    ];
    const project = /^\/work\/[^/]+$/.test(normalized);
    if (project) {
      trail.push({ name: "Work", url: canonicalUrl("/work", p.url) });
      trail.push({
        name: metadata.title.split(" | ")[0],
        url,
      });
    } else {
      trail.push({
        name: BREADCRUMB_LABELS[normalized] ?? metadata.title,
        url,
      });
    }
    graph.push({
      "@type": "BreadcrumbList",
      "@id": `${url}#breadcrumb`,
      itemListElement: trail.map((item, index) => ({
        "@type": "ListItem",
        position: index + 1,
        name: item.name,
        item: item.url,
      })),
    });
    page.breadcrumb = { "@id": `${url}#breadcrumb` };
  }
  return { "@context": "https://schema.org", "@graph": graph };
}

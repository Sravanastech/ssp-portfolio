import {
  findStudyBySlug,
  normalizeRoute,
  type StudyLike,
} from "./siteSettings";

/** What a page's Open Graph card shows besides the owner's name. */
export interface OgCard {
  title: string;
  line: string;
}

const STATIC_CARDS: Record<string, OgCard> = {
  "/work": {
    title: "Selected work",
    line: "Case studies and the decisions behind each one.",
  },
  "/about": {
    title: "About me",
    line: "How I work, and where I have worked.",
  },
  "/contact": {
    title: "Contact",
    line: "Have a role or an engineering problem in mind?",
  },
  "/privacy": {
    title: "Privacy policy",
    line: "What this site collects, and what it does not.",
  },
  "/accessibility": {
    title: "Accessibility statement",
    line: "Aiming for WCAG 2.2 AA, and how I check.",
  },
  "/termsconditions": {
    title: "Terms and conditions",
    line: "How you can use this site and its content.",
  },
};

/** Card text for an indexable route. Text only: no photo, no person. */
export function ogCard(
  route: string,
  content: {
    profile: { headline: string; role: string };
    caseStudies: readonly StudyLike[];
    seo: Record<string, { title: string }>;
  },
): OgCard {
  const normalized = normalizeRoute(route);
  if (normalized === "/")
    return { title: content.profile.headline, line: content.profile.role };
  const fixed = STATIC_CARDS[normalized];
  if (fixed) return fixed;
  const study = /^\/work\/([^/]+)$/.exec(normalized)
    ? findStudyBySlug(content.caseStudies, normalized.slice(6))
    : undefined;
  if (study) return { title: study.name, line: study.summary };
  const seoTitle = content.seo[normalized]?.title ?? normalized;
  return {
    title: seoTitle.split(/ [|—] /)[0],
    line: "sravanasparimi.com",
  };
}

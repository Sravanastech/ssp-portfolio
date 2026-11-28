import ledger from "./contentDates.json";

/**
 * Per-page "last modified" dates derived from the page's own content, not from the build date.
 * contentDates.json records, per route, a hash of the content slice that page renders and the date
 * that slice last changed. A page whose slice still matches keeps its recorded date; a page whose
 * content differs (a Studio release) takes VITE_CONTENT_LASTMOD when given, else the newest
 * recorded date, so freshness is never invented. Refresh the ledger with
 * `node scripts/update-content-dates.mjs` after changing bundled content (a test enforces it).
 */
type Ledger = Record<string, { hash: string; date: string }>;

interface Slices {
  seo: Record<string, unknown>;
  copy: Record<string, string>;
  profile: unknown;
  experiences: unknown;
  caseStudies: readonly { id: string; slug?: string }[];
  workProjects: readonly { id: string }[];
  expertiseData: unknown;
}

const COPY_PREFIX: Record<string, string> = {
  "/": "pages.HomePage.",
  "/work": "pages.WorkPage.",
  "/about": "pages.AboutPage.",
  "/contact": "pages.ContactPage.",
  "/privacy": "pages.PrivacyPage.",
  "/termsconditions": "pages.TermsAndConditions.",
};

const copyFor = (copy: Record<string, string>, prefixes: string[]) =>
  Object.fromEntries(
    Object.entries(copy).filter(([key]) =>
      prefixes.some((prefix) => key.startsWith(prefix)),
    ),
  );

/** The content a route renders, for hashing. */
export function pageSlice(
  route: string,
  content: Slices,
  slugOf: (study: { id: string; slug?: string }) => string,
): unknown {
  const seo = content.seo[route];
  if (route === "/")
    return {
      seo,
      copy: copyFor(content.copy, [
        COPY_PREFIX["/"],
        "components.HeroSection.",
      ]),
      profile: content.profile,
      caseStudies: content.caseStudies,
      experiences: content.experiences,
    };
  if (route === "/work")
    return {
      seo,
      copy: copyFor(content.copy, [COPY_PREFIX["/work"]]),
      caseStudies: content.caseStudies,
      workProjects: content.workProjects,
    };
  if (route === "/about")
    return {
      seo,
      copy: copyFor(content.copy, [COPY_PREFIX["/about"]]),
      profile: content.profile,
      experiences: content.experiences,
      expertiseData: content.expertiseData,
    };
  if (route === "/contact")
    return {
      seo,
      copy: copyFor(content.copy, [COPY_PREFIX["/contact"]]),
      profile: content.profile,
    };
  if (COPY_PREFIX[route])
    return { seo, copy: copyFor(content.copy, [COPY_PREFIX[route]]) };
  const study = content.caseStudies.find(
    (item) => `/work/${slugOf(item)}` === route,
  );
  return {
    study,
    workProject: content.workProjects.find((item) => item.id === study?.id),
  };
}

/** cyrb53 over the JSON text: small, deterministic, identical in the browser and in Node. */
export function contentHash(value: unknown): string {
  const text = JSON.stringify(value) ?? "";
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const ch = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 =
    Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^
    Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 =
    Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^
    Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(16);
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const entries = ledger as Ledger;
const dates = Object.values(entries)
  .map((entry) => entry.date)
  .sort();
const newest = dates[dates.length - 1];

/** YYYY-MM-DD the page's content last changed. */
export function pageModified(
  route: string,
  content: Slices,
  slugOf: (study: { id: string; slug?: string }) => string,
): string {
  const entry = entries[route];
  if (entry && entry.hash === contentHash(pageSlice(route, content, slugOf)))
    return entry.date;
  const given = import.meta.env?.VITE_CONTENT_LASTMOD as string | undefined;
  return given && DATE.test(given) ? given : newest;
}

export const contentLedger = entries;

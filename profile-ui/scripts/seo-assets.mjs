// Pure helpers for post-build SEO assets (sitemap, IndexNow). No side effects on import.
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";

const escapeXml = (value) =>
  value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Reads the canonical URL of an indexable prerendered page, or null (noindex, none, or not a page). */
export function indexableCanonical(html) {
  if (/<meta[^>]+name="robots"[^>]+noindex/i.test(html)) return null;
  const match = /<link[^>]+rel="canonical"[^>]+href="([^"]+)"/i.exec(html);
  return match ? match[1] : null;
}

/** The WebPage dateModified (YYYY-MM-DD) from a page's JSON-LD, or null. */
export function pageLastmod(html) {
  const match = /"dateModified":"(\d{4}-\d{2}-\d{2})"/.exec(html);
  return match ? match[1] : null;
}

async function* walk(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) {
      if (entry.name !== "assets") yield* walk(path);
    } else if (entry.name === "index.html") yield path;
  }
}

/** Canonical URL and content date of every indexable dist page, shortest URL first. */
export async function collectIndexablePages(distDirectory) {
  const pages = new Map();
  for await (const file of walk(distDirectory)) {
    const html = await readFile(file, "utf8");
    const url = indexableCanonical(html);
    if (url) pages.set(url, { url, lastmod: pageLastmod(html) });
  }
  return [...pages.values()].sort(
    (a, b) => a.url.length - b.url.length || a.url.localeCompare(b.url),
  );
}

/** Canonical URLs of every indexable dist page. */
export async function collectIndexableUrls(distDirectory) {
  return (await collectIndexablePages(distDirectory)).map((page) => page.url);
}

/** Entries are URLs or {url, lastmod}; a bare URL uses `fallbackLastmod`, none means no <lastmod>. */
export function buildSitemap(pages, fallbackLastmod) {
  const entries = pages
    .map((page) => {
      const { url, lastmod } =
        typeof page === "string"
          ? { url: page, lastmod: fallbackLastmod }
          : { url: page.url, lastmod: page.lastmod ?? fallbackLastmod };
      return `  <url>\n    <loc>${escapeXml(url)}</loc>${lastmod ? `\n    <lastmod>${lastmod}</lastmod>` : ""}\n  </url>`;
    })
    .join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries}\n</urlset>\n`;
}

export const sitemapUrls = (xml) =>
  [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);

export const isValidIndexNowKey = (key) =>
  /^[A-Za-z0-9-]{8,128}$/.test(key ?? "");

export function indexNowPayload(key, urls, host) {
  return {
    host,
    key,
    keyLocation: `https://${host}/${key}.txt`,
    urlList: urls,
  };
}

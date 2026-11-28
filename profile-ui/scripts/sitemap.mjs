// Generates dist/sitemap.xml from the canonical URLs of the prerendered pages. Each <lastmod> is the
// page's content date (WebPage.dateModified in its JSON-LD), never the build date.
import { writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { buildSitemap, collectIndexablePages } from "./seo-assets.mjs";

const dist = resolve("dist");
const pages = await collectIndexablePages(dist);
if (pages.length === 0) throw new Error("No indexable prerendered pages found");
const undated = pages.filter((page) => !page.lastmod);
if (undated.length > 0)
  throw new Error(`No dateModified in: ${undated.map((p) => p.url).join(", ")}`);
await writeFile(resolve(dist, "sitemap.xml"), buildSitemap(pages));
console.log(`Sitemap: ${pages.length} URLs (per-page lastmod)`);

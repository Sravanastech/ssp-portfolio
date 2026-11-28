// Refreshes src/data/contentDates.json: pages whose bundled content changed since the ledger was
// written get today's date (or CONTENT_DATE=YYYY-MM-DD); unchanged pages keep theirs.
// Run from profile-ui after editing src/data/*: node scripts/update-content-dates.mjs
import { createServer } from "vite";
import { readFile, writeFile } from "node:fs/promises";

const vite = await createServer({
  configFile: false,
  resolve: { alias: { "@": new URL("../src", import.meta.url).pathname } },
  server: { middlewareMode: true, hmr: false },
  appType: "custom",
});
try {
  const { bundledContent } = await vite.ssrLoadModule(
    "/src/content/siteContentContext.ts",
  );
  const { pageSlice, contentHash } = await vite.ssrLoadModule(
    "/src/data/contentDates.ts",
  );
  const { projectSlug } = await vite.ssrLoadModule("/src/data/siteSettings.ts");
  const path = new URL("../src/data/contentDates.json", import.meta.url);
  const old = JSON.parse(await readFile(path, "utf8"));
  const today = process.env.CONTENT_DATE ?? new Date().toISOString().slice(0, 10);
  const routes = [
    ...Object.keys(bundledContent.seo),
    ...bundledContent.caseStudies.map((s) => `/work/${projectSlug(s)}`),
  ];
  const next = {};
  for (const route of routes) {
    const hash = contentHash(pageSlice(route, bundledContent, projectSlug));
    next[route] =
      old[route]?.hash === hash ? old[route] : { hash, date: today };
  }
  await writeFile(path, JSON.stringify(next, null, 2) + "\n");
  console.log(`content dates: ${routes.length} pages`);
} finally {
  await vite.close();
}

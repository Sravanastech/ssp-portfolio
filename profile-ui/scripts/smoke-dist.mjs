// Post-build smoke gate: every prerendered page that matters must contain a real <h1>
// and no "Project not found" / ErrorPage marker. Run before deploying hosting.
import { readFile, readdir, stat } from "node:fs/promises";
import { resolve } from "node:path";

const dist = resolve(process.argv[2] ?? "dist");
const BAD = [/Project not found/i, /data-testid=["']error-page["']/i, /\bErrorPage\b/];

async function exists(p) {
  try {
    await stat(p);
    return true;
  } catch {
    return false;
  }
}

async function workSlugs() {
  const slugs = new Set();
  const dir = resolve(dist, "work");
  if (await exists(dir)) {
    for (const entry of await readdir(dir, { withFileTypes: true })) {
      if (entry.isDirectory()) slugs.add(entry.name);
    }
  }
  const sitemap = resolve(dist, "sitemap.xml");
  if (await exists(sitemap)) {
    const xml = await readFile(sitemap, "utf8");
    for (const m of xml.matchAll(/<loc>[^<]*\/work\/([^/<]+)\/?<\/loc>/g)) slugs.add(m[1]);
  }
  return [...slugs];
}

const routes = ["/", "/about/", "/work/", "/accessibility/", ...(await workSlugs()).map((s) => `/work/${s}/`)];
const failures = [];
for (const route of routes) {
  const file = resolve(dist, `.${route}`, "index.html");
  if (!(await exists(file))) {
    failures.push(`${route}: no prerendered index.html`);
    continue;
  }
  const html = await readFile(file, "utf8");
  for (const re of BAD) if (re.test(html)) failures.push(`${route}: contains error marker ${re}`);
  if (!/<h1[\s>]/i.test(html)) failures.push(`${route}: no <h1>`);
}
if (failures.length) {
  console.error(`Smoke gate FAILED:\n - ${failures.join("\n - ")}`);
  process.exit(1);
}
console.log(`Smoke gate OK: ${routes.length} pages (${routes.join(", ")})`);

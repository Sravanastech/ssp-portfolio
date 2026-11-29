// Per-page Open Graph cards, rendered at build time only: a typographic SVG (name, page title,
// one line, site palette, faint grid; never a photo) rasterized with sharp to a small 1200x630 PNG.
//
// Fonts: librsvg resolves fonts through fontconfig, so the stack lists faces that ship with
// ubuntu CI (DejaVu Sans, Liberation Sans) before the macOS/Windows ones. Layout is measured with
// the widest of those faces (DejaVu Sans Bold) so a fallback face can only look looser, not overflow.
import { mkdir, stat, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import sharp from "sharp";

export const OG_WIDTH = 1200;
export const OG_HEIGHT = 630;
/** Hard budget per card; the build fails above it so a heavier template cannot slip in. */
export const OG_MAX_BYTES = 60 * 1024;

// Site palette (src/styles/tokens.css): studio ink, paper, lime, blue.
const INK = "#17243c";
const GRID = "#41516c";
const PAPER = "#f3f5fa";
const SOFT = "#c8d1e3";
const LIME = "#dce99b";
const BLUE = "#244ce4";
const FONT = "'DejaVu Sans', 'Liberation Sans', Arial, Helvetica, sans-serif";

const LEFT = 72;
const TEXT_WIDTH = OG_WIDTH - LEFT * 2;
const BOLD_EM = 0.7; // DejaVu Sans Bold, generous average advance per em
const REGULAR_EM = 0.62; // DejaVu Sans, generous average advance per em

const escapeXml = (text) =>
  text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

/** Greedy word wrap to `maxChars` columns. A single over-long word keeps its own line. */
export function wrapText(text, maxChars) {
  const lines = [];
  let current = "";
  for (const word of text.trim().split(/\s+/)) {
    if (current && `${current} ${word}`.length > maxChars) {
      lines.push(current);
      current = word;
    } else current = current ? `${current} ${word}` : word;
  }
  if (current) lines.push(current);
  return lines;
}

const fit = (lines, maxLines) => {
  if (lines.length <= maxLines) return lines;
  const kept = lines.slice(0, maxLines);
  kept[maxLines - 1] = `${kept[maxLines - 1].replace(/[,;:.\s]+$/, "")}…`;
  return kept;
};

/** Largest title size that fits in three lines (four, ellipsized, at the smallest size). */
export function layoutTitle(title) {
  for (const size of [80, 68, 58, 50]) {
    const lines = wrapText(title, Math.floor(TEXT_WIDTH / (size * BOLD_EM)));
    if (lines.length <= 3) return { size, lines };
  }
  const size = 44;
  const lines = wrapText(title, Math.floor(TEXT_WIDTH / (size * BOLD_EM)));
  return { size, lines: fit(lines, 4) };
}

export function buildOgSvg({ title, line }) {
  const heading = layoutTitle(title);
  const lead = Math.round(heading.size * 1.15);
  const sub = fit(
    wrapText(line, Math.floor(TEXT_WIDTH / (30 * REGULAR_EM))),
    2,
  );
  const titleTop = 205;
  const titleSvg = heading.lines
    .map(
      (text, index) =>
        `<text x="${LEFT}" y="${titleTop + index * lead}">${escapeXml(text)}</text>`,
    )
    .join("");
  const subTop = titleTop + (heading.lines.length - 1) * lead + 62;
  const subSvg = sub
    .map(
      (text, index) =>
        `<text x="${LEFT}" y="${subTop + index * 40}">${escapeXml(text)}</text>`,
    )
    .join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${OG_WIDTH}" height="${OG_HEIGHT}" viewBox="0 0 ${OG_WIDTH} ${OG_HEIGHT}">
<defs>
<pattern id="g" width="48" height="48" patternUnits="userSpaceOnUse"><path d="M48 0H0V48" fill="none" stroke="${GRID}" stroke-width="1"/></pattern>
<linearGradient id="f" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity="0.55"/><stop offset="0.7" stop-color="#fff" stop-opacity="0"/></linearGradient>
<mask id="m"><rect width="${OG_WIDTH}" height="${OG_HEIGHT}" fill="url(#f)"/></mask>
</defs>
<rect width="${OG_WIDTH}" height="${OG_HEIGHT}" fill="${INK}"/>
<rect width="${OG_WIDTH}" height="${OG_HEIGHT}" fill="url(#g)" mask="url(#m)"/>
<rect x="${LEFT}" y="68" width="16" height="16" rx="3" fill="${LIME}"/>
<text x="${LEFT + 32}" y="84" fill="${LIME}" font-family="${FONT}" font-size="28">Sravana S Parimi</text>
<g fill="${PAPER}" font-family="${FONT}" font-size="${heading.size}" font-weight="700">${titleSvg}</g>
<g fill="${SOFT}" font-family="${FONT}" font-size="30">${subSvg}</g>
<text x="${LEFT}" y="574" fill="${SOFT}" font-family="${FONT}" font-size="24">sravanasparimi.com</text>
<rect x="0" y="${OG_HEIGHT - 12}" width="${OG_WIDTH}" height="12" fill="${BLUE}"/>
<rect x="0" y="${OG_HEIGHT - 12}" width="240" height="12" fill="${LIME}"/>
</svg>`;
}

/** File name of a route's card: "/" -> home.png, "/work/this-site" -> work-this-site.png. */
export function ogImageName(route) {
  const slug = route.replace(/^\/+|\/+$/g, "").replace(/\//g, "-");
  return `${slug || "home"}.png`;
}

/** Public path of a route's card. */
export const ogImagePath = (route) => `/og/${ogImageName(route)}`;

/** Renders every card into dist/og and returns the byte size per route. */
export async function renderOgImages(distDirectory, cards) {
  const directory = resolve(distDirectory, "og");
  await mkdir(directory, { recursive: true });
  const sizes = {};
  for (const card of cards) {
    const file = resolve(directory, ogImageName(card.route));
    const png = await sharp(Buffer.from(buildOgSvg(card)))
      .png({ palette: true, colours: 48, compressionLevel: 9, effort: 10 })
      .toBuffer();
    if (png.length > OG_MAX_BYTES)
      throw new Error(
        `OG image for ${card.route} is ${png.length} bytes (budget ${OG_MAX_BYTES})`,
      );
    await writeFile(file, png);
    sizes[card.route] = (await stat(file)).size;
  }
  return sizes;
}

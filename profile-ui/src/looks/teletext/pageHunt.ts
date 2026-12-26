import { measureWords, type MeasuredWord } from "../measureWords";
import { pageNumber } from "./pages";

const DURATION = 1200;
const FONT_WAIT = 250;

/** The nearest opaque colour behind an element, to cover the ink that has not arrived. */
function groundOf(element: Element | null): string {
  for (; element; element = element.parentElement) {
    const colour = getComputedStyle(element).backgroundColor;
    if (colour !== "rgba(0, 0, 0, 0)" && colour !== "transparent")
      return colour;
  }
  return "#000000";
}

/**
 * Draws the heading's words where the browser put them. Without canvas letterSpacing (Safari,
 * older Firefox) each character is placed at its own measured position instead.
 */
function drawWords(
  ink: CanvasRenderingContext2D,
  heading: HTMLElement,
  words: MeasuredWord[],
  pad: number,
) {
  const setType = (type: CSSStyleDeclaration) => {
    ink.font = `${type.fontStyle} ${type.fontWeight} ${type.fontSize} ${type.fontFamily}`;
  };
  if (Reflect.has(ink, "letterSpacing")) {
    for (const word of words) {
      setType(word.style);
      ink.letterSpacing =
        word.style.letterSpacing === "normal"
          ? "0px"
          : word.style.letterSpacing;
      ink.fillText(word.text, word.x + pad, word.y);
    }
    return;
  }
  const origin = heading.getBoundingClientRect();
  const walker = document.createTreeWalker(heading, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  while (walker.nextNode()) {
    const node = walker.currentNode as Text;
    const type = getComputedStyle(node.parentElement!);
    setType(type);
    const ascent = ink.measureText("H").fontBoundingBoxAscent;
    for (let at = 0; at < node.data.length; at++) {
      const glyph = node.data[at];
      if (!glyph.trim()) continue;
      range.setStart(node, at);
      range.setEnd(node, at + 1);
      const rect = range.getClientRects()[0];
      if (rect)
        ink.fillText(
          glyph,
          rect.left - origin.left + pad,
          rect.top - origin.top + ascent,
        );
    }
  }
}

/**
 * Teletext signature: a page counter hunts to this page's number while the heading paints
 * in from the top as coloured blocks that resolve into the letters. Everything is drawn on
 * one overlay; the heading itself is never touched.
 */
export function pageHunt(heading: HTMLElement): () => void {
  const host = heading.offsetParent ?? document.body;
  const box = heading.getBoundingClientRect();
  if (!box.width || !box.height) return () => {};
  const hostBox = host.getBoundingClientRect();
  const pad = 6;

  const overlay = document.createElement("div");
  overlay.className = "tt-hunt";
  overlay.setAttribute("aria-hidden", "true");
  overlay.dataset.signature = "";
  Object.assign(overlay.style, {
    left: `${box.left - pad - hostBox.left - host.clientLeft + host.scrollLeft}px`,
    top: `${box.top - hostBox.top - host.clientTop + host.scrollTop}px`,
    width: `${box.width + pad * 2}px`,
    height: `${box.height + pad}px`,
  });
  const canvas = document.createElement("canvas");
  const ratio = Math.min(2, window.devicePixelRatio || 1);
  // The sides are padded: some glyphs hang a little outside the heading's box.
  const width = Math.ceil(box.width + pad * 2);
  const height = Math.ceil(box.height + pad);
  canvas.width = width * ratio;
  canvas.height = height * ratio;
  const counter = document.createElement("span");
  counter.className = "tt-counter";
  counter.style.marginLeft = `${pad}px`;
  overlay.append(canvas, counter);
  host.append(overlay);

  const context = canvas.getContext("2d");
  const style = getComputedStyle(heading);
  const ground = groundOf(heading);
  const inks = style.getPropertyValue("--tt-paint").trim().split(/\s+/);
  const top = parseFloat(style.paddingTop) || 0;
  const target = pageNumber(window.location.pathname);
  const show = (progress: number) => {
    const hunting = Math.round((1 - Math.min(1, progress / 0.75)) ** 2 * 87);
    // Stays between P100 and P799: a low number never wraps to the nine hundreds.
    counter.textContent = `P${100 + ((target - 100 - hunting + 700) % 700)}`;
  };
  // Cover the text at once, so it paints in only one time.
  context?.setTransform(ratio, 0, 0, ratio, 0, 0);
  if (context) {
    context.fillStyle = ground;
    context.fillRect(0, top, width, height - top);
  }
  show(0);

  let frame = 0;
  let timer = 0;
  let done = false;
  const stop = () => {
    if (done) return;
    done = true;
    cancelAnimationFrame(frame);
    window.clearTimeout(timer);
    overlay.remove();
  };

  const run = () => {
    if (done || frame) return;
    window.clearTimeout(timer);
    const words = measureWords(heading, heading.getBoundingClientRect());
    // Sample the real glyphs into a coarse grid: those cells are the mosaic.
    const size = Math.max(5, Math.round(parseFloat(style.fontSize) / 9));
    const sample = document.createElement("canvas");
    sample.width = width;
    sample.height = height;
    const ink = sample.getContext("2d", { willReadFrequently: true });
    const blocks: { x: number; row: number; colour: string }[] = [];
    const first = words.length ? Math.min(...words.map((w) => w.top)) : top;
    const rows = Math.ceil((height - first) / size);
    if (context && ink) {
      drawWords(ink, heading, words, pad);
      const data = ink.getImageData(0, 0, width, height).data;
      for (let row = 0; row < rows; row++)
        for (let x = 0; x < width; x += size) {
          const y = Math.floor(first + row * size);
          let filled = 0;
          let total = 0;
          for (let j = y; j < Math.min(height, y + size); j += 2)
            for (let i = x; i < Math.min(width, x + size); i += 2) {
              total += 1;
              if (data[(j * width + i) * 4 + 3] > 127) filled += 1;
            }
          if (filled * 4 < total) continue;
          const word = words.find((w) => y < w.top + w.height);
          blocks.push({
            x,
            row,
            colour: inks[(word?.line ?? 0) % inks.length],
          });
        }
    }
    const start = performance.now();
    const step = (now: number) => {
      const progress = Math.max(0, Math.min(1, (now - start) / DURATION));
      if (progress === 1) return stop();
      show(progress);
      if (context) {
        // Blocks paint down the rows; the finished letters follow behind them.
        const painted = Math.floor((progress / 0.6) * rows);
        const resolved = Math.max(
          0,
          Math.floor(((progress - 0.35) / 0.65) * rows),
        );
        const edge = resolved ? first + resolved * size : top;
        context.clearRect(0, 0, width, height);
        context.fillStyle = ground;
        context.fillRect(0, edge, width, height - edge);
        for (const block of blocks) {
          if (block.row < resolved || block.row > painted) continue;
          context.fillStyle = block.colour;
          context.fillRect(block.x, first + block.row * size, size, size);
        }
      }
      frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
  };

  const font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
  if (!document.fonts || document.fonts.check(font)) run();
  else {
    timer = window.setTimeout(run, FONT_WAIT);
    void document.fonts.load(font).then(run, run);
  }
  return stop;
}

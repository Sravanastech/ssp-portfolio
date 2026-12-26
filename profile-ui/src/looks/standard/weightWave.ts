const WAVE = 720;
const LETTER = 520;
const LIGHT = 300;
const HEAVY = 900;
/** Longest wait for the typeface before the moment has passed. */
const LATE = 1200;

const ease = (t: number) => t * t * (3 - 2 * t);

function weightAt(t: number, rest: number): number {
  if (t <= 0) return LIGHT;
  if (t >= 1) return rest;
  return t < 0.45
    ? LIGHT + (HEAVY - LIGHT) * ease(t / 0.45)
    : HEAVY + (rest - HEAVY) * ease((t - 0.45) / 0.55);
}

interface Letter {
  span: HTMLSpanElement;
  rect: DOMRect;
  rest: number;
  weight: number;
}

/**
 * Draws one copy of each letter exactly over the real one, runs the wave on the copies
 * and removes them. The heading itself is only masked for that time.
 */
function play(heading: HTMLElement): () => void {
  const host = (heading.offsetParent as HTMLElement | null) ?? document.body;
  const box = heading.getBoundingClientRect();
  const hostBox = host.getBoundingClientRect();
  const overlay = document.createElement("div");
  overlay.className = "st-wave";
  overlay.setAttribute("aria-hidden", "true");
  overlay.dataset.signature = "";
  Object.assign(overlay.style, {
    left: `${box.left - hostBox.left - host.clientLeft + host.scrollLeft}px`,
    top: `${box.top - hostBox.top - host.clientTop + host.scrollTop}px`,
  });

  const letters: Letter[] = [];
  const range = document.createRange();
  const walker = document.createTreeWalker(heading, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const node = walker.currentNode as Text;
    const style = getComputedStyle(node.parentElement!);
    let at = 0;
    for (const char of node.data) {
      const from = at;
      at += char.length;
      if (!char.trim()) continue;
      range.setStart(node, from);
      range.setEnd(node, at);
      const rect = range.getClientRects()[0];
      if (!rect?.width) continue;
      const span = document.createElement("span");
      span.textContent = char;
      Object.assign(span.style, {
        top: `${rect.top - box.top}px`,
        lineHeight: `${rect.height}px`,
        fontFamily: style.fontFamily,
        fontSize: style.fontSize,
        fontStyle: style.fontStyle,
        fontWeight: style.fontWeight,
        letterSpacing: style.letterSpacing,
        textTransform: style.textTransform,
        color: style.color,
      });
      overlay.append(span);
      const rest = Number(style.fontWeight) || 400;
      letters.push({ span, rect, rest, weight: rest });
    }
  }
  if (letters.length === 0) return () => {};
  host.append(overlay);
  // Each letter is anchored by its centre, so it grows evenly while its weight changes and
  // lands exactly on the real glyph (kerning included) at the resting weight.
  const widths = letters.map((l) => l.span.getBoundingClientRect().width);
  letters.forEach((l, i) => {
    l.span.style.left = `${l.rect.left - box.left + widths[i] / 2}px`;
    l.span.style.transform = "translateX(-50%)";
  });

  const { style } = heading;
  style.maskImage = "linear-gradient(transparent, transparent)";

  let frame = 0;
  let done = false;
  const stop = () => {
    if (done) return;
    done = true;
    cancelAnimationFrame(frame);
    window.removeEventListener("resize", stop);
    overlay.remove();
    style.removeProperty("mask-image");
  };
  window.addEventListener("resize", stop);
  const start = performance.now();
  const step = (now: number) => {
    const elapsed = Math.max(0, now - start);
    if (elapsed >= WAVE + LETTER) return stop();
    for (const letter of letters) {
      const delay = ((letter.rect.left - box.left) / box.width) * WAVE;
      // Steps of 5 are invisible and spare most letters a re-shape on most frames.
      const weight =
        Math.round(weightAt((elapsed - delay) / LETTER, letter.rest) / 5) * 5;
      if (weight === letter.weight) continue;
      letter.weight = weight;
      letter.span.style.fontWeight = String(weight);
    }
    frame = requestAnimationFrame(step);
  };
  step(start);
  return stop;
}

/** Standard look signature: a wave of font weight passes once through the headline. */
export function weightWave(heading: HTMLElement): () => void {
  let stopped = false;
  let stopPlaying: (() => void) | undefined;
  const asked = performance.now();
  // Laying the heading out requests its typeface; letters must be measured in the real one.
  heading.getBoundingClientRect();
  const begin = () => {
    if (!stopped && performance.now() - asked < LATE)
      stopPlaying = play(heading);
  };
  if (document.fonts?.status === "loading")
    void document.fonts.ready.then(begin);
  else begin();
  return () => {
    stopped = true;
    stopPlaying?.();
  };
}

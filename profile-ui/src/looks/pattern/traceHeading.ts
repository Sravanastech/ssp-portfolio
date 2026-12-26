import { measureWords, type MeasuredWord } from "../measureWords";

const NS = "http://www.w3.org/2000/svg";
const DURATION = 1300;
const WHEEL = 15;

function svg<K extends keyof SVGElementTagNameMap>(
  tag: K,
  attributes: Record<string, string | number>,
  parent: Element,
): SVGElementTagNameMap[K] {
  const element = document.createElementNS(NS, tag);
  for (const [name, value] of Object.entries(attributes))
    element.setAttribute(name, String(value));
  parent.append(element);
  return element;
}

/**
 * Pattern Sheet signature. The heading starts as dashed cutting outlines; a tracing wheel
 * runs along each line and the ink fills in behind it. The outlines are an overlay and the
 * real heading is only masked, so layout and assistive technology never see a change.
 */
export function traceHeading(heading: HTMLElement): () => void {
  const host = heading.offsetParent ?? document.body;
  const box = heading.getBoundingClientRect();
  const words = measureWords(heading, box);
  if (words.length === 0) return () => {};

  const lines: { left: number; right: number; top: number; bottom: number }[] =
    [];
  for (const word of words) {
    const line = lines[word.line];
    const right = word.x + word.width;
    if (!line)
      lines[word.line] = {
        left: word.x,
        right,
        top: word.top,
        bottom: word.top + word.height,
      };
    else {
      line.right = Math.max(line.right, right);
      line.bottom = Math.max(line.bottom, word.top + word.height);
    }
  }
  const total = lines.reduce((sum, line) => sum + line.right - line.left, 0);

  const overlay = document.createElementNS(NS, "svg");
  const hostBox = host.getBoundingClientRect();
  overlay.setAttribute("class", "ps-trace");
  overlay.setAttribute("aria-hidden", "true");
  overlay.dataset.signature = "";
  Object.assign(overlay.style, {
    left: `${box.left - hostBox.left - host.clientLeft + host.scrollLeft}px`,
    top: `${box.top - hostBox.top - host.clientTop + host.scrollTop}px`,
    width: `${box.width}px`,
    height: `${box.height}px`,
  });
  // Each line's outlines are clipped to the part the wheel has not reached yet.
  const defs = svg("defs", {}, overlay);
  const waiting = lines.map((line, index) => {
    const clip = svg("clipPath", { id: `ps-trace-${index}` }, defs);
    const height = line.bottom - line.top;
    return svg(
      "rect",
      { x: line.left - 4, y: line.top, width: box.width + 8, height },
      clip,
    );
  });
  const groups = lines.map((_, index) =>
    svg("g", { "clip-path": `url(#ps-trace-${index})` }, overlay),
  );
  const outline = (word: MeasuredWord) => {
    const text = svg("text", { x: word.x, y: word.y }, groups[word.line]);
    text.textContent = word.text;
    const { style } = word;
    Object.assign(text.style, {
      fontFamily: style.fontFamily,
      fontSize: style.fontSize,
      fontWeight: style.fontWeight,
      fontStretch: style.fontStretch,
      letterSpacing: style.letterSpacing,
    });
  };
  words.forEach(outline);
  const wheel = svg("g", { class: "ps-wheel" }, overlay);
  svg("circle", { r: WHEEL }, wheel);
  svg("circle", { r: WHEEL - 5, class: "ps-wheel-teeth" }, wheel);
  svg("circle", { r: 2.5, class: "ps-wheel-hub" }, wheel);
  host.append(overlay);

  const ink = "linear-gradient(#000,#000)";
  const { style } = heading;
  style.maskImage = lines.map(() => ink).join();
  style.maskRepeat = "no-repeat";
  style.maskPosition = lines
    .map((line) => `${line.left}px ${line.top}px`)
    .join();

  let frame = 0;
  let done = false;
  const stop = () => {
    if (done) return;
    done = true;
    cancelAnimationFrame(frame);
    overlay.remove();
    for (const name of ["image", "repeat", "position", "size"])
      style.removeProperty(`mask-${name}`);
  };
  const start = performance.now();
  const step = (now: number) => {
    const progress = Math.max(0, Math.min(1, (now - start) / DURATION));
    if (progress === 1) return stop();
    // Quick start, unhurried finish.
    let travelled = (1 - (1 - progress) ** 2.2) * total;
    const sizes = lines.map((line, index) => {
      const length = line.right - line.left;
      const covered = Math.max(0, Math.min(length, travelled));
      if (covered < length || index === lines.length - 1) {
        if (travelled >= 0)
          wheel.setAttribute(
            "transform",
            `translate(${line.left + covered} ${line.bottom - (line.bottom - line.top) * 0.16}) rotate(${(covered / WHEEL) * 57.3})`,
          );
      }
      if (covered > 0)
        waiting[index].setAttribute("x", String(line.left + covered));
      travelled -= length;
      return `${covered}px ${line.bottom - line.top}px`;
    });
    style.maskSize = sizes.join();
    frame = requestAnimationFrame(step);
  };
  step(start);
  return stop;
}

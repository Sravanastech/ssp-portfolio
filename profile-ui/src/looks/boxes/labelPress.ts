import { measureWords } from "../measureWords";

const SLAP = 210;
const SQUASH = 90;
const HOLD = 130;
const DISSOLVE = 220;
/** The last strip has to be gone by here. */
const TOTAL = 1350;

/** The nearest painted background behind an element. */
function groundBehind(element: Element | null): string {
  for (let node = element; node; node = node.parentElement) {
    const color = getComputedStyle(node).backgroundColor;
    if (color && !/^transparent$|,\s*0\)$|\/\s*0\)$/.test(color)) return color;
  }
  return getComputedStyle(document.body).backgroundColor || "#fff";
}

/** Whether ink of this colour needs light print on top of it. */
function isDark(color: string): boolean {
  const [r = 0, g = 0, b = 0] = (color.match(/[\d.]+/g) ?? []).map(Number);
  return r * 0.299 + g * 0.587 + b * 0.114 < 140;
}

/**
 * Box Wall signature. Each word arrives as a printed label strip slapped onto the page,
 * squashes once, then dissolves into the plain ink underneath. A patch in the background
 * colour covers each word until its strip lands; the real heading is never touched.
 */
export function labelPress(heading: HTMLElement): () => void {
  const host = (heading.offsetParent as HTMLElement | null) ?? document.body;
  const box = heading.getBoundingClientRect();
  const words = measureWords(heading, box);
  if (words.length === 0 || typeof heading.animate !== "function")
    return () => {};

  const hostBox = host.getBoundingClientRect();
  const overlay = document.createElement("div");
  overlay.className = "bw-press";
  overlay.setAttribute("aria-hidden", "true");
  overlay.dataset.signature = "";
  Object.assign(overlay.style, {
    left: `${box.left - hostBox.left - host.clientLeft + host.scrollLeft}px`,
    top: `${box.top - hostBox.top - host.clientTop + host.scrollTop}px`,
    width: `${box.width}px`,
    height: `${box.height}px`,
  });
  const ground = groundBehind(heading);
  const life = SLAP + SQUASH + HOLD + DISSOLVE;
  const stagger = Math.min(150, (TOTAL - life) / Math.max(1, words.length - 1));
  const animations: Animation[] = [];
  const timers: number[] = [];

  // Fonts report a tall content box; strips and patches hug the lettering instead.
  const ems = words.map((word) => parseFloat(word.style.fontSize));
  const patches = words.map((word, index) => {
    const patch = document.createElement("span");
    patch.className = "bw-press-patch";
    Object.assign(patch.style, {
      left: `${word.x - 3}px`,
      top: `${word.y - ems[index] * 0.8}px`,
      width: `${word.width + 6}px`,
      height: `${ems[index] * 0.98}px`,
      background: ground,
    });
    overlay.append(patch);
    return patch;
  });

  words.forEach((word, index) => {
    const { style } = word;
    // Never wider than the space between two words allows.
    const side = Math.min(5, ems[index] * 0.08);
    const strip = document.createElement("span");
    strip.className = "bw-press-strip";
    const top = word.y - ems[index] * 0.8;
    const print = document.createElement("span");
    print.textContent = word.text;
    // Keeps the print exactly over the real ink, so the strip can melt into it.
    print.style.top = `${word.top - top}px`;
    print.style.lineHeight = `${word.height}px`;
    strip.append(print);
    Object.assign(strip.style, {
      left: `${word.x - side}px`,
      top: `${top}px`,
      width: `${word.width + side * 2}px`,
      height: `${ems[index] * 0.9}px`,
      fontFamily: style.fontFamily,
      fontSize: style.fontSize,
      fontWeight: style.fontWeight,
      fontStretch: style.fontStretch,
      letterSpacing: style.letterSpacing,
      textTransform: style.textTransform,
      background: style.color,
      color: isDark(style.color) ? "#fffdf8" : "#15100c",
      opacity: "0", // Unseen until its turn; the animation makes it solid.
    });
    overlay.append(strip);
    // A slight tilt: more would cut the letters of the line above or below.
    const tilt = index % 2 ? 1 : -1.2;
    const delay = index * stagger;
    const at = (time: number) => time / life;
    animations.push(
      strip.animate(
        [
          {
            offset: 0,
            opacity: 1,
            transform: `translateY(-3px) rotate(${tilt}deg) scale(1.03)`,
            easing: "cubic-bezier(0.55, 0, 1, 0.45)",
          },
          { offset: at(SLAP), opacity: 1, transform: "none" },
          { offset: at(SLAP + SQUASH / 2), transform: "scale(1.02, 0.9)" },
          { offset: at(SLAP + SQUASH), transform: "none" },
          { offset: at(SLAP + SQUASH + HOLD), opacity: 1 },
          { offset: 1, opacity: 0, transform: "none" },
        ],
        { duration: life, delay, fill: "forwards" },
      ),
    );
    timers.push(window.setTimeout(() => patches[index].remove(), delay + SLAP));
  });
  host.append(overlay);

  let done = false;
  const stop = () => {
    if (done) return;
    done = true;
    timers.forEach(clearTimeout);
    animations.forEach((animation) => animation.cancel());
    window.removeEventListener("resize", stop);
    overlay.remove();
  };
  window.addEventListener("resize", stop);
  timers.push(
    window.setTimeout(stop, (words.length - 1) * stagger + life + 20),
  );
  return stop;
}

import { measureWords, type MeasuredWord } from "../measureWords";

const ROLL = 800;
const STAGGER = 110;
const LAST_START = 330;
const CLEAR = 200;
/** Blinds reach a little past the words so no side bearing shows. */
const EDGE = 10;
const WORDS =
  "[data-tm-word], .studio-project-stack li, .project-stack li, .studio-proof-tools li";

/** Real words already on the page to flick past: technologies first, then heading words. */
function pageWords(heading: HTMLElement): string[] {
  const listed = [...document.querySelectorAll(WORDS)].map(
    (item) => item.textContent?.trim() ?? "",
  );
  const spoken = [...document.querySelectorAll("main :is(h2, h3)")].flatMap(
    (item) => item.textContent?.match(/\p{L}{4,12}/gu) ?? [],
  );
  const own = heading.textContent?.match(/\p{L}{4,}/gu) ?? [];
  return [...new Set([...listed, ...spoken, ...own])].filter(Boolean);
}

/**
 * Transit Map signature, a destination-blind roll. Each visual line of the heading gets its
 * own blind: a sign-coloured band exactly one line tall that rolls through other words from
 * the page, stops on the real ones, then wipes away to the real ink underneath. The heading
 * itself is never touched.
 */
export function rollHeading(heading: HTMLElement): () => void {
  let done = false;
  let overlay: HTMLElement | null = null;
  const running: Animation[] = [];
  const stop = () => {
    if (done) return;
    done = true;
    window.removeEventListener("resize", stop);
    running.forEach((animation) => animation.cancel());
    overlay?.remove();
  };

  const start = () => {
    if (done || !heading.isConnected || !heading.animate) return;
    const host = (heading.offsetParent ?? document.body) as HTMLElement;
    const box = heading.getBoundingClientRect();
    const words = measureWords(heading, box);
    if (!words.length) return;
    // Split by type size too: a large first line can overlap the small name's line box.
    const grouped = new Map<string, MeasuredWord[]>();
    for (const word of words) {
      const key = `${word.line} ${word.style.fontSize}`;
      grouped.set(key, [...(grouped.get(key) ?? []), word]);
    }
    const lines = [...grouped.values()];
    // A name set small above the headline stays put.
    const size = (line: MeasuredWord[]) => parseFloat(line[0].style.fontSize);
    const largest = Math.max(...lines.map(size));
    const rolling = lines.filter((line) => size(line) >= largest * 0.7);
    const spare = pageWords(heading);
    const context = document.createElement("canvas").getContext("2d");

    overlay = document.createElement("div");
    overlay.className = "tm-roll";
    overlay.setAttribute("aria-hidden", "true");
    overlay.dataset.signature = "";
    const hostBox = host.getBoundingClientRect();
    Object.assign(overlay.style, {
      left: `${box.left - hostBox.left - host.clientLeft + host.scrollLeft}px`,
      top: `${box.top - hostBox.top - host.clientTop + host.scrollTop}px`,
      width: `${box.width}px`,
      height: `${box.height}px`,
    });
    host.append(overlay);

    let next = 0;
    rolling.forEach((line, index) => {
      const { height, top, style } = line[0];
      const advance = parseFloat(style.lineHeight) || height * 0.8;
      const inset = (advance - height) / 2;
      const blind = document.createElement("div");
      blind.className = "tm-slot";
      Object.assign(blind.style, {
        top: `${top - inset}px`,
        left: `${-EDGE}px`,
        width: `${box.width + EDGE * 2}px`,
        height: `${advance + 0.5}px`,
        font: `${style.fontStyle} ${style.fontWeight} ${style.fontSize} / ${height}px ${style.fontFamily}`,
        letterSpacing: style.letterSpacing,
      });
      const strip = document.createElement("div");
      const put = (text: string, x: number, row: number) => {
        const span = document.createElement("span");
        span.textContent = text;
        span.style.left = `${x + EDGE}px`;
        span.style.top = `${row * advance + inset}px`;
        strip.append(span);
      };
      if (context)
        context.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
      const fits = spare.filter(
        (word) => (context?.measureText(word).width ?? 0) <= box.width,
      );
      const before = fits.length ? 2 + (index % 2) : 0;
      for (let row = 0; row < before; row += 1)
        put(fits[next++ % fits.length], line[0].x, row);
      for (const word of line) put(word.text, word.x, before);
      blind.append(strip);
      overlay!.append(blind);
      const end = -before * advance;
      const delay = Math.min(LAST_START, index * STAGGER);
      running.push(
        strip.animate(
          [
            { transform: "translateY(0)", easing: "cubic-bezier(.5,0,.25,1)" },
            {
              transform: `translateY(${end - advance * 0.07}px)`,
              offset: 0.82,
              easing: "ease-in-out",
            },
            { transform: `translateY(${end}px)` },
          ],
          { duration: ROLL, delay, fill: "both" },
        ),
        blind.animate(
          [{ clipPath: "inset(0 0 0 0)" }, { clipPath: "inset(0 0 0 100%)" }],
          {
            duration: CLEAR,
            delay: delay + ROLL,
            easing: "cubic-bezier(.6,0,.2,1)",
            fill: "both",
          },
        ),
      );
    });

    window.addEventListener("resize", stop);
    void Promise.all(running.map((animation) => animation.finished)).then(
      stop,
      () => {},
    );
  };

  // Measuring before the display face arrives would put every word in the wrong place.
  if (document.fonts && document.fonts.status !== "loaded")
    void document.fonts.ready.then(start);
  else start();
  return stop;
}

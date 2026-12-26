import { measureWords, type MeasuredWord } from "../measureWords";

const ROLL = 950;
const STAGGER = 130;
const LAST_START = 390;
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
 * Transit Map signature, a destination-blind roll. Each visual line of the heading sits in
 * a slot that rolls through other words from the page and stops on the real ones. The roll
 * is an overlay; the real heading is only masked.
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
    if (!overlay) return;
    overlay.remove();
    for (const name of ["image", "repeat", "position", "size"])
      heading.style.removeProperty(`mask-${name}`);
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
    const still = lines.filter((line) => size(line) < largest * 0.7);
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
      // The window is one line advance, not the taller text box, so slots never collide.
      const after = rolling[index + 1]?.[0].top;
      const above = rolling[index - 1]?.[0].top;
      const advance =
        after !== undefined
          ? after - top
          : above !== undefined
            ? top - above
            : height * 0.8;
      const pitch = advance + 2;
      const lead = height * 0.105;
      const slot = document.createElement("div");
      slot.className = "tm-slot";
      Object.assign(slot.style, {
        top: `${top + lead}px`,
        height: `${pitch}px`,
        font: `${style.fontStyle} ${style.fontWeight} ${style.fontSize} / ${height}px ${style.fontFamily}`,
        letterSpacing: style.letterSpacing,
        color: style.color,
      });
      const strip = document.createElement("div");
      const put = (text: string, x: number, row: number) => {
        const span = document.createElement("span");
        span.textContent = text;
        span.style.left = `${x}px`;
        span.style.top = `${row * pitch - lead}px`;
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
      slot.append(strip);
      overlay!.append(slot);
      const end = -before * pitch;
      running.push(
        strip.animate(
          [
            { transform: "translateY(0)", easing: "cubic-bezier(.5,0,.25,1)" },
            {
              transform: `translateY(${end - height * 0.05}px)`,
              offset: 0.82,
              easing: "ease-in-out",
            },
            { transform: `translateY(${end}px)` },
          ],
          {
            duration: ROLL,
            delay: Math.min(LAST_START, index * STAGGER),
            fill: "both",
          },
        ),
      );
    });

    // Only the lines that stay put keep their ink while the slots run.
    const ink = still.length ? still : [null];
    heading.style.maskImage = ink
      .map((line) =>
        line
          ? "linear-gradient(#000,#000)"
          : "linear-gradient(transparent,transparent)",
      )
      .join();
    if (still.length) {
      heading.style.maskRepeat = "no-repeat";
      heading.style.maskPosition = still
        .map((line) => `0 ${line[0].top}px`)
        .join();
      heading.style.maskSize = still
        .map((line) => `100% ${line[0].height * 0.96}px`)
        .join();
    }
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

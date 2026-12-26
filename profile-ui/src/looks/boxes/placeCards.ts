/** Space between a printed label and its summary card. */
const GAP = 12;
const NARROWEST = 190;
const WIDEST = 300;

/**
 * Decides where summaries open. Beside: over the box's own blank end, to the right of its
 * label and inside its own course. If any card cannot fit like that, or there is no hover,
 * the whole wall switches to `data-flow`: a button grows the box and nothing is covered.
 * Measured relative to each course, so the entrance slide does not disturb it.
 */
export function placeCards(wall: HTMLElement): void {
  let flow = Boolean(
    window.matchMedia?.("(hover: none), (max-width: 900px)")?.matches,
  );
  wall.removeAttribute("data-flow");
  const origin = wall.getBoundingClientRect().left;
  const edge = document.documentElement.clientWidth - GAP;
  for (const course of wall.querySelectorAll<HTMLElement>(".bw-course")) {
    const style = getComputedStyle(course);
    const shift =
      origin +
      parseFloat(style.marginLeft || "0") -
      course.getBoundingClientRect().left;
    const height = parseFloat(style.minHeight || "0");
    for (const box of course.querySelectorAll<HTMLElement>(".bw-box")) {
      const label = box.querySelector(".bw-label")!.getBoundingClientRect();
      const next = box.nextElementSibling;
      const limit = next?.classList.contains("bw-box")
        ? Math.min(edge, next.getBoundingClientRect().left + shift - GAP)
        : edge;
      const room = limit - (label.right + shift) - GAP;
      // The pulled box is drawn scaled up; card styles are in its own, unscaled, pixels.
      const bounds = box.getBoundingClientRect();
      const scale = bounds.width / box.offsetWidth || 1;
      const x = (label.right - bounds.left) / scale + GAP;
      box.style.setProperty("--card-x", `${x}px`);
      box.style.setProperty("--card-w", `${Math.min(WIDEST, room / scale)}px`);
      const card = box.querySelector<HTMLElement>(".bw-card")!;
      if (room < NARROWEST || card.offsetHeight > height - 8) flow = true;
    }
  }
  wall.toggleAttribute("data-flow", flow);
}

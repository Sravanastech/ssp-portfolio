/**
 * The active row's blue band runs the full width of the screen, so it crosses the
 * introduction column. This redraws the crossed text in white inside the band: a
 * decorative copy, while the real text and links stay where they are.
 */
export function invertCopy(layer: HTMLElement, row: HTMLElement | null) {
  layer.replaceChildren();
  const grid = layer.parentElement;
  if (!row || !grid) return;
  const origin = grid.getBoundingClientRect();
  const band = row.getBoundingClientRect();
  layer.style.top = `${band.top - origin.top}px`;
  layer.style.height = `${band.height}px`;
  for (const source of grid.querySelectorAll<HTMLElement>(
    ".studio-hero-copy > :is(.studio-hero-name, .studio-hero-description, .studio-actions)",
  )) {
    const box = source.getBoundingClientRect();
    if (
      box.bottom <= band.top ||
      box.top >= band.bottom ||
      box.right > band.left
    )
      continue;
    const copy = source.cloneNode(true) as HTMLElement;
    for (const link of copy.querySelectorAll("a")) link.removeAttribute("href");
    copy.classList.add("st-clone");
    Object.assign(copy.style, {
      left: `${box.left - origin.left}px`,
      top: `${box.top - band.top}px`,
      width: `${box.width}px`,
    });
    layer.append(copy);
  }
}

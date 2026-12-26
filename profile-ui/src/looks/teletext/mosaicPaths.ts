/**
 * Turns a mosaic string map into one path per colour. Equal horizontal runs on adjoining
 * rows are merged into one rectangle, so a whole picture costs a handful of DOM nodes.
 */
export function mosaicPaths(map: readonly string[]): [string, string][] {
  type Block = { colour: string; x: number; y: number; w: number; h: number };
  const done: Block[] = [];
  let open = new Map<string, Block>();
  map.forEach((row, y) => {
    const next = new Map<string, Block>();
    for (const match of row.matchAll(/([a-z])\1*/g)) {
      const [run, colour] = match;
      const key = `${colour}:${match.index}:${run.length}`;
      const above = open.get(key);
      if (above) above.h += 1;
      const block = above ?? {
        colour,
        x: match.index,
        y,
        w: run.length,
        h: 1,
      };
      if (!above) done.push(block);
      next.set(key, block);
    }
    open = next;
  });
  const paths = new Map<string, string>();
  for (const { colour, x, y, w, h } of done)
    paths.set(colour, `${paths.get(colour) ?? ""}M${x} ${y}h${w}v${h}h${-w}z`);
  return [...paths];
}

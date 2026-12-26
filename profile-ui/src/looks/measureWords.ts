/** One word of a heading as laid out on screen, relative to an origin element. */
export interface MeasuredWord {
  text: string;
  x: number;
  /** Text baseline. */
  y: number;
  width: number;
  top: number;
  height: number;
  /** Index of the visual line, from 0. */
  line: number;
  style: CSSStyleDeclaration;
}

/**
 * Finds where the browser placed every word, so a signature animation can draw on top of the
 * real text without changing it. Read-only: the heading is never modified.
 */
export function measureWords(
  heading: HTMLElement,
  origin: DOMRect,
): MeasuredWord[] {
  const context = document.createElement("canvas").getContext("2d");
  if (!context) return [];
  const words: MeasuredWord[] = [];
  const walker = document.createTreeWalker(heading, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  let line = -1;
  let lineTop = -Infinity;
  while (walker.nextNode()) {
    const node = walker.currentNode as Text;
    const style = getComputedStyle(node.parentElement!);
    context.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
    const ascent = context.measureText("H").fontBoundingBoxAscent;
    for (const match of node.data.matchAll(/\S+/g)) {
      range.setStart(node, match.index);
      range.setEnd(node, match.index + match[0].length);
      const rect = range.getClientRects()[0];
      if (!rect) continue;
      if (rect.top > lineTop + rect.height * 0.4) {
        line += 1;
        lineTop = rect.top;
      }
      words.push({
        text: match[0],
        x: rect.left - origin.left,
        y: rect.top - origin.top + ascent,
        width: rect.width,
        top: rect.top - origin.top,
        height: rect.height,
        line,
        style,
      });
    }
  }
  return words;
}

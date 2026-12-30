/**
 * Every visual identity the site can wear. Pure data: this file is also bundled into the
 * tiny render-blocking boot script, so it must not import React, CSS or components.
 */
export interface LookInfo {
  label: string;
  hint: string;
  /** False when the look manages its own atmosphere and ignores seasons. */
  seasonal: boolean;
}

export const LOOKS = {
  studio: {
    label: "Original",
    hint: "The first design of this site",
    seasonal: true,
  },
  aether: {
    label: "Experience",
    hint: "Cinematic version of this site",
    seasonal: false,
  },
  pattern: {
    label: "Pattern Sheet",
    hint: "Overlaid cutting lines, one per project",
    seasonal: true,
  },
  transit: {
    label: "Transit Map",
    hint: "Skills as lines, employers as stations",
    seasonal: true,
  },
  boxes: {
    label: "Box Wall",
    hint: "Projects stacked as labelled boxes",
    seasonal: true,
  },
  teletext: {
    label: "Teletext",
    hint: "Numbered pages in broadcast colors",
    seasonal: true,
  },
  standard: {
    label: "Standard",
    hint: "One clear, fast project index",
    seasonal: true,
  },
} as const satisfies Record<string, LookInfo>;

export type LookId = keyof typeof LOOKS;

export const LOOK_IDS = Object.keys(LOOKS) as LookId[];

export function isLookId(value: unknown): value is LookId {
  return typeof value === "string" && LOOK_IDS.includes(value as LookId);
}

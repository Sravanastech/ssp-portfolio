/**
 * Every visual identity the site can wear. Pure data: this file is also bundled into the
 * tiny render-blocking boot script, so it must not import React, CSS or components.
 *
 * `draft` looks open only through a `?look=<id>` preview link: visitors cannot pick them and
 * the schedule ignores them.
 */
export interface LookInfo {
  label: string;
  hint: string;
  status: "ready" | "draft";
  /** False when the look manages its own atmosphere and ignores seasons. */
  seasonal: boolean;
}

export const LOOKS = {
  studio: {
    label: "Standard",
    hint: "The original design",
    status: "ready",
    seasonal: true,
  },
  aether: {
    label: "Experience",
    hint: "Cinematic version of this site",
    status: "ready",
    seasonal: false,
  },
  pattern: {
    label: "Pattern Sheet",
    hint: "Overlaid cutting lines, one per project",
    status: "draft",
    seasonal: true,
  },
  transit: {
    label: "Transit Map",
    hint: "Skills as lines, employers as stations",
    status: "draft",
    seasonal: true,
  },
  boxes: {
    label: "Box Wall",
    hint: "Projects stacked as labelled boxes",
    status: "draft",
    seasonal: true,
  },
  teletext: {
    label: "Teletext",
    hint: "Numbered pages in broadcast colors",
    status: "draft",
    seasonal: true,
  },
  // Built as a separate draft so today's default stays untouched until it is approved.
  standard: {
    label: "Index",
    hint: "One clear, fast project index",
    status: "draft",
    seasonal: true,
  },
} as const satisfies Record<string, LookInfo>;

export type LookId = keyof typeof LOOKS;

export const LOOK_IDS = Object.keys(LOOKS) as LookId[];

export function isLookId(value: unknown): value is LookId {
  return typeof value === "string" && LOOK_IDS.includes(value as LookId);
}

/** A look visitors may choose and the schedule may switch to. */
export function isReadyLook(value: unknown): value is LookId {
  return isLookId(value) && LOOKS[value].status === "ready";
}

import { useEffect, useState, type ComponentType } from "react";
import type { LookId } from "./registry";

/**
 * What a look contributes besides its stylesheet. All parts are optional: a missing part
 * falls back to the shared one. Text always comes from the shared page markup.
 */
export interface LookModule {
  /** Visual beside the headline on the home page. */
  HeroStage?: ComponentType;
  /** Artwork for one project; must carry an accessible label. */
  ProjectArt?: ComponentType<{ id: string }>;
  /**
   * The look's signature text animation, run once on each page's main heading. The real text
   * is already on screen. Returns a cleanup that restores the heading exactly.
   * Never called when motion is reduced. Every element it adds carries `data-signature`, is
   * hidden from assistive technology and is gone again within 1.6 seconds.
   */
  signature?: (heading: HTMLElement) => () => void;
}

// Each look lives in src/looks/<id>/ as look-<id>.css and look-<id>.tsx (default export).
const styleLoaders = import.meta.glob("/src/looks/*/look-*.css");
const moduleLoaders = import.meta.glob<{ default: LookModule }>(
  "/src/looks/*/look-*.tsx",
);

const loaded = new Map<LookId, LookModule>();
const pending = new Map<LookId, Promise<void>>();

/** Loads a look's stylesheet and module once. Never rejects: the shared page still works. */
export function loadLook(id: LookId): Promise<void> {
  if (typeof window === "undefined") return Promise.resolve();
  let task = pending.get(id);
  if (!task) {
    const base = `/src/looks/${id}/look-${id}`;
    task = Promise.all([
      styleLoaders[`${base}.css`]?.(),
      moduleLoaders[`${base}.tsx`]?.(),
    ]).then(
      ([, module]) => {
        loaded.set(id, module?.default ?? {});
      },
      () => {
        pending.delete(id); // Offline or a stale deploy: allow another try.
      },
    );
    pending.set(id, task);
  }
  return task;
}

const NONE: LookModule = {};

/** The active look's module; empty until loaded (main.tsx preloads it before first render). */
export function useLookModule(id: LookId): LookModule {
  const [, refresh] = useState(0);
  useEffect(() => {
    if (loaded.has(id)) return;
    let live = true;
    void loadLook(id).then(() => live && refresh((n) => n + 1));
    return () => {
      live = false;
    };
  }, [id]);
  return loaded.get(id) ?? NONE;
}

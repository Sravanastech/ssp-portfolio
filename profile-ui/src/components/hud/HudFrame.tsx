import type React from "react";
import CornerBracket from "./CornerBracket";
import Crosshair from "./Crosshair";
import Scanline from "./Scanline";

export interface HudFrameProps {
  fuiTheme: "void" | "cleanroom";
  onOpenAppearance: () => void;
  onOpenCommand: () => void;
  locationLabel: string;
}

/**
 * Fixed, pointer-events-none perimeter frame with corner brackets and mid-axis
 * registration crosshairs, plus a pointer-events-auto bottom-right
 * command/theme dock. Decorative only: no fake telemetry.
 */
export default function HudFrame({
  fuiTheme,
  onOpenAppearance,
  onOpenCommand,
  locationLabel,
}: HudFrameProps): React.ReactElement {
  return (
    <aside
      className="fui-hud-frame pointer-events-none fixed inset-0 z-40"
      style={{ pointerEvents: "none" }}
      role="region"
      aria-label="Page frame and site controls"
      data-fui-theme={fuiTheme}
    >
      <CornerBracket
        position="tl"
        className="fui-hud-corner fui-hud-corner--tl pointer-events-none fixed top-3 left-3"
      />
      <CornerBracket
        position="tr"
        className="fui-hud-corner fui-hud-corner--tr pointer-events-none fixed top-3 right-3"
      />
      <CornerBracket
        position="bl"
        className="fui-hud-corner fui-hud-corner--bl pointer-events-none fixed bottom-3 left-3"
      />
      <CornerBracket
        position="br"
        className="fui-hud-corner fui-hud-corner--br pointer-events-none fixed bottom-3 right-3"
      />

      <Crosshair className="fui-hud-crosshair fui-hud-crosshair--left pointer-events-none fixed top-1/2 left-3 -translate-y-1/2" />
      <Crosshair className="fui-hud-crosshair fui-hud-crosshair--right pointer-events-none fixed top-1/2 right-3 -translate-y-1/2" />

      <div className="fui-hud-top-left fixed top-3 left-8 flex items-center gap-2 font-mono text-[11px] tracking-[0.14em] uppercase">
        <Scanline className="fui-hud-scanline opacity-70" />
        <span className="fui-hud-location">{locationLabel}</span>
      </div>

      <div
        className="fui-hud-dock pointer-events-auto fixed bottom-3 right-8 flex items-center gap-2 font-mono text-[13px] tracking-[0.12em] uppercase"
        style={{ pointerEvents: "auto" }}
      >
        <button
          type="button"
          aria-haspopup="dialog"
          data-state={fuiTheme}
          className="fui-hud-switch inline-flex items-center gap-2 px-2.5 py-1.5"
          onClick={onOpenAppearance}
        >
          {/* Visible labels stay part of the accessible name (WCAG 2.5.3). */}
          <span className="sr-only">Open appearance settings, theme: </span>
          <span
            className="fui-hud-switch-option"
            data-active={fuiTheme === "void"}
          >
            Dark
          </span>
          <span className="fui-hud-switch-track" aria-hidden="true">
            <span className="fui-hud-switch-thumb" />
          </span>
          <span
            className="fui-hud-switch-option"
            data-active={fuiTheme === "cleanroom"}
          >
            Light
          </span>
        </button>

        <button
          type="button"
          className="fui-hud-cmd inline-flex items-center justify-center px-2.5 py-1.5"
          onClick={onOpenCommand}
        >
          <span className="sr-only">Open the command menu</span>
          <kbd aria-hidden="true">⌘K</kbd>
        </button>
      </div>
    </aside>
  );
}

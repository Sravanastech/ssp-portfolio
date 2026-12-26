import type { ReactNode } from "react";
import { Monitor, Moon, Sun } from "lucide-react";
import { useParadigm } from "@/theme/ParadigmContext";
import { useTheme } from "@/theme/theme-context";
import { LOOK_IDS, LOOKS } from "@/looks/registry";
import type { ThemePreference } from "@/theme/themeConfig";
import { useMotionSetting } from "./useMotionSetting";

const THEMES: { id: ThemePreference; label: string; icon: ReactNode }[] = [
  { id: "light", label: "Light", icon: <Sun size={16} aria-hidden="true" /> },
  { id: "dark", label: "Dark", icon: <Moon size={16} aria-hidden="true" /> },
  {
    id: "system",
    label: "System",
    icon: <Monitor size={16} aria-hidden="true" />,
  },
];

/** Everyday looks a visitor can pick; Experience mode keeps its own switch. */
const CHOICES = LOOK_IDS.filter(
  (id) => LOOKS[id].status === "ready" && id !== "aether",
);

function centerOf(element: Element | null) {
  const rect = element?.getBoundingClientRect();
  return rect && (rect.width || rect.height)
    ? { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }
    : undefined;
}

/** Theme, Experience mode and motion sections plus reset; identical in every paradigm. */
export default function AppearanceControls() {
  const {
    paradigm,
    isAether,
    setParadigm,
    prefetchAether,
    season,
    seasonAvailable,
    setSeasonsOff,
    resetLook,
  } = useParadigm();
  const { themePreference, setThemePreference, resetTheme } = useTheme();
  const motion = useMotionSetting();

  const toggleExperience = (event: React.MouseEvent<HTMLButtonElement>) =>
    setParadigm(isAether ? "studio" : "aether", centerOf(event.currentTarget));

  const reset = (event: React.MouseEvent<HTMLButtonElement>) => {
    resetTheme();
    motion.set(false);
    resetLook(centerOf(event.currentTarget));
  };

  return (
    <div className="appearance-body">
      <section className="appearance-section">
        <h3 id="appearance-theme-label" className="appearance-label">
          Theme
        </h3>
        <div
          role="radiogroup"
          aria-labelledby="appearance-theme-label"
          className="appearance-segmented"
        >
          {THEMES.map(({ id, label, icon }) => (
            <label key={id} className="appearance-segment">
              <input
                type="radio"
                name="appearance-theme"
                value={id}
                checked={themePreference === id}
                onChange={() => setThemePreference(id)}
              />
              {icon}
              <span>{label}</span>
            </label>
          ))}
        </div>
      </section>

      {CHOICES.length > 1 && (
        <section className="appearance-section">
          <h3 id="appearance-look-label" className="appearance-label">
            Look
          </h3>
          <div
            role="radiogroup"
            aria-labelledby="appearance-look-label"
            className="appearance-looks"
          >
            {CHOICES.map((id) => (
              <label key={id} className="appearance-segment">
                <input
                  type="radio"
                  name="appearance-look"
                  value={id}
                  checked={paradigm === id}
                  onChange={(event) =>
                    setParadigm(id, centerOf(event.currentTarget.parentElement))
                  }
                />
                <span>{LOOKS[id].label}</span>
              </label>
            ))}
          </div>
        </section>
      )}

      {seasonAvailable && (
        <section className="appearance-section appearance-row">
          <div className="appearance-row-text">
            <h3 id="appearance-season-label" className="appearance-label">
              Seasonal touches
            </h3>
            <p id="appearance-season-hint" className="appearance-hint">
              Colours and weather for the time of year
            </p>
          </div>
          <button
            type="button"
            role="switch"
            className="appearance-switch"
            aria-checked={season !== null}
            aria-labelledby="appearance-season-label"
            aria-describedby="appearance-season-hint"
            onClick={() => setSeasonsOff(season !== null)}
          >
            <span className="appearance-switch-thumb" aria-hidden="true" />
          </button>
        </section>
      )}

      <section className="appearance-section appearance-row">
        <div className="appearance-row-text">
          <h3 id="appearance-experience-label" className="appearance-label">
            Experience mode
          </h3>
          <p id="appearance-experience-hint" className="appearance-hint">
            Cinematic version of this site
          </p>
        </div>
        <button
          type="button"
          role="switch"
          className="appearance-switch"
          aria-checked={isAether}
          aria-labelledby="appearance-experience-label"
          aria-describedby="appearance-experience-hint"
          onClick={toggleExperience}
          onPointerEnter={prefetchAether}
          onTouchStart={prefetchAether}
          onFocus={prefetchAether}
        >
          <span className="appearance-switch-thumb" aria-hidden="true" />
        </button>
      </section>

      <section className="appearance-section appearance-row">
        <div className="appearance-row-text">
          <h3 id="appearance-motion-label" className="appearance-label">
            Reduce motion
          </h3>
          <p id="appearance-motion-hint" className="appearance-hint">
            {motion.locked
              ? "Set by your device"
              : "Calms animations and transitions"}
          </p>
        </div>
        <button
          type="button"
          role="switch"
          className="appearance-switch"
          aria-checked={motion.reduced}
          aria-labelledby="appearance-motion-label"
          aria-describedby="appearance-motion-hint"
          disabled={motion.locked}
          onClick={() => motion.set(!motion.reduced)}
        >
          <span className="appearance-switch-thumb" aria-hidden="true" />
        </button>
      </section>

      <button type="button" className="appearance-reset" onClick={reset}>
        Reset to defaults
      </button>
    </div>
  );
}

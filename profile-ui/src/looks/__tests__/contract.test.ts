import { existsSync, readdirSync, readFileSync } from "node:fs";
import postcss, { type AtRule, type Rule } from "postcss";
import { describe, expect, it } from "vitest";
import type { LookModule } from "../lookModules";
import { isLookId, LOOK_IDS } from "../registry";

/** Class, keyframe and custom-property prefix each look owns. */
const PREFIXES: Record<string, string> = {
  pattern: "ps",
  transit: "tm",
  boxes: "bw",
  teletext: "tt",
  standard: "st",
};
const ids = readdirSync("src/looks").filter((id) =>
  existsSync(`src/looks/${id}/look-${id}.css`),
);
const modules = import.meta.glob<{ default: LookModule }>("../*/look-*.tsx", {
  eager: true,
});
const moduleOf = (id: string) => modules[`../${id}/look-${id}.tsx`]?.default;

// Stylesheets stay in the page after a visitor switches looks, so one careless selector
// would restyle every other look.
describe.each(ids)("%s look", (id) => {
  const prefix = PREFIXES[id];
  // Every stylesheet in the folder, because look-<id>.css may import helpers.
  const css = readdirSync(`src/looks/${id}`, { recursive: true })
    .map(String)
    .filter((file) => file.endsWith(".css"))
    .map((file) => readFileSync(`src/looks/${id}/${file}`, "utf8"))
    .join("\n");
  const root = postcss.parse(css);

  it("is registered and supplies every part", () => {
    expect(isLookId(id)).toBe(true);
    expect(prefix).toBeTruthy();
    const look = moduleOf(id);
    expect(look?.HeroStage).toBeTypeOf("function");
    expect(look?.ProjectArt).toBeTypeOf("function");
    expect(look?.signature).toBeTypeOf("function");
  });

  it("styles nothing outside itself", () => {
    const leaks: string[] = [];
    const scoped = `:root[data-paradigm="${id}"]`;
    root.walkRules((rule: Rule) => {
      const parent = rule.parent as AtRule | undefined;
      if (parent?.type === "atrule" && /keyframes$/.test(parent.name)) return;
      for (const selector of rule.selectors)
        if (!selector.startsWith(scoped) && !selector.startsWith(`.${prefix}-`))
          leaks.push(selector);
    });
    root.walkAtRules(/keyframes$/, (rule) => {
      if (!rule.params.startsWith(`${prefix}-`)) leaks.push(rule.params);
    });
    expect(leaks).toEqual([]);
  });

  it("responds to seasons, never loops and loads nothing remote", () => {
    expect(css).toContain("var(--season-ground");
    expect(css).toContain("var(--season-accent");
    expect(css).not.toMatch(/\binfinite\b/);
    expect(css).not.toMatch(/url\(\s*["']?(https?:)?\/\//);
  });
});

it("gives every look its own signature animation", () => {
  const signatures = ids.map((id) => moduleOf(id)?.signature);
  expect(new Set(signatures).size).toBe(ids.length);
});

it("every theme has a picture for the admin's Themes page", () => {
  for (const id of LOOK_IDS)
    expect(existsSync(`src/admin/themes/shots/${id}.webp`), id).toBe(true);
});

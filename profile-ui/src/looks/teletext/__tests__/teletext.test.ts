import { readFileSync } from "node:fs";
import postcss, { type AtRule } from "postcss";
import { afterEach, describe, expect, it } from "vitest";
import { ART, SCENE } from "../mosaicData";
import { mosaicPaths } from "../mosaicPaths";
import { pageNumber, registerProjects } from "../pages";
import { isDialKey } from "../useDial";

const press = (
  key: string,
  target: Element = document.body,
  extra: KeyboardEventInit = {},
) => {
  let result = false;
  const listen = (event: Event) => {
    result = isDialKey(event as KeyboardEvent);
  };
  document.addEventListener("keydown", listen);
  target.dispatchEvent(
    new KeyboardEvent("keydown", { key, bubbles: true, ...extra }),
  );
  document.removeEventListener("keydown", listen);
  return result;
};

afterEach(() => {
  document.body.innerHTML = "";
  registerProjects([]);
});

describe("page dialling", () => {
  it("accepts a plain digit on the page", () => {
    expect(press("1")).toBe(true);
    expect(press("a")).toBe(false);
  });

  it("ignores modified and repeated keys", () => {
    for (const extra of [
      { ctrlKey: true },
      { metaKey: true },
      { altKey: true },
      { shiftKey: true },
      { repeat: true },
    ])
      expect(press("1", document.body, extra)).toBe(false);
  });

  it("ignores typing in form fields and editable text", () => {
    document.body.innerHTML =
      '<input><textarea></textarea><select></select><div contenteditable="true"><b></b></div>';
    for (const selector of ["input", "textarea", "select", "b"])
      expect(press("1", document.querySelector(selector)!)).toBe(false);
  });

  it("stays quiet while a dialog or menu is open", () => {
    for (const role of ["dialog", "menu"]) {
      document.body.innerHTML = `<div role="${role}"></div>`;
      expect(press("1")).toBe(false);
    }
  });
});

describe("page numbers", () => {
  it("numbers projects by their order and sections by hundreds", () => {
    registerProjects(["/work/first/", "/work/second/"]);
    expect(pageNumber("/work/second")).toBe(102);
    expect(pageNumber("/about/")).toBe(300);
    expect(pageNumber("/work/unseen/")).toBe(200);
    expect(pageNumber("/nope")).toBe(404);
  });
});

describe("stylesheets", () => {
  // The shared contract reads only the entry file, so the imported ones are checked here.
  it("style nothing outside this look", () => {
    for (const file of ["home.css", "inner.css"]) {
      const css = readFileSync(`src/looks/teletext/${file}`, "utf8");
      postcss.parse(css).walkRules((rule) => {
        if (/keyframes$/.test((rule.parent as AtRule).name ?? "")) return;
        for (const selector of rule.selectors)
          expect(selector, file).toMatch(
            /^(:root\[data-paradigm="teletext"\]|\.tt-)/,
          );
      });
      expect(css, file).not.toMatch(/\binfinite\b/);
    }
  });
});

describe("mosaics", () => {
  const maps = {
    scene: SCENE,
    ...Object.fromEntries(Object.entries(ART).map(([k, v]) => [k, v.map])),
  };

  it("has rows of one width and only known colours", () => {
    for (const [name, map] of Object.entries(maps)) {
      expect(new Set(map.map((row) => row.length)).size, name).toBe(1);
      expect(map.join(""), name).toMatch(/^[.wycgmrb]+$/);
    }
  });

  it("merges runs into one path per colour covering every block", () => {
    for (const map of Object.values(maps)) {
      const paths = mosaicPaths(map);
      expect(paths.length).toBeLessThanOrEqual(7);
      let area = 0;
      for (const [, d] of paths)
        for (const [, w, h] of d.matchAll(/h(\d+)v(\d+)/g))
          area += Number(w) * Number(h);
      expect(area).toBe(map.join("").replace(/\./g, "").length);
    }
  });
});

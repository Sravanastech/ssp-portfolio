import { useLayoutEffect, useRef, useState } from "react";
import PrefetchLink from "@/components/PrefetchLink";
import { useSiteContent } from "@/content/siteContentContext";
import { projectPath } from "@/data/siteSettings";
import { prefersReducedMotion } from "@/lib/motion";
import type { LookModule } from "../lookModules";
import { ProjectArt } from "./art";
import { invertCopy } from "./invertCopy";
import { weightWave } from "./weightWave";

const ORDERS = [
  { id: "newest", label: "Newest", said: "Projects in newest order." },
  {
    id: "organization",
    label: "Organization",
    said: "Projects sorted by organization.",
  },
  {
    id: "technology",
    label: "Technology",
    said: "Projects sorted by technology.",
  },
] as const;
type Order = (typeof ORDERS)[number]["id"];

/** Every project as one dense, sortable index beside the introduction. */
function HeroStage() {
  const { caseStudies } = useSiteContent();
  const [order, setOrder] = useState<Order>("newest");
  const [said, setSaid] = useState("");
  const [active, setActive] = useState<string | null>(null);
  const list = useRef<HTMLUListElement>(null);
  const invert = useRef<HTMLDivElement>(null);
  /** Row positions from just before a re-order, so rows can glide from there. */
  const before = useRef<Map<string, number> | null>(null);

  const rows = [...caseStudies];
  if (order !== "newest")
    rows.sort((a, b) =>
      (order === "organization"
        ? a.organization
        : (a.technologies[0] ?? "")
      ).localeCompare(
        order === "organization" ? b.organization : (b.technologies[0] ?? ""),
      ),
    );

  const sortBy = (next: (typeof ORDERS)[number]) => {
    if (next.id === order) return;
    before.current = new Map(
      [...(list.current?.children ?? [])].map((row) => [
        (row as HTMLElement).dataset.id!,
        row.getBoundingClientRect().top,
      ]),
    );
    setActive(null);
    setOrder(next.id);
    setSaid(next.said);
  };

  useLayoutEffect(() => {
    const tops = before.current;
    before.current = null;
    if (!tops || prefersReducedMotion()) return;
    for (const row of list.current?.children ?? []) {
      const from = tops.get((row as HTMLElement).dataset.id!);
      if (from === undefined) continue;
      const by = from - row.getBoundingClientRect().top;
      if (by)
        row.animate?.(
          [{ transform: `translateY(${by}px)` }, { transform: "none" }],
          { duration: 360, easing: "cubic-bezier(0.22, 1, 0.36, 1)" },
        );
    }
  }, [order]);

  useLayoutEffect(() => {
    const layer = invert.current;
    if (!layer) return;
    const row = list.current?.querySelector<HTMLElement>("a[data-on]");
    invertCopy(layer, row ?? null);
    if (!row) return;
    const clear = () => setActive(null);
    window.addEventListener("resize", clear);
    return () => window.removeEventListener("resize", clear);
  }, [active]);

  return (
    <>
      <div className="st-preview" aria-hidden="true">
        {active && <ProjectArt id={active} />}
      </div>
      <nav className="st-index" aria-label="Project index">
        <div className="st-sort" role="group" aria-label="Order projects by">
          {ORDERS.map((item) => (
            <button
              key={item.id}
              type="button"
              aria-pressed={order === item.id}
              onClick={() => sortBy(item)}
            >
              {item.label}
            </button>
          ))}
        </div>
        <span className="st-said" role="status">
          {said}
        </span>
        <ul
          role="list"
          ref={list}
          data-key
          onPointerLeave={() => setActive(null)}
        >
          {rows.map((study, index) => (
            <li
              key={study.id}
              data-id={study.id}
              style={{ animationDelay: `${Math.min(index, 7) * 50}ms` }}
            >
              <PrefetchLink
                to={projectPath(study)}
                data-on={active === study.id || undefined}
                onPointerEnter={() => setActive(study.id)}
                onFocus={() => setActive(study.id)}
                onBlur={() => setActive(null)}
              >
                <span className="st-org">{study.organization}</span>
                {/* Long names carry a subtitle after a colon; the row needs the short part. */}
                <span className="st-name">{study.name.split(":")[0]}</span>
                <span className="st-role">{study.role}</span>
                <span className="st-tech">{study.technologies[0]}</span>
              </PrefetchLink>
            </li>
          ))}
        </ul>
      </nav>
      <div className="st-invert" ref={invert} aria-hidden="true" />
    </>
  );
}

export default {
  HeroStage,
  ProjectArt,
  signature: weightWave,
} satisfies LookModule;

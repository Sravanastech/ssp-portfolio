import { useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { Minus, Plus } from "lucide-react";
import PrefetchLink from "@/components/PrefetchLink";
import { useSiteContent } from "@/content/siteContentContext";
import { projectPath } from "@/data/siteSettings";
import type { CaseStudy } from "@/data/caseStudies";
import { Glyph } from "./pictograms";
import { placeCards } from "./placeCards";

/**
 * How each course is laid: height, how far its left end sits in, and the blank boxes before
 * and after the labelled one. The top courses lead with a blank box so the headline label
 * can overlap the wall without covering any print.
 */
const COURSES = [
  { height: 126, inset: 0, lead: 1.3, box: 5, tail: 1.6 },
  { height: 142, inset: 18, lead: 1.1, box: 5.6, tail: 1 },
  { height: 118, inset: 40, lead: 0.9, box: 4.8, tail: 2 },
  { height: 136, inset: 8, lead: 0, box: 5.4, tail: 2.2 },
  { height: 122, inset: 52, lead: 0.9, box: 5, tail: 1.3 },
  { height: 134, inset: 24, lead: 0, box: 6, tail: 1.8 },
];
/** A short list still has to build a wall. */
const MIN_COURSES = 6;

const shortName = (name: string) => name.split(":")[0];

function Construction() {
  return (
    <span className="bw-shell" aria-hidden="true">
      <span className="bw-base">
        <span className="bw-notch" />
      </span>
      <span className="bw-lid" />
    </span>
  );
}

const Blank = ({ grow }: { grow: number }) => (
  <span className="bw-blank" style={{ flexGrow: grow }} aria-hidden="true">
    <Construction />
  </span>
);

function Box({ study }: { study: CaseStudy }) {
  const [open, setOpen] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const card = `bw-card-${study.id}`;
  const name = shortName(study.name);
  return (
    <div
      className="bw-box"
      data-open={open || undefined}
      data-dismissed={dismissed || undefined}
      onPointerLeave={() => setDismissed(false)}
      onBlur={() => setDismissed(false)}
      onKeyDown={(event) => {
        if (event.key !== "Escape") return;
        setOpen(false);
        setDismissed(true);
      }}
    >
      <PrefetchLink
        className="bw-end"
        to={projectPath(study)}
        aria-describedby={card}
      >
        <Construction />
        <span className="bw-label">
          <span className="bw-print">
            <span className="bw-org">{study.organization}</span>
            <span className="bw-name">{name}</span>
          </span>
          <Glyph id={study.id} />
        </span>
      </PrefetchLink>
      <button
        type="button"
        className="bw-toggle"
        aria-expanded={open}
        aria-controls={card}
        aria-label={`Summary of ${name}`}
        onClick={() => {
          setOpen(!open);
          setDismissed(false);
        }}
      >
        {open ? <Minus aria-hidden="true" /> : <Plus aria-hidden="true" />}
      </button>
      <span className="bw-card" id={card}>
        {study.summary}
      </span>
    </div>
  );
}

/** Every project as one box in a stockroom wall. */
export default function BoxWall() {
  const { caseStudies } = useSiteContent();
  // A long list doubles up so the wall never grows past a couple of screens.
  const perCourse = caseStudies.length > 8 ? 2 : 1;
  const filled = Math.ceil(caseStudies.length / perCourse);
  const count = Math.max(MIN_COURSES, filled);
  const step = Math.min(90, 800 / count);
  const wall = useRef<HTMLElement>(null);

  useLayoutEffect(() => {
    const node = wall.current;
    if (!node) return;
    let width = -1;
    const place = () => {
      width = node.clientWidth;
      placeCards(node);
    };
    place();
    // Fonts change how long each label is.
    let live = true;
    void document.fonts?.ready.then(() => live && place());
    // Only width matters; a box opening changes the height.
    const observer =
      typeof ResizeObserver === "undefined"
        ? null
        : new ResizeObserver(() => node.clientWidth !== width && place());
    observer?.observe(node);
    return () => {
      live = false;
      observer?.disconnect();
    };
  }, [caseStudies]);

  return (
    <nav ref={wall} className="bw-wall" aria-label="Project boxes" data-key="">
      <ul role="list">
        {Array.from({ length: count }, (_, row) => {
          const course = COURSES[row % COURSES.length];
          const studies = caseStudies.slice(
            row * perCourse,
            (row + 1) * perCourse,
          );
          return (
            <li
              key={row}
              className="bw-course"
              data-blank={studies.length === 0 || undefined}
              data-pulled={row === 1 || undefined}
              aria-hidden={studies.length === 0 || undefined}
              style={
                {
                  "--h": `${course.height}px`,
                  "--inset": `${course.inset}px`,
                  "--delay": `${Math.round((count - 1 - row) * step)}ms`,
                } as CSSProperties
              }
            >
              {course.lead > 0 && <Blank grow={course.lead} />}
              {studies.length === 0 ? (
                <Blank grow={course.box} />
              ) : (
                studies.map((study) => <Box key={study.id} study={study} />)
              )}
              <Blank grow={course.tail} />
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

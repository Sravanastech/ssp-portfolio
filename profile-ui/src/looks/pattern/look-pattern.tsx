import { useState, type CSSProperties } from "react";
import PrefetchLink from "@/components/PrefetchLink";
import { useSiteContent } from "@/content/siteContentContext";
import { projectPath } from "@/data/siteSettings";
import type { LookModule } from "../lookModules";
import { pieceFor, type Piece } from "./pieces";
import { traceHeading } from "./traceHeading";

const lineColor = (index: number) => `var(--ps-line-${(index % 6) + 1})`;

const place = (piece: Piece, grow = 1) =>
  `translate(${piece.x} ${piece.y}) rotate(${piece.turn}) scale(${piece.scale * grow})`;

/** A dashed outline that plots itself: a solid mask stroke travels along the path. */
function CuttingLine({
  id,
  piece,
  transform,
  width,
}: {
  id: string;
  piece: Piece;
  transform: string;
  width: number;
}) {
  return (
    <g transform={transform}>
      <mask
        id={id}
        maskUnits="userSpaceOnUse"
        x="-300"
        y="-300"
        width="600"
        height="600"
      >
        <path className="ps-plot" d={piece.path} pathLength="1" />
        {piece.detail && (
          <path className="ps-plot" d={piece.detail} pathLength="1" />
        )}
      </mask>
      <g mask={`url(#${id})`}>
        <path
          d={piece.path + (piece.detail ?? "")}
          strokeWidth={width}
          strokeDasharray={piece.dash}
          vectorEffect="non-scaling-stroke"
        />
      </g>
    </g>
  );
}

/** Every project on one sheet. Choosing one keeps its line and lets the rest fade. */
function HeroStage() {
  const { caseStudies } = useSiteContent();
  const [active, setActive] = useState<string | null>(null);
  const chosen = caseStudies.findIndex((study) => study.id === active);

  return (
    <>
      <svg
        className="ps-paper"
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <path
          className="ps-paper-cut"
          d="M-2 0H81C80 15 85 26 100 30L95 100H-2Z"
          vectorEffect="non-scaling-stroke"
        />
        <path
          className="ps-paper-seam"
          d="M-2 2.4H78.6C78 17 83.5 28.6 97.4 32.4L93 97.6H-2"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
      <svg
        className="ps-sheet"
        viewBox="0 0 1440 640"
        preserveAspectRatio="xMaxYMid slice"
        aria-hidden="true"
        data-active={chosen >= 0 || undefined}
      >
        {caseStudies.map((study, index) => {
          const piece = pieceFor(study.id);
          return (
            <g
              key={study.id}
              className="ps-piece"
              style={{ "--i": index, color: lineColor(index) } as CSSProperties}
            >
              {[1, 1.055, 1.11].map((grow, size) => (
                <CuttingLine
                  key={grow}
                  id={`ps-${study.id}-${size}`}
                  piece={piece}
                  transform={place(piece, grow)}
                  width={size === 0 ? 3 : 1.5}
                />
              ))}
            </g>
          );
        })}
        {chosen >= 0 && (
          <g
            key={active}
            className="ps-chosen"
            style={{ color: lineColor(chosen) }}
          >
            <path
              className="ps-chosen-paper"
              d={pieceFor(caseStudies[chosen].id).path}
              transform={place(pieceFor(caseStudies[chosen].id))}
            />
            <CuttingLine
              id="ps-chosen-line"
              piece={pieceFor(caseStudies[chosen].id)}
              transform={place(pieceFor(caseStudies[chosen].id))}
              width={6}
            />
          </g>
        )}
      </svg>
      <nav className="ps-key" aria-label="Projects on this sheet">
        <ul role="list" onPointerLeave={() => setActive(null)}>
          {caseStudies.map((study, index) => (
            <li key={study.id}>
              <PrefetchLink
                to={projectPath(study)}
                onPointerEnter={() => setActive(study.id)}
                onFocus={() => setActive(study.id)}
                onBlur={() => setActive(null)}
                style={{ "--line": lineColor(index) } as CSSProperties}
              >
                <svg viewBox="0 0 120 10" aria-hidden="true">
                  <path
                    d="M0 5H120"
                    strokeDasharray={pieceFor(study.id).dash}
                  />
                </svg>
                <b>{study.organization}</b>
                {/* Long names carry a subtitle after a colon; the key needs the short part. */}
                <span>{study.name.split(":")[0]}</span>
              </PrefetchLink>
            </li>
          ))}
        </ul>
      </nav>
    </>
  );
}

/** The project's own piece, laid out for cutting. */
function ProjectArt({ id }: { id: string }) {
  const { caseStudies } = useSiteContent();
  const index = Math.max(
    0,
    caseStudies.findIndex((study) => study.id === id),
  );
  const piece = pieceFor(id);
  const label = `Illustration: the outline of ${piece.shape}.`;
  const turn = `rotate(${piece.turn / 2})`;
  return (
    <div className="project-art ps-art" style={{ color: lineColor(index) }}>
      <svg
        viewBox="-360 -250 720 500"
        role="img"
        aria-label={label}
        data-art={id}
      >
        <title>{label}</title>
        <g aria-hidden="true">
          <g transform={turn}>
            <path className="ps-art-paper" d={piece.path} />
            {[1.09, 1.18].map((grow) => (
              <path
                key={grow}
                d={piece.path}
                transform={`scale(${grow})`}
                strokeWidth="1.5"
                strokeDasharray={piece.dash}
                vectorEffect="non-scaling-stroke"
              />
            ))}
            <path
              className="ps-art-line"
              d={piece.path + (piece.detail ?? "")}
              strokeWidth="4"
              strokeDasharray={piece.dash}
            />
          </g>
          <path
            className="ps-grain"
            d="M-330 190V-190M-338-176L-330-190L-322-176M-338 176L-330 190L-322 176"
          />
        </g>
      </svg>
    </div>
  );
}

export default {
  HeroStage,
  ProjectArt,
  signature: traceHeading,
} satisfies LookModule;

import type { ReactElement } from "react";

/** One composition per project: flat blue and ink, large, cropped by the frame. */
interface Art {
  label: string;
  body: ReactElement;
}

/** The shared part: a square with a quarter disc taken out of it. */
const Part = ({ x, y, s }: { x: number; y: number; s: number }) => (
  <path
    d={`M${x} ${y}h${s}v${s * 0.35}a${s * 0.65} ${s * 0.65} 0 0 0 ${-s * 0.65} ${s * 0.65}H${x}Z`}
  />
);

const ARTS: Record<string, Art> = {
  "application-modernization": {
    label: "one large part, repeated exactly in smaller frames",
    body: (
      <>
        <g className="st-blue">
          <Part x={-40} y={-40} s={480} />
        </g>
        {[-20, 170, 360].map((y) =>
          [480, 670].map((x) => (
            <g key={`${x}-${y}`}>
              <rect className="st-ink" x={x} y={y} width="170" height="170" />
              <g className="st-blue">
                <Part x={x + 30} y={y + 30} s={110} />
              </g>
            </g>
          )),
        )}
      </>
    ),
  },
  "quality-inspection": {
    label: "a field of round produce with one held in a square gauge",
    body: (
      <>
        {[10, 250, 490].map((y) =>
          [40, 280, 760].map((x) => (
            <circle
              key={`${x}-${y}`}
              className="st-ink"
              cx={x}
              cy={y}
              r="104"
            />
          )),
        )}
        <circle className="st-ink" cx="520" cy="10" r="104" />
        <circle className="st-ink" cx="520" cy="490" r="104" />
        <circle className="st-blue" cx="520" cy="250" r="140" />
        <path
          className="st-ink"
          d="M344 74h100v28h-72v72h-28ZM696 74v100h-28v-72h-72V74ZM344 426V326h28v72h72v28ZM696 426H596v-28h72v-72h28Z"
        />
      </>
    ),
  },
  "workforce-modernization": {
    label: "a large clock face with working hours and leave as wedges",
    body: (
      <>
        <circle className="st-ink" cx="330" cy="330" r="360" />
        <path className="st-blue" d="M330 330V-30A360 360 0 0 1 642 510Z" />
        <path className="st-ground" d="M321 330V-30h18v360Z" />
        <rect className="st-blue" x="716" y="40" width="120" height="120" />
        <rect className="st-ink" x="716" y="180" width="120" height="120" />
      </>
    ),
  },
  "ecommerce-shopify-vue": {
    label: "many small squares halving in number into one large square",
    body: (
      <>
        <g className="st-ink">
          {Array.from({ length: 8 }, (_, i) => (
            <rect key={i} x="24" y={10 + i * 61} width="50" height="50" />
          ))}
          {Array.from({ length: 4 }, (_, i) => (
            <rect key={i} x="100" y={10 + i * 122} width="111" height="111" />
          ))}
          {[10, 254].map((y) => (
            <rect key={y} x="237" y={y} width="233" height="233" />
          ))}
        </g>
        <rect className="st-blue" x="496" y="10" width="478" height="478" />
      </>
    ),
  },
  "business-web-applications": {
    label: "two large blocks locked together like a joint",
    body: (
      <>
        <path
          className="st-ink"
          d="M-20 40H480v90H320v75h160v90H320v75h160v90H-20Z"
        />
        <path
          className="st-blue"
          d="M504 40h320v420H504v-90H344v-75h160v-90H344v-75h160Z"
        />
      </>
    ),
  },
  "this-site": {
    label:
      "this page in miniature: a headline and an index with one row chosen",
    body: (
      <>
        <path className="st-ink" d="M60 34h680v84H60ZM60 136h500v84H60Z" />
        <path
          className="st-ink"
          d="M280 260h460v10H280ZM280 316h460v10H280ZM280 428h460v10H280ZM280 484h460v10H280Z"
        />
        <rect className="st-blue" x="-20" y="344" width="840" height="66" />
        <path className="st-ink" d="M60 260h150v10H60ZM60 290h110v10H60Z" />
      </>
    ),
  },
};

const FALLBACK: Art = {
  label: "a half disc against a square",
  body: (
    <>
      <path className="st-blue" d="M400-20a270 270 0 0 1 0 540Z" />
      <rect className="st-ink" x="80" y="140" width="320" height="320" />
    </>
  ),
};

export function ProjectArt({ id }: { id: string }) {
  const art = ARTS[id] ?? FALLBACK;
  const label = `Illustration: ${art.label}.`;
  return (
    <div className="project-art st-art">
      <svg
        viewBox="0 0 800 500"
        preserveAspectRatio="xMidYMid slice"
        role="img"
        aria-label={label}
        data-art={id}
      >
        <title>{label}</title>
        <g aria-hidden="true">{art.body}</g>
      </svg>
    </div>
  );
}

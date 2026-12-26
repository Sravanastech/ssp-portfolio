import { useEffect } from "react";
import PrefetchLink from "@/components/PrefetchLink";
import { SiteText } from "@/content/SiteContent";
import { useSiteContent } from "@/content/siteContentContext";
import { projectPath } from "@/data/siteSettings";
import { pagePath } from "@/lib/pagePath";
import type { LookModule } from "../lookModules";
import Mosaic from "./Mosaic";
import { ART, SCENE } from "./mosaicData";
import { pageHunt } from "./pageHunt";
import { SECTION_PAGES, projectPage, registerProjects } from "./pages";
import { useDial, useDialSwitch } from "./useDial";

/** The picture, the numbered index and the four coloured keys. */
function HeroStage() {
  const { caseStudies } = useSiteContent();
  const keys = [
    {
      page: SECTION_PAGES["/work"],
      to: pagePath("/work"),
      name: <SiteText id="components.HeroSection.text.1" />,
    },
    {
      page: SECTION_PAGES["/about"],
      to: pagePath("/about"),
      name: <SiteText id="components.HeroSection.text.2" />,
    },
    {
      page: SECTION_PAGES["/contact"],
      to: pagePath("/contact"),
      name: <SiteText id="components.HeroSection.text.3" />,
    },
    { page: SECTION_PAGES["/resume"], to: "/resume", name: "Resume" },
  ];
  const dial = new Map<number, string>(keys.map((k) => [k.page, k.to]));
  caseStudies.forEach((study, index) =>
    dial.set(projectPage(index), projectPath(study)),
  );
  const [dialOn, toggleDial] = useDialSwitch();
  const digits = useDial(dial, dialOn);

  const paths = caseStudies.map(projectPath).join(" ");
  useEffect(() => registerProjects(paths.split(" ")), [paths]);

  return (
    <>
      <div className="tt-picture">
        <Mosaic
          map={SCENE}
          align="xMidYMax"
          fit="slice"
          label="Mosaic picture: a monitor showing code brackets, beside blocks stacked like a city skyline."
        />
      </div>
      <nav className="tt-index" aria-label="Project page index">
        <div className="tt-index-head">
          <span>Index</span>
          <button type="button" className="tt-hint" onClick={toggleDial}>
            Type a page number: {dialOn ? "on" : "off"}
          </button>
        </div>
        <ul role="list" data-key="">
          {caseStudies.map((study, index) => (
            <li key={study.id}>
              <PrefetchLink to={projectPath(study)}>
                <span className="tt-org">{study.organization}</span>
                <span className="tt-name">{study.name}</span>
                <span className="tt-leader" aria-hidden="true" />
                <span className="tt-num">{projectPage(index)}</span>
              </PrefetchLink>
            </li>
          ))}
        </ul>
      </nav>
      <nav className="tt-keys" aria-label="Teletext page keys">
        <ul role="list">
          {keys.map((key) => (
            <li key={key.page}>
              <PrefetchLink to={key.to}>
                <span>{key.name}</span>
                <span className="tt-num">{key.page}</span>
              </PrefetchLink>
            </li>
          ))}
        </ul>
      </nav>
      <p className="tt-dial" role="status" data-open={digits ? "" : undefined}>
        {digits && `P${digits.padEnd(3, "-")}`}
        {digits.length === 3 && !dial.has(Number(digits)) && " not listed"}
      </p>
    </>
  );
}

/** One object per project, built from mosaic blocks. */
function ProjectArt({ id }: { id: string }) {
  const art = ART[id] ?? ART.fallback;
  return (
    <div className="project-art tt-art">
      <Mosaic
        id={id}
        map={art.map}
        label={`Mosaic illustration of ${art.shape}.`}
      />
    </div>
  );
}

export default {
  HeroStage,
  ProjectArt,
  signature: pageHunt,
} satisfies LookModule;

import { useEffect, useRef } from "react";
import { decipherHeadingElement } from "@/lib/motion";
import { SiteText } from "@/content/SiteContent";
import { pagePath } from "@/lib/pagePath";
import { useSiteContent } from "@/content/siteContentContext";
import PrefetchLink from "@/components/PrefetchLink";
import { ArrowDown, ArrowUpRight } from "lucide-react";
import { useLookModule } from "@/looks/lookModules";
import { useParadigm } from "@/theme/ParadigmContext";
import SystemStudio from "./SystemStudio";

const DECIPHER_FLAG = "studio-name-deciphered";

interface HeroSectionProps {
  title?: string;
  description?: string;
}
export default function HeroSection({
  title,
  description,
}: HeroSectionProps = {}) {
  const { profile } = useSiteContent();
  const { paradigm } = useParadigm();
  const { HeroStage } = useLookModule(paradigm);
  const nameRef = useRef<HTMLSpanElement>(null);
  // Studio's signature moment: the name deciphers once per browser session, nowhere else.
  // Other looks bring their own signature through LookSignature.
  useEffect(() => {
    const node = nameRef.current;
    if (!node || paradigm !== "studio") return;
    try {
      if (window.sessionStorage.getItem(DECIPHER_FLAG)) return;
    } catch {
      return;
    }
    const delayMs = 250;
    const durationMs = 900;
    const stop = decipherHeadingElement(node, {
      delayMs,
      durationMs,
      lockHeight: false,
      announce: false,
    });
    const mark = window.setTimeout(() => {
      try {
        window.sessionStorage.setItem(DECIPHER_FLAG, "1");
      } catch {
        /* storage unavailable: the name simply plays again next visit */
      }
    }, delayMs + durationMs);
    return () => {
      window.clearTimeout(mark);
      stop();
    };
  }, [paradigm]);
  return (
    <section
      className="studio-hero"
      aria-label="Hero introduction and selected work"
    >
      <div className="studio-container">
        <div className="studio-hero-grid">
          <div className="studio-hero-copy">
            <div className="studio-rail-nav">
              <PrefetchLink to={pagePath("/work")}>
                <SiteText id="components.HeroSection.text.1" />
              </PrefetchLink>
              <PrefetchLink to={pagePath("/about")}>
                <SiteText id="components.HeroSection.text.2" />
              </PrefetchLink>
              <PrefetchLink to={pagePath("/contact")}>
                <SiteText id="components.HeroSection.text.3" />
              </PrefetchLink>
            </div>
            <h1>
              <span className="studio-hero-h1-name" ref={nameRef}>
                {profile.name}
              </span>{" "}
              {title ?? profile.headline}
            </h1>
            <p className="studio-hero-name">
              {profile.role} <SiteText id="components.HeroSection.text.4" />
              {profile.employer}
            </p>
            <p className="studio-hero-description">
              {description ?? profile.description}
            </p>
            <div className="studio-actions">
              <PrefetchLink
                to={pagePath("/work")}
                className="studio-button studio-button-light"
              >
                <SiteText id="components.HeroSection.text.5" />
                <ArrowUpRight size={20} aria-hidden="true" />
              </PrefetchLink>
              <PrefetchLink to="/resume" className="studio-hero-link">
                <SiteText id="components.HeroSection.text.9" />
                <ArrowUpRight size={18} aria-hidden="true" />
              </PrefetchLink>
              <PrefetchLink
                to={pagePath("/contact")}
                className="studio-hero-link"
              >
                <SiteText id="components.HeroSection.text.6" />
                <ArrowUpRight size={18} aria-hidden="true" />
              </PrefetchLink>
            </div>
          </div>
          {HeroStage ? <HeroStage /> : <SystemStudio />}
        </div>
        <div className="studio-hero-foot">
          <span>
            <SiteText id="components.HeroSection.text.7" />
          </span>
          <a href="#selected-work">
            <SiteText id="components.HeroSection.text.8" />
            <ArrowDown size={16} aria-hidden="true" />
          </a>
        </div>
        {/* A look with its own stage still keeps the workflow, just below the first screen. */}
        {HeroStage && <SystemStudio />}
      </div>
    </section>
  );
}

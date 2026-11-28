import { useEffect } from "react";
import { Link, useParams } from "react-router-dom";
import { trackEvent } from "@/lib/analytics";
import { pagePath } from "@/lib/pagePath";
import { projectPath, projectSlug } from "@/data/siteSettings";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import Breadcrumbs from "@/components/Breadcrumbs";
import ProjectArtwork from "@/components/ProjectArtwork";
import { useSiteContent } from "@/content/siteContentContext";
import ErrorPage from "./ErrorPage";
import "@/styles/pages.css";
import "@/styles/project-page.css";

export default function ProjectPage() {
  const { slug } = useParams<{ slug: string }>();
  const { caseStudies } = useSiteContent();
  const known = caseStudies.some((item) => projectSlug(item) === slug);
  useEffect(() => {
    if (!known || !slug) return;
    let sent = false;
    const onScroll = () => {
      const page = document.documentElement;
      const depth = (window.scrollY + window.innerHeight) / page.scrollHeight;
      if (sent || depth < 0.75) return;
      sent = true;
      trackEvent("case_study_scroll_75", { case_study: slug });
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [known, slug]);
  const index = caseStudies.findIndex((item) => projectSlug(item) === slug);
  if (index === -1) {
    return (
      <ErrorPage
        code="404"
        message="Project not found"
        redirectPath="/work"
        autoRedirect={false}
      />
    );
  }
  const study = caseStudies[index];
  const related = [1, 2].map(
    (offset) => caseStudies[(index + offset) % caseStudies.length],
  );
  return (
    <div className="studio-page project-page">
      <div className="studio-container">
        <header className="studio-page-intro project-intro">
          <Breadcrumbs
            items={[
              { label: "Home", path: "/" },
              { label: "Work", path: "/work" },
              { label: study.name },
            ]}
          />
          <h1 className="studio-page-heading">{study.name}</h1>
          <p className="studio-lede">{study.summary}</p>
          <dl className="project-meta">
            <div>
              <dt>Employer</dt>
              <dd>{study.organization}</dd>
            </div>
            <div>
              <dt>Role</dt>
              <dd>{study.role}</dd>
            </div>
          </dl>
          <ul className="project-stack" role="list" aria-label="Technologies">
            {study.technologies.map((technology) => (
              <li key={technology}>{technology}</li>
            ))}
          </ul>
        </header>
        <figure className="project-figure">
          <ProjectArtwork id={study.id} />
          <figcaption>{study.flowNote}</figcaption>
        </figure>
        <div className="project-body">
          <section aria-labelledby="project-problem">
            <h2 id="project-problem">Problem</h2>
            <p>{study.problem}</p>
          </section>
          <section aria-labelledby="project-contribution">
            <h2 id="project-contribution">My contribution</h2>
            <p>{study.contribution}</p>
          </section>
          <section aria-labelledby="project-outcome">
            <h2 id="project-outcome">Outcome</h2>
            <p>{study.outcome}</p>
          </section>
          {study.metrics && study.metrics.length > 0 && (
            <section aria-labelledby="project-metrics">
              <h2 id="project-metrics">Measured results</h2>
              <dl className="project-metrics">
                {study.metrics.map((metric) => (
                  <div key={metric.label}>
                    <dt>{metric.label}</dt>
                    <dd>
                      {metric.before && metric.after
                        ? `${metric.before} → ${metric.after}`
                        : (metric.after ?? metric.before)}
                    </dd>
                  </div>
                ))}
              </dl>
            </section>
          )}
          {study.decisions && study.decisions.length > 0 && (
            <section aria-labelledby="project-decisions">
              <h2 id="project-decisions">Key decisions</h2>
              <ol className="project-decisions" role="list">
                {study.decisions.map((decision) => (
                  <li key={decision.choice}>
                    <h3>{decision.choice}</h3>
                    <p>
                      <strong>Context.</strong> {decision.context}
                    </p>
                    <p>
                      <strong>Options.</strong> {decision.options}
                    </p>
                    <p>
                      <strong>Trade-off.</strong> {decision.tradeoff}
                    </p>
                  </li>
                ))}
              </ol>
            </section>
          )}
          {study.artifact && (
            <figure className="project-artifact">
              <img
                src={study.artifact.url}
                alt={study.artifact.alt ?? study.artifact.title}
                loading="lazy"
              />
              <figcaption>{study.artifact.title}</figcaption>
            </figure>
          )}
        </div>
        <section className="project-related" aria-labelledby="project-related">
          <h2 id="project-related">Related work</h2>
          <ul role="list">
            {related.map((item) => (
              <li key={item.id}>
                <Link to={projectPath(item)}>
                  <span className="project-related-org">
                    {item.organization}
                  </span>
                  <span className="project-related-name">{item.name}</span>
                  <span className="project-related-summary">
                    {item.summary}
                  </span>
                  <ArrowRight size={18} aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>
        </section>
        <section className="studio-section studio-closing">
          <div>
            <h2>Hiring for an engineering role?</h2>
            <p>Send an inquiry, or review the resume.</p>
          </div>
          <div className="project-cta">
            <Link to={pagePath("/contact")} className="studio-button">
              Get in touch
              <ArrowUpRight size={20} aria-hidden="true" />
            </Link>
            <Link to="/resume" className="studio-button-secondary">
              View resume
            </Link>
          </div>
        </section>
      </div>
    </div>
  );
}

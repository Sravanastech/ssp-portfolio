import { ArrowUpRight } from "lucide-react";
import { trackEvent } from "@/lib/analytics";
import { pagePath } from "@/lib/pagePath";
import PrefetchLink from "@/components/PrefetchLink";

/** One sentence and the two next steps a recruiter usually wants. Not used on Contact. */
export default function CtaBand({ placement }: { placement: string }) {
  return (
    <section
      className="studio-container studio-section studio-closing cta-band"
      aria-labelledby={`cta-${placement}-title`}
    >
      <div>
        <h2 id={`cta-${placement}-title`}>Hiring for an engineering role?</h2>
        <p>
          Tell me about the role and the team, or request my résumé to read
          first.
        </p>
      </div>
      <div className="cta-band-actions">
        <PrefetchLink
          to={pagePath("/contact")}
          className="studio-button"
          onClick={() =>
            trackEvent("cta_click", { action: "contact", placement })
          }
        >
          Get in touch
          <ArrowUpRight size={20} aria-hidden="true" />
        </PrefetchLink>
        <PrefetchLink
          to="/resume"
          className="studio-button-secondary"
          onClick={() =>
            trackEvent("cta_click", { action: "resume", placement })
          }
        >
          Request résumé
        </PrefetchLink>
      </div>
    </section>
  );
}

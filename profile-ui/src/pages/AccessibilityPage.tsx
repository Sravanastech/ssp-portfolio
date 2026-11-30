import { pagePath } from "@/lib/pagePath";
import { Link } from "react-router-dom";
import Breadcrumbs from "@/components/Breadcrumbs";
import BackToTop from "@/components/BackToTop";
import "@/styles/pages.css";

/**
 * Plain-language accessibility statement. The text is static on purpose: it describes how this
 * code base is built and tested, so it changes with the code, not through the content editor.
 */
export default function AccessibilityPage() {
  return (
    <>
      <div className="studio-page legal-page">
        <div className="studio-container">
          <Breadcrumbs
            items={[{ label: "Home", path: "/" }, { label: "Accessibility" }]}
          />
          <header className="studio-page-intro">
            <h1 className="studio-page-heading">Accessibility statement</h1>
          </header>
          <div className="studio-prose legal-prose">
            <p>
              I want this site to work for everyone who visits it. My target is
              WCAG 2.2 level AA. That is a target, not a certificate: I have not
              claimed formal conformance.
            </p>
            <h2>What I build in</h2>
            <ul>
              <li>
                Every page works with a keyboard alone, with a visible focus
                outline and a skip link to the main content.
              </li>
              <li>
                Headings, landmarks and link text describe where you are and
                where a link goes.
              </li>
              <li>
                Text and controls are checked for color contrast in both the
                light and the dark palette.
              </li>
              <li>
                The site respects your system setting for reduced motion. You
                can also switch motion off in the appearance settings.
              </li>
              <li>
                Pages are readable without JavaScript, and the layout adapts to
                small screens and to zoomed text.
              </li>
            </ul>
            <h2>How it is tested</h2>
            <ul>
              <li>
                Automated axe-core checks run in the end-to-end tests on the
                public pages, in both palettes and on phone and desktop sizes.
              </li>
              <li>
                A Lighthouse accessibility score of at least 95 is a gate in the
                build pipeline for the home, work and about pages.
              </li>
              <li>
                I use the keyboard and a reduced-motion setting while building
                new pages.
              </li>
            </ul>
            <p>
              Automated tools catch only part of the problems. Real use finds
              the rest, which is why I would like to hear from you.
            </p>
            <h2>Known limits</h2>
            <ul>
              <li>
                The optional Experience composition is more visual and uses more
                motion than the default Studio composition. If it gets in your
                way, switch back to Studio in the appearance settings.
              </li>
              <li>
                The contact form uses Cloudflare Turnstile and sign-in uses
                Auth0. Both are third-party components, and I do not control
                their markup.
              </li>
              <li>
                Diagrams on the work pages are illustrations. The text around
                them carries the same information.
              </li>
            </ul>
            <h2>Tell me about a barrier</h2>
            <p>
              If something here is hard to use, please{" "}
              <Link to={pagePath("/contact")}>send me a message</Link> with the
              page and what happened. I will read it and fix what I can.
            </p>
          </div>
        </div>
      </div>
      <BackToTop />
    </>
  );
}

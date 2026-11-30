import { SiteText } from "@/content/SiteContent";
import { pagePath } from "@/lib/pagePath";
import { Link } from "react-router-dom";
import Breadcrumbs from "@/components/Breadcrumbs";
import BackToTop from "@/components/BackToTop";
import { openConsent } from "@/lib/analytics";
import "@/styles/pages.css";
import "@/styles/consent.css";

export default function PrivacyPage() {
  return (
    <>
      <div className="studio-page legal-page">
        <div className="studio-container">
          <Breadcrumbs
            items={[{ label: "Home", path: "/" }, { label: "Privacy Policy" }]}
          />
          <header className="studio-page-intro">
            <h1 className="studio-page-heading">
              <SiteText id="pages.PrivacyPage.text.2" />
            </h1>
          </header>
          <div className="studio-prose legal-prose">
            <p>
              <SiteText id="pages.PrivacyPage.text.3" />
            </p>
            <h2>
              <SiteText id="pages.PrivacyPage.text.4" />
            </h2>
            <p>
              <SiteText id="pages.PrivacyPage.text.5" />
            </p>
            <p>
              <SiteText id="pages.PrivacyPage.text.6" />{" "}
              <a href="https://www.cloudflare.com/privacypolicy/">
                <SiteText id="pages.PrivacyPage.text.7" />
              </a>
              <SiteText id="pages.PrivacyPage.text.8" />
            </p>
            <h2>
              <SiteText id="pages.PrivacyPage.text.9" />
            </h2>
            <p>
              <SiteText id="pages.PrivacyPage.text.10" />
            </p>
            <h2>
              <SiteText id="pages.PrivacyPage.text.11" />
            </h2>
            <p>
              <SiteText id="pages.PrivacyPage.text.12" />
            </p>
            <h2>
              <SiteText id="pages.PrivacyPage.text.13" />
            </h2>
            <p>
              <SiteText id="pages.PrivacyPage.text.14" />
            </p>
            <ul>
              <li>
                <SiteText id="pages.PrivacyPage.text.22" />
              </li>
              <li>
                <SiteText id="pages.PrivacyPage.text.23" />
              </li>
              <li>
                <SiteText id="pages.PrivacyPage.text.24" />
              </li>
              <li>
                <SiteText id="pages.PrivacyPage.text.25" />{" "}
                <button
                  type="button"
                  className="consent-link"
                  onClick={openConsent}
                >
                  <SiteText id="pages.PrivacyPage.text.26" />
                </button>
              </li>
              <li>
                <SiteText id="pages.PrivacyPage.text.27" />
              </li>
              <li>
                <SiteText id="pages.PrivacyPage.text.28" />{" "}
                <a href="https://policies.google.com/privacy">
                  <SiteText id="pages.PrivacyPage.text.29" />
                </a>
                .
              </li>
            </ul>
            <p>
              <SiteText id="pages.PrivacyPage.text.30" />
            </p>
            <h2>5. Performance and error reports</h2>
            <p>
              Your browser sends this site a small report about how a page
              performed and about any error it hit. The reports go to this
              site&apos;s own server, not to a third party.
            </p>
            <ul>
              <li>
                Sent: page speed measurements (loading, responsiveness and
                layout shift), the text, file name and line of a JavaScript
                error with a shortened stack trace, the page path without its
                query string or fragment, whether the device is a phone or a
                desktop, and the version of the site that was running. When the
                server itself fails, it also records the error type and the path
                that was requested.
              </li>
              <li>
                Not sent or stored: cookies, identifiers of any kind, your IP
                address, anything you type into a form, or your sign-in
                identity. Email addresses and long runs of digits are removed
                from error text before it is saved. To limit abuse, the server
                briefly counts requests in memory using a salted hash of your
                address; the hash is never saved.
              </li>
              <li>Retention: reports are deleted after 30 days.</li>
              <li>
                Your signal: if your browser sends Global Privacy Control or Do
                Not Track, the site sends no reports at all.
              </li>
            </ul>
            <p>
              I use these reports only to find and fix slow pages and bugs. They
              are not used for advertising or profiling.
            </p>
            <h2>
              <SiteText id="pages.PrivacyPage.text.15" />
            </h2>
            <p>
              <SiteText id="pages.PrivacyPage.text.16" />
            </p>
            <h2>
              <SiteText id="pages.PrivacyPage.text.17" />
            </h2>
            <p>
              <SiteText id="pages.PrivacyPage.text.18" />
            </p>
            <p>
              <SiteText id="pages.PrivacyPage.text.19" />{" "}
              <Link to={pagePath("/contact")}>
                <SiteText id="pages.PrivacyPage.text.20" />
              </Link>
              <SiteText id="pages.PrivacyPage.text.21" />
            </p>
          </div>
        </div>
      </div>
      <BackToTop />
    </>
  );
}

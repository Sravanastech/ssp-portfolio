import type React from "react";
import { Component, lazy, Suspense } from "react";
import { X } from "lucide-react";
import { MemoryRouter, UNSAFE_LocationContext } from "react-router-dom";
import { SnapshotProvider } from "@/content/SiteContent";
import type { SiteContent } from "@/content/siteContentContext";
import { previewRoute, type PageName } from "./outline";

const Home = lazy(() => import("@/pages/HomePage"));
const About = lazy(() => import("@/pages/AboutPage"));
const Work = lazy(() => import("@/pages/WorkPage"));
const Contact = lazy(() => import("@/pages/ContactPage"));
const PAGE = { Home, About, Work, Contact, Global: Home };

/**
 * Compact preview-only error boundary. It sits outside the inert preview body so its
 * retry button is clickable, and clears itself when the content or page changes.
 */
class PreviewBoundary extends Component<
  { content: unknown; page: string; children: React.ReactNode },
  { failed: boolean; content: unknown; page: string }
> {
  state = {
    failed: false,
    content: this.props.content,
    page: this.props.page,
  };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  static getDerivedStateFromProps(
    props: { content: unknown; page: string },
    state: { content: unknown; page: string },
  ) {
    return props.content !== state.content || props.page !== state.page
      ? { failed: false, content: props.content, page: props.page }
      : null;
  }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div role="alert" className="field-error">
        <p>This draft could not be rendered in the preview.</p>
        <button
          type="button"
          className="studio-button-secondary"
          onClick={() => this.setState({ failed: false })}
        >
          Try again
        </button>
      </div>
    );
  }
}

const makeInert = (el: HTMLDivElement | null) => el?.setAttribute("inert", "");

/** The real public page, rendered with the assembled draft content. Read-only. */
export default function PreviewPane({
  page,
  content,
  error,
  onClose,
}: {
  page: PageName;
  content?: Record<string, unknown>;
  error: boolean;
  onClose?: () => void;
}) {
  const Page = PAGE[page];
  return (
    <aside
      className="studio-preview"
      aria-label={`Preview of the ${page} page`}
    >
      <div className="studio-preview-head">
        <p>Preview · saved draft{page === "Global" ? " (home page)" : ""}</p>
        {onClose && (
          <button
            type="button"
            className="studio-icon-btn studio-icon-btn--sm"
            aria-label="Hide preview"
            onClick={onClose}
          >
            <X size={16} aria-hidden="true" />
          </button>
        )}
      </div>
      {error && (
        <p role="alert" className="field-error">
          Could not load the preview.
        </p>
      )}
      {!content && !error && <p role="status">Loading preview…</p>}
      {content && (
        <PreviewBoundary content={content} page={page}>
          <div ref={makeInert} className="studio-preview-body">
            <SnapshotProvider content={content as unknown as SiteContent}>
              {/* The admin already runs inside a router; clearing the location context lets the
                  preview own an isolated in-memory router instead of tripping React Router's
                  "router inside a router" guard. */}
              <UNSAFE_LocationContext.Provider
                value={
                  null as unknown as React.ContextType<
                    typeof UNSAFE_LocationContext
                  >
                }
              >
                <MemoryRouter initialEntries={[previewRoute(page)]}>
                  <Suspense fallback={<p role="status">Loading preview…</p>}>
                    <Page />
                  </Suspense>
                </MemoryRouter>
              </UNSAFE_LocationContext.Provider>
            </SnapshotProvider>
          </div>
        </PreviewBoundary>
      )}
    </aside>
  );
}

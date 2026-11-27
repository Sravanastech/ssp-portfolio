import { lazy, Suspense, useEffect, useRef } from "react";
import { X } from "lucide-react";
import { MemoryRouter } from "react-router-dom";
import { SnapshotProvider } from "@/content/SiteContent";
import type { SiteContent } from "@/content/siteContentContext";
import ErrorBoundary from "@/components/ErrorBoundary";
import { previewRoute, type PageName } from "./outline";

const Home = lazy(() => import("@/pages/HomePage"));
const About = lazy(() => import("@/pages/AboutPage"));
const Work = lazy(() => import("@/pages/WorkPage"));
const Contact = lazy(() => import("@/pages/ContactPage"));
const PAGE = { Home, About, Work, Contact, Global: Home };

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
  const body = useRef<HTMLDivElement>(null);
  useEffect(() => {
    body.current?.setAttribute("inert", "");
  }, [content, page]);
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
        <div ref={body} className="studio-preview-body">
          <ErrorBoundary>
            <SnapshotProvider content={content as unknown as SiteContent}>
              <MemoryRouter initialEntries={[previewRoute(page)]}>
                <Suspense fallback={<p role="status">Loading preview…</p>}>
                  <Page />
                </Suspense>
              </MemoryRouter>
            </SnapshotProvider>
          </ErrorBoundary>
        </div>
      )}
    </aside>
  );
}

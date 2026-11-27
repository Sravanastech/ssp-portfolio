import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { AlertCircle, CheckCircle2, Eye, Loader2, Rocket } from "lucide-react";
import { studioApi } from "@/api/studioApi";
import { useAdmin } from "@/admin/AdminContext";
import CollectionEditor from "./CollectionEditor";
import { usePageActions, usePageTabs } from "@/admin/layout/PageActions";
import ErrorSummary from "./ErrorSummary";
import HistoryDrawer from "./HistoryDrawer";
import {
  buildOutline,
  findSection,
  PAGES,
  sectionPath,
  type Section,
} from "./outline";
import PreviewPane from "./PreviewPane";
import { ReleaseStrip, ReleasesDrawer } from "./ReleaseUi";
import ReviewDialog from "./ReviewDialog";
import SaveBar from "./SaveBar";
import {
  sectionDirty,
  sectionPending,
  SingletonEditor,
  TextEditor,
} from "./SectionEditors";
import { useReleases } from "./useReleases";
import { useStudio } from "./useStudio";
import "@/styles/studio.css";

const ROUTE = /^\/admin\/content(?:\/([^/]+)\/([^/]+))?\/?$/;
const PREVIEW_KEY = "studio-preview-width";
const PREVIEW_MIN = 280;
const PREVIEW_MAX = 760;
const PREVIEW_STEP = 24;

function readPreviewWidth(): number {
  try {
    const n = Number(localStorage.getItem(PREVIEW_KEY));
    if (n >= PREVIEW_MIN && n <= PREVIEW_MAX) return n;
  } catch {
    /* default width */
  }
  return 440;
}

/** Site Studio: outline of pages and sections, generic forms, save bar, publish flow, preview. */
export default function StudioPage() {
  const { me, getToken, refreshSummary } = useAdmin();
  const location = useLocation();
  const navigate = useNavigate();
  const canPublish = me.permissions.includes("content.publish");
  const studio = useStudio(getToken);
  const releases = useReleases(getToken);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [releasesOpen, setReleasesOpen] = useState(false);
  const [history, setHistory] = useState<{ id: string; title: string }>();
  const [preview, setPreview] = useState(false);
  const [previewData, setPreviewData] = useState<Record<string, unknown>>();
  const [previewError, setPreviewError] = useState(false);
  const [live, setLive] = useState("");
  const { reload } = studio;

  useEffect(() => {
    void reload();
  }, [reload]);

  const outline = useMemo(() => buildOutline(studio.schemas), [studio.schemas]);
  const m = ROUTE.exec(location.pathname);
  const section = findSection(outline, m?.[1], m?.[2]);

  // Draft preview: refetched when opened and after each save/restore.
  const { saveSeq, blocks } = studio;
  const pendingSig = blocks.map((b) => `${b.id}:${b.version}`).join();
  useEffect(() => {
    if (!preview) return;
    let alive = true;
    (async () => {
      try {
        const r = await studioApi.preview(await getToken());
        if (alive) {
          setPreviewData(r.content);
          setPreviewError(false);
        }
      } catch {
        if (alive) setPreviewError(true);
      }
    })();
    return () => {
      alive = false;
    };
  }, [preview, saveSeq, pendingSig, getToken]);

  // Leave guard: reload/close tab and in-app links away from the studio.
  const dirty = studio.dirtyCount > 0;
  useEffect(() => {
    if (!dirty) return;
    const beforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    const onClick = (e: MouseEvent) => {
      const a = (e.target as Element | null)?.closest?.("a[href]");
      if (!a || a.closest("[data-studio-root]")) return;
      const href = a.getAttribute("href") ?? "";
      if (!href.startsWith("/") || a.getAttribute("target") === "_blank")
        return;
      if (!window.confirm("You have unsaved changes. Leave without saving?")) {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    window.addEventListener("beforeunload", beforeUnload);
    document.addEventListener("click", onClick, true);
    return () => {
      window.removeEventListener("beforeunload", beforeUnload);
      document.removeEventListener("click", onClick, true);
    };
  }, [dirty]);

  // Preview pane width (px): resizable by drag or keyboard, remembered per browser.
  const [previewW, setPreviewW] = useState(readPreviewWidth);
  const workspace = useRef<HTMLDivElement>(null);
  const setWidth = useCallback((w: number) => {
    const max = Math.max(
      PREVIEW_MIN,
      Math.min(
        PREVIEW_MAX,
        (workspace.current?.clientWidth ?? 1200) - 240 - 360,
      ),
    );
    const next = Math.round(Math.min(max, Math.max(PREVIEW_MIN, w)));
    setPreviewW(next);
    try {
      localStorage.setItem(PREVIEW_KEY, String(next));
    } catch {
      /* width is simply not remembered */
    }
  }, []);

  // Page header slots: Preview/Releases actions and the Home/Work/About/Contact/Global tabs.
  const headerActions = useMemo(
    () => (
      <>
        <button
          type="button"
          className="studio-button-secondary"
          aria-pressed={preview}
          onClick={() => setPreview((v) => !v)}
        >
          <Eye size={16} aria-hidden="true" /> Preview
        </button>
        <button
          type="button"
          className="studio-button-secondary"
          onClick={() => setReleasesOpen(true)}
        >
          <Rocket size={16} aria-hidden="true" /> Releases
        </button>
      </>
    ),
    [preview],
  );
  usePageActions(headerActions);
  const activePage = findSection(outline, m?.[1], m?.[2])?.page;
  const pendingKey = PAGES.map((p) =>
    outline
      .filter((s) => s.page === p)
      .some((s) => sectionDirty(studio, s) || sectionPending(studio, s))
      ? "1"
      : "0",
  ).join("");
  // React Compiler memoizes this on outline/activePage/pendingKey.
  const headerTabs = activePage ? (
    <nav aria-label="Pages" className="studio-pages">
      {PAGES.map((p, i) => {
        const first = outline.find((s) => s.page === p);
        if (!first) return null;
        return (
          <Link
            key={p}
            to={sectionPath(first)}
            className="studio-page-tab"
            aria-current={p === activePage ? "page" : undefined}
          >
            {p}
            {pendingKey[i] === "1" && (
              <span
                className="studio-dot"
                role="img"
                aria-label="has changes"
              />
            )}
          </Link>
        );
      })}
    </nav>
  ) : null;
  usePageTabs(headerTabs);

  const openHistory = useCallback(
    (id: string, title: string) => setHistory({ id, title }),
    [],
  );

  if (studio.load.phase === "loading")
    return (
      <p role="status" className="ops-loading">
        <Loader2 className="ops-spinner" size={18} aria-hidden="true" />
        Loading the studio…
      </p>
    );
  if (studio.load.phase === "error")
    return (
      <div role="alert" className="page-notice page-notice--error">
        <AlertCircle size={20} aria-hidden="true" />
        <span>{studio.load.message}</span>
        <button
          type="button"
          className="studio-button-secondary"
          onClick={() => void studio.reload()}
        >
          Try again
        </button>
      </div>
    );
  if (!m) return <Navigate to="/admin/content" replace />;
  if (!section) {
    const first = outline[0];
    return first ? (
      <Navigate to={sectionPath(first)} replace />
    ) : (
      <p>Nothing to edit yet.</p>
    );
  }

  const pageSections = outline.filter((s) => s.page === section.page);
  const schema = section.type ? studio.schemaOf(section.type) : undefined;
  const dot = (s: Section) => sectionDirty(studio, s);
  function goFromSummary(key: string, path: string) {
    const type =
      studio.blocks.find((b) => b.id === key)?.type ??
      studio.edits.newBlocks[key]?.type;
    const target =
      outline.find((s) => s.type && s.type === type) ??
      outline.find((s) => s.keys?.includes(path));
    if (target && target.id !== section?.id) navigate(sectionPath(target));
    const id = `f-${key}-${path.replace(/\./g, "-")}`;
    window.setTimeout(() => document.getElementById(id)?.focus(), 80);
  }

  return (
    <div className="studio-root" data-studio-root>
      {(!canPublish || studio.notice || releases.releases[0]) && (
        <div className="studio-notices">
          {!canPublish && (
            <p className="page-notice studio-banner" role="note">
              <CheckCircle2 size={20} aria-hidden="true" />
              <span>Owner publishes your changes. You can edit and save.</span>
            </p>
          )}
          {studio.notice && (
            <p
              role={studio.notice.kind === "error" ? "alert" : "status"}
              className={`page-notice${studio.notice.kind === "error" ? " page-notice--error" : ""}`}
            >
              <span>{studio.notice.text}</span>
            </p>
          )}
          <ReleaseStrip
            release={releases.releases[0]}
            canPublish={canPublish}
            onRetry={(id) => {
              void (async () => {
                try {
                  await studioApi.rollback(await getToken(), id);
                  void releases.refresh();
                } catch (e) {
                  studio.setNotice({
                    kind: "error",
                    text: e instanceof Error ? e.message : "Retry failed.",
                  });
                }
              })();
            }}
          />
        </div>
      )}

      <div
        ref={workspace}
        className={`studio-workspace${preview ? " studio-workspace--preview" : ""}`}
        style={{ "--studio-preview-w": `${previewW}px` } as React.CSSProperties}
      >
        <nav aria-label={`${section.page} sections`} className="studio-outline">
          <p className="admin-nav-heading">{section.page}</p>
          <ul>
            {pageSections.map((s) => (
              <li key={s.id}>
                <Link
                  to={sectionPath(s)}
                  className="admin-nav-link"
                  aria-current={s.id === section.id ? "page" : undefined}
                >
                  {s.label}
                  {dot(s) && (
                    <span
                      className="studio-dot"
                      role="img"
                      aria-label="unsaved changes"
                    />
                  )}
                  {!dot(s) && sectionPending(studio, s) && (
                    <span
                      className="studio-dot studio-dot--pending"
                      role="img"
                      aria-label="saved, not live"
                    />
                  )}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <div className="studio-editor">
          <div className="studio-editor-inner">
            <div className="studio-select-wrap">
              <label className="sr-only" htmlFor="studio-section-select">
                Go to section
              </label>
              <select
                id="studio-section-select"
                className="field-input studio-select"
                value={sectionPath(section)}
                onChange={(e) => navigate(e.target.value)}
              >
                {PAGES.map((p) => (
                  <optgroup key={p} label={p}>
                    {outline
                      .filter((s) => s.page === p)
                      .map((s) => (
                        <option key={sectionPath(s)} value={sectionPath(s)}>
                          {s.label}
                          {dot(s) ? " ●" : ""}
                        </option>
                      ))}
                  </optgroup>
                ))}
              </select>
            </div>
            <ErrorSummary studio={studio} onPick={goFromSummary} />
            <p id="studio-live" role="status" className="sr-only">
              {live}
            </p>
            {section.keys ? (
              <TextEditor
                studio={studio}
                section={section}
                onHistory={openHistory}
              />
            ) : schema && schema["x-studio"].shape === "object" ? (
              <SingletonEditor
                studio={studio}
                schema={schema}
                onHistory={openHistory}
              />
            ) : schema ? (
              <CollectionEditor
                key={schema["x-studio"].type}
                studio={studio}
                schema={schema}
                fixed={schema["x-studio"].shape !== "item"}
                onHistory={openHistory}
                announce={setLive}
              />
            ) : null}
          </div>
        </div>

        {preview && (
          <>
            <div
              role="separator"
              aria-orientation="vertical"
              aria-label="Resize preview"
              aria-valuemin={PREVIEW_MIN}
              aria-valuemax={PREVIEW_MAX}
              aria-valuenow={previewW}
              tabIndex={0}
              className="studio-resizer"
              onPointerDown={(e) => {
                e.preventDefault();
                const el = e.currentTarget;
                el.setPointerCapture(e.pointerId);
                const right =
                  workspace.current?.getBoundingClientRect().right ?? 0;
                const move = (ev: PointerEvent) => setWidth(right - ev.clientX);
                const up = () => {
                  el.removeEventListener("pointermove", move);
                  el.removeEventListener("pointerup", up);
                  el.removeEventListener("pointercancel", up);
                };
                el.addEventListener("pointermove", move);
                el.addEventListener("pointerup", up);
                el.addEventListener("pointercancel", up);
              }}
              onKeyDown={(e) => {
                // The handle sits left of the pane: Left grows it, Right shrinks it.
                const step = e.shiftKey ? PREVIEW_STEP * 3 : PREVIEW_STEP;
                if (e.key === "ArrowLeft") setWidth(previewW + step);
                else if (e.key === "ArrowRight") setWidth(previewW - step);
                else if (e.key === "Home") setWidth(PREVIEW_MIN);
                else if (e.key === "End") setWidth(PREVIEW_MAX);
                else return;
                e.preventDefault();
              }}
            />
            <PreviewPane
              page={section.page}
              content={previewData}
              error={previewError}
              onClose={() => setPreview(false)}
            />
          </>
        )}
      </div>

      <SaveBar
        studio={studio}
        canPublish={canPublish}
        onPublish={() => setReviewOpen(true)}
      />

      <ReviewDialog
        open={reviewOpen}
        onOpenChange={setReviewOpen}
        studio={studio}
        getToken={getToken}
        onPublished={() => {
          setReviewOpen(false);
          void studio.refreshBlocks();
          void releases.refresh();
          refreshSummary?.();
          studio.setNotice({ kind: "ok", text: "Publishing started." });
        }}
      />
      <ReleasesDrawer
        open={releasesOpen}
        onOpenChange={setReleasesOpen}
        releases={releases.releases}
        canPublish={canPublish}
        getToken={getToken}
        onDone={() => {
          setReleasesOpen(false);
          void releases.refresh();
        }}
      />
      <HistoryDrawer
        target={history}
        onClose={() => setHistory(undefined)}
        studio={studio}
        getToken={getToken}
      />
    </div>
  );
}

import AdminFooterBar from "@/admin/layout/AdminFooterBar";
import type { StudioModel } from "./useStudio";

/** Studio save/publish actions in the fixed full-width footer bar. */
export default function SaveBar({
  studio,
  canPublish,
  onPublish,
}: {
  studio: StudioModel;
  canPublish: boolean;
  onPublish: () => void;
}) {
  const n = studio.dirtyCount;
  const p = studio.pendingCount;
  return (
    <AdminFooterBar label="Save and publish">
      <div className="studio-bar-group studio-bar-group--status">
        <p className="studio-bar-state" aria-live="polite">
          {n > 0 ? (
            <>
              <span className="studio-dot" aria-hidden="true" />
              {n} unsaved {n === 1 ? "change" : "changes"}
            </>
          ) : (
            "No unsaved changes"
          )}
        </p>
        <p className="studio-bar-state studio-bar-state--live">
          {p} {p === 1 ? "change" : "changes"} not live
        </p>
      </div>
      <div className="studio-bar-group studio-bar-group--actions">
        <button
          type="button"
          className="studio-button-secondary"
          disabled={n === 0 || studio.saving}
          onClick={() => {
            if (window.confirm("Discard all unsaved changes?"))
              void studio.discard();
          }}
        >
          Discard
        </button>
        <button
          type="button"
          className="studio-button"
          disabled={n === 0 || studio.saving}
          onClick={() => void studio.save()}
        >
          {studio.saving ? "Saving…" : "Save"}
        </button>
        <button
          type="button"
          className="studio-button studio-button--publish"
          disabled={p === 0 || !canPublish}
          title={canPublish ? undefined : "Only the owner can publish"}
          onClick={onPublish}
        >
          Publish…
        </button>
      </div>
    </AdminFooterBar>
  );
}

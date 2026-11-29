import { lazy, Suspense } from "react";
import { useAdmin } from "@/admin/AdminContext";
import Forbidden from "@/admin/Forbidden";
import "@/styles/pages.css";

const StudioPage = lazy(() => import("@/admin/studio/StudioPage"));

/** /admin/content/*: the Studio (the only content editor; the raw JSON editor is gone). */
export default function ContentPage() {
  const { me } = useAdmin();
  const canEdit = me.permissions.includes("content.edit");
  return (
    <div className="admin-content-wrap">
      <div className="admin-content-inner">
        {!canEdit ? (
          <Forbidden />
        ) : (
          <Suspense
            fallback={
              <p role="status" className="ops-loading">
                Loading…
              </p>
            }
          >
            <StudioPage />
          </Suspense>
        )}
      </div>
    </div>
  );
}

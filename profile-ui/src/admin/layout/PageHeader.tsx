import { useLocation } from "react-router-dom";
import { usePageSlots } from "./PageActions";
import { routeMeta } from "./routeMeta";

/** Breadcrumb, title, and the page's action slots. Pages render body only. */
export default function PageHeader() {
  const { pathname } = useLocation();
  const { title, breadcrumb } = routeMeta(pathname);
  const { actions, tabs } = usePageSlots();
  return (
    <header className="admin-page-header">
      <div className="admin-page-header-row">
        <div className="admin-page-header-text">
          <nav aria-label="Breadcrumb" className="admin-crumbs">
            <ol>
              {breadcrumb.map((c, i) => (
                <li
                  key={c}
                  aria-current={
                    i === breadcrumb.length - 1 ? "page" : undefined
                  }
                >
                  {c}
                </li>
              ))}
            </ol>
          </nav>
          <h1 className="admin-title">{title}</h1>
        </div>
        {actions && <div className="admin-page-actions">{actions}</div>}
      </div>
      {tabs && <div className="admin-page-tabs">{tabs}</div>}
    </header>
  );
}

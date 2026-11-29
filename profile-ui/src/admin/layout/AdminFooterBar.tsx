import { useEffect, type ReactNode } from "react";

/**
 * Fixed full-width bottom action bar. While mounted it reserves space at the
 * bottom of the page (via a class on the root) so it never covers content.
 */
export default function AdminFooterBar({
  children,
  label,
}: {
  children: ReactNode;
  label: string;
}) {
  useEffect(() => {
    const root = document.documentElement;
    root.classList.add("has-admin-footer");
    return () => root.classList.remove("has-admin-footer");
  }, []);
  return (
    <div className="admin-footer-bar" role="region" aria-label={label}>
      {children}
    </div>
  );
}

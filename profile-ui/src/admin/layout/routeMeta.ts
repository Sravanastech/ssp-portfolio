export type RouteMeta = { title: string; breadcrumb: string[] };

const META: { test: RegExp; meta: RouteMeta }[] = [
  {
    test: /^\/admin\/content(\/|$)/,
    meta: { title: "Studio", breadcrumb: ["Admin", "Content", "Studio"] },
  },
  {
    test: /^\/admin\/inbox\/?$/,
    meta: { title: "Inbox", breadcrumb: ["Admin", "Inbox"] },
  },
  {
    test: /^\/admin\/people\/?$/,
    meta: { title: "People", breadcrumb: ["Admin", "People"] },
  },
  {
    test: /^\/admin\/settings\/themes\/?$/,
    meta: { title: "Themes", breadcrumb: ["Admin", "Settings", "Themes"] },
  },
  {
    test: /^\/admin\/settings\/team\/?$/,
    meta: { title: "Team", breadcrumb: ["Admin", "Settings", "Team"] },
  },
  {
    test: /^\/admin\/settings\/audit\/?$/,
    meta: {
      title: "Audit log",
      breadcrumb: ["Admin", "Settings", "Audit log"],
    },
  },
  {
    test: /^\/admin\/health\/?$/,
    meta: {
      title: "Site health",
      breadcrumb: ["Admin", "Settings", "Site health"],
    },
  },
  {
    test: /^\/admin\/?$/,
    meta: { title: "Home", breadcrumb: ["Admin", "Home"] },
  },
];

/** Page title and breadcrumb for an /admin pathname. */
export function routeMeta(pathname: string): RouteMeta {
  return (
    META.find((m) => m.test.test(pathname))?.meta ?? {
      title: "Admin",
      breadcrumb: ["Admin"],
    }
  );
}

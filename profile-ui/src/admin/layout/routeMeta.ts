export type RouteMeta = { title: string; breadcrumb: string[] };

const META: { test: RegExp; meta: RouteMeta }[] = [
  {
    test: /^\/admin\/content\/raw\/?$/,
    meta: {
      title: "Raw content",
      breadcrumb: ["Admin", "Content", "Raw JSON"],
    },
  },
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

/** Teletext page numbers. Projects are numbered by their order: 101, 102, and so on. */
export const SECTION_PAGES: Record<string, number> = {
  "/": 100,
  "/work": 200,
  "/about": 300,
  "/contact": 400,
  "/resume": 500,
  "/privacy": 600,
  "/accessibility": 601,
  "/termsconditions": 602,
};

export const projectPage = (index: number) => 101 + index;

const trim = (path: string) => path.replace(/\/+$/, "") || "/";
const projects = new Map<string, number>();

/** The index tells the page hunt which number each project has. */
export function registerProjects(paths: string[]) {
  projects.clear();
  paths.forEach((path, index) => projects.set(trim(path), projectPage(index)));
}

/** A project opened before the index was ever shown sits under Work. */
export function pageNumber(pathname: string): number {
  const path = trim(pathname);
  return (
    projects.get(path) ??
    SECTION_PAGES[path] ??
    (path.startsWith("/work/") ? SECTION_PAGES["/work"] : 404)
  );
}

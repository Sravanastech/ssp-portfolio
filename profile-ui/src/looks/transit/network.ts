import type { SiteContent } from "@/content/siteContentContext";

/**
 * The network, read from the content: a line is a technology several projects share, a
 * station is a project. A line stops only where the project lists that technology.
 */
type Study = SiteContent["caseStudies"][number];
type Role = SiteContent["experiences"][number];

export interface Line {
  tech: string;
  /** Bullet letter, unique across the network. */
  letter: string;
  /** Colour slot, 1 to 5. */
  color: number;
}

const MAX_LINES = 5;
const MIN_LINES = 4;

export function linesOf(studies: Study[]): Line[] {
  const tally = new Map<string, number>();
  for (const study of studies)
    for (const tech of new Set(study.technologies))
      tally.set(tech, (tally.get(tech) ?? 0) + 1);
  const ranked = [...tally].sort((a, b) => b[1] - a[1]);
  const shared = ranked.filter(([, count]) => count > 1).length;
  const used = new Set<string>();
  return ranked
    .slice(0, Math.min(MAX_LINES, Math.max(MIN_LINES, shared)))
    .map(([tech], index) => {
      let letter = tech[0].toUpperCase();
      for (let n = 1; used.has(letter) && n < tech.length; n += 1)
        letter = tech[0].toUpperCase() + tech[n].toLowerCase();
      used.add(letter);
      return { tech, letter, color: index + 1 };
    });
}

/** "Financial Information Services Agency (FISA-OPA)" and "Earth7 Consulting LLC". */
export const shortName = (company: string) =>
  company.match(/\(([^)]+)\)\s*$/)?.[1] ?? company.replace(/\s+LLC$/, "");

const plain = (text: string) => text.toLowerCase().replace(/[^a-z0-9]/g, "");

/** The years of the matching role, or nothing: undated projects stay undated. */
export function yearsOf(study: Study, roles: Role[]): string {
  const company = plain(shortName(study.organization));
  const matches = roles.filter(
    (role) => plain(shortName(role.company)) === company,
  );
  const role =
    matches.find((item) => plain(item.title) === plain(study.role)) ??
    matches[0];
  if (!role) return "";
  const found = role.year.match(/\d{4}|Present/g) ?? [];
  return [...new Set(found)].join(" – ");
}

/**
 * The line a project is drawn in: the least common network line it stops on, which keeps
 * neighbouring projects apart. 0 when it is on no line.
 */
export function colorOf(study: Study | undefined, lines: Line[]): number {
  if (!study) return 0;
  const own = lines.filter((line) => study.technologies.includes(line.tech));
  return own.length ? own[own.length - 1].color : 0;
}

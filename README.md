# Sravana Parimi: engineering portfolio

One portfolio, seven complete designs, and an admin that switches between them without a deploy.

Behind the pages is a full product: a React front end, a Java API, a content studio with a publish
pipeline, role-based access and an audit trail. It is built the way I build software at work, with
the reasoning and the tests in the open.

**[Visit the live site](https://sravanasparimi.com)** · [How it works](#how-it-works) · [Run it](#run-it-locally) · [How it is tested](#how-it-is-tested)

<table>
  <tr>
    <td width="33%"><img src="profile-ui/src/admin/themes/shots/transit.webp" alt="Transit Map theme: a metro map beside the headline Full stack engineer. Technical lead."><br><b>Transit Map</b><br>Skills as lines, employers as stations</td>
    <td width="33%"><img src="profile-ui/src/admin/themes/shots/pattern.webp" alt="Pattern Sheet theme: overlapping sewing pattern lines on yellow paper"><br><b>Pattern Sheet</b><br>Overlaid cutting lines, one per project</td>
    <td width="33%"><img src="profile-ui/src/admin/themes/shots/teletext.webp" alt="Teletext theme: blocky broadcast graphics in bright colors on black"><br><b>Teletext</b><br>Numbered pages in broadcast colors</td>
  </tr>
  <tr>
    <td><img src="profile-ui/src/admin/themes/shots/boxes.webp" alt="Box Wall theme: labelled orange boxes stacked on shelves"><br><b>Box Wall</b><br>Projects stacked as labelled boxes</td>
    <td><img src="profile-ui/src/admin/themes/shots/studio.webp" alt="Original theme: a blue angled panel beside a grid of working principles"><br><b>Original</b><br>The first design of this site</td>
    <td><img src="profile-ui/src/admin/themes/shots/standard.webp" alt="Standard theme: a large headline above a plain project table"><br><b>Standard</b><br>One clear, fast project index</td>
  </tr>
  <tr>
    <td><img src="profile-ui/src/admin/themes/shots/aether.webp" alt="Experience theme: a quiet framed page with a large headline"><br><b>Experience</b><br>Cinematic version of this site</td>
    <td colspan="2">Every theme shows the same content, works in light and dark, and has to pass the same accessibility tests. Most can also wear a season, such as snow.</td>
  </tr>
</table>

> The theme switcher is new and may reach this repository before it reaches the live site.

## What is in here

| Part | What it does |
|---|---|
| **Public site** | Prerendered pages that can be read before, or without, JavaScript |
| **Theme engine** | Seven designs, seasons, light and dark, date ranges, and shareable previews |
| **Content studio** | Edit pages as blocks, preview a draft, then publish a frozen release |
| **Admin** | Inbox with replies, people, team roles and invites, analytics, site health, audit log |
| **Private resume** | Visitors confirm their email with a one-time code before they can view it |

## How it works

```mermaid
flowchart LR
  V([Visitor]) --> H
  O([Owner]) --> H
  H[Firebase Hosting<br/>static pages and CDN]
  H -- "/api/**" --> A[Spring Boot API<br/>Cloud Run]
  A --> D[(PostgreSQL)]
  O -. sign in .-> I[Auth0]
  A -. checks token .-> I
  A -- "publish" --> G[GitHub Actions<br/>build from a release]
  G -- "deploy" --> H
```

The site and the API share one origin, so the browser needs no cross-origin rules. Public pages are
plain files on a CDN. If the API is down, the portfolio still loads.

### Switching the theme for everyone

```mermaid
sequenceDiagram
  actor Owner
  participant Admin
  participant API
  participant CDN
  participant Visitor
  Owner->>Admin: Pick a theme, press Go live
  Admin->>API: Save settings with the version last seen
  API->>API: Check role, reject stale edits, write audit entry
  Visitor->>Visitor: Paint at once from the last known settings
  Visitor->>CDN: Ask for current settings
  CDN->>API: Refresh, at most once a minute
  API-->>Visitor: Newest version wins
  Visitor->>Visitor: Change theme at the root
```

One small document describes the theme, the dates and the season. The same shape is used in the
database, the API response, the browser cache and the build, so there is nothing to translate and
only one rule to remember: **the newest version wins, unless the visitor has picked their own theme.**

### Decisions worth a look

| Decision | Why | What it costs |
|---|---|---|
| Static pages, with the API only where needed | Fast, cheap, and readable when the backend is not | Publishing content needs a build |
| Theme set by a small script before first paint | No flash of the wrong design | One render-blocking file, kept very small |
| Publish from a frozen snapshot | A build can be repeated, and later edits cannot leak into it | More moving parts than saving straight to live |
| Version check on every settings save | Two open tabs cannot silently overwrite each other | The second save has to reload first |
| Permissions checked in the API, not only in the UI | Hiding a button is not security | Each endpoint states what it requires |
| Scale to zero | Keeps hosting cost close to nothing | The first API call after a quiet spell is slower |

## Run it locally

**Just the site.** You need Node 24.

```bash
cd profile-ui
cp .env.example .env.local
npm ci
npm run dev
```

Open <http://localhost:5173>. Try a theme with `/?look=transit`, or add snow with
`/?look=transit&season=snow`. Preview links are never saved.

**Everything, including the API and admin.** You also need JDK 25 and Docker.

```bash
python3 profile-backend/scripts/setup-local.py   # once: creates local database passwords
./scripts/dev.sh                                 # database, API and site; Ctrl+C stops them all
```

Signing in needs your own Auth0 tenant. The [backend guide](profile-backend/README.md) covers that setup.

## How it is tested

| Check | What it protects |
|---|---|
| Unit and component tests (Vitest) | Theme rules, dates, forms, permissions in the UI |
| API tests against a real PostgreSQL (Testcontainers) | Migrations, access rules, conflicts, audit entries |
| Browser tests (Playwright) | Real journeys, screen sizes, offline use, every theme |
| Accessibility scans (axe) | Each theme, in light, dark and every season it supports |
| Lighthouse limits | Fails below 85 for performance, or 95 for accessibility and SEO |
| CodeQL, dependency audits, software bill of materials | Known vulnerabilities and what we ship |

```bash
(cd profile-ui && npm run verify)        # format, lint, unit tests, build
(cd profile-ui && npm run test:e2e)      # browser tests; first run: npx playwright install chromium
(cd profile-backend && ./mvnw verify)    # API tests, needs Docker
```

## Find your way around

```text
profile-ui/        React 19, TypeScript, Vite, Tailwind
  src/looks/       the themes and the rules that choose one
  src/admin/       admin pages and content studio
  e2e/             browser tests
profile-backend/   Java 25, Spring Boot 4, PostgreSQL, Flyway
  infra/           Cloud Run, Auth0 and database setup
docs/runbooks/     what to do when something needs restoring
scripts/           local start and restore drill
```

| Read next | For |
|---|---|
| [Front end guide](profile-ui/README.md) | How themes work and how to add one |
| [Backend guide](profile-backend/README.md) | Services, environments, owner access |
| [Cloud Run guide](profile-backend/infra/cloud-run/README.md) | Deploying and configuring the API |
| [Backup and restore](docs/runbooks/backup-restore.md) | Getting the data back |

Merging to `main` does not release anything. Deploys are started by hand or by publishing from the studio.

## Say hello

Designed and built by **Sravana Parimi**, full stack engineer and technical lead.
[See the work](https://sravanasparimi.com/work) or [get in touch](https://sravanasparimi.com/contact).

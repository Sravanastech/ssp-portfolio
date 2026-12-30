# ssp_profile_ui

Profile application to display work information.

## Local development

1. `cp .env.example .env.local` and fill in the public Auth0 / Web3Forms values.
2. Start the Java backend (`profile-backend/scripts/dev.sh`, port 8080). The Vite dev server proxies `/api/**` to `VITE_API_URL` (default `http://127.0.0.1:8080`).
3. `npm run dev` (port 5173).

Content is static. The contact form posts to `/api/contact` (Turnstile-verified; messages land in the admin Inbox). Set `VITE_CONTACT_MODE=web3forms` at build time to fall back to Web3Forms. The backend also serves `/api/resume`, `/api/me` and admin endpoints.
Release builds: run `node scripts/prepare-release.mjs` first; it fails if production values are missing or point at localhost.

## Themes

The owner switches the site's theme at **Admin → Settings → Themes** (`settings.manage`, owner only):
pick the default theme, or add date ranges that change the theme, the season, or both.

One document describes it all, in the same shape everywhere:

| Where | Role |
|---|---|
| `profile-ui/src/looks/schedule.json` | Settings bundled with the build; used until the owner saves |
| `site_appearance` table, `GET /api/appearance` | The live settings; the CDN holds them for a minute |
| `localStorage["portfolio-appearance"]` | Last settings seen, applied before first paint |

The newest `version` wins. `ParadigmProvider`, mounted once in `main.tsx`, applies the result to
`<html data-paradigm>`, so public pages and the admin change together. Going live updates this browser's
open tabs at once; other visitors get it on their next page load or when they return to the tab. A
visitor's own choice always wins, and if the API is unreachable the cached or bundled settings stay. Each
deploy copies the live settings into the build, so prerendered pages start in the live theme.

To add a theme: create `src/looks/<id>/look-<id>.{css,tsx}`, add it to `src/looks/registry.ts`, and add a
640×400 screenshot at `src/admin/themes/shots/<id>.webp`. The tests find it by folder.

Preview links, never saved: `/?look=<id>`, `/?season=<id|none>`, `/?date=YYYY-MM-DD`.

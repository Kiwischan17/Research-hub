# ResearchOS — Living Editorial v2 (review only)

This is an implementation on a separate review branch, not an approved release. ResearchOS is still a working name; the wordmark and original illustration are draft brand assets. No backend/API, database, migration or authentication provider configuration changed.

## Visual review
These are screenshots from the actual production build in Chromium, with fictional data and no real authentication or database writes.

- [Login, desktop](login-desktop.webp)
- [My Space, desktop](space-desktop.webp)
- [Login, mobile](login-mobile.webp)
- [My Space, mobile](space-mobile.webp)
- [Existing module under the new shell](work-desktop.webp)

Design: asymmetrical editorial spread; a single original mathematical-surrealist illustration; thin rules, restrained expressive color; Cormorant Garamond, Be Vietnam Pro and IBM Plex Mono; Electric Poetry 2.0; self-hosted fonts, Material Design Icons SVG. Animation has a skip control and respects reduced motion. The four atmospheres are local presentation settings, not a server preference.

## Run
From repository root:
```sh
cd apps/web
npm ci
npm run build
npm run dev
```
Use the existing environment setup when testing real auth and backend. Do not commit secrets. For isolated fixture testing, build without real environment values, then from repo root run `python tests/folio_smoke.py` with Playwright and Chromium installed (optional CHROMIUM_PATH). The test intercepts the built frontend and default local API endpoint; it creates screenshots in tests/screens. It never calls the real API.

Verified: production build; browser 1440x900 and 390x844; password visibility; project overview and member inspector; drawer opening and Escape; atmosphere selector; keyboard search including simulated network failure and recovery; navigation; offline error. Not verified: real Supabase session, actual role permissions and real mutations, cross-browser/device QA, full accessibility audit. Build warning: main JS bundle ~631 kB uncompressed, future route-level code splitting recommended. Existing other module internals have not been redesigned, only the shell and project link entry point; search results open the appropriate module rather than the exact entity. Agenda aggregates accessible projects with existing API calls, so performance with many projects requires measurement. New artwork needs user approval; no production deployment or merge.

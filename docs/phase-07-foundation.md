# ResearchOS V1.0 — Phase 07 Development Foundation

## Architecture & Security Summary
- **Monorepo:** `apps/api` (FastAPI Modular Monolith), `apps/web` (React + TypeScript + Vite), `contracts/`, `docs/`, `infra/`.
- **Database:** PostgreSQL on Supabase (`jtqziandfiztxzdyupji`), isolated `researchos` schema (NOT exposed via Supabase Data API), `ROW LEVEL SECURITY` enabled on all 29 tables with default-deny for `anon`/`authenticated`.
- **Role Separation:** Owner/migration role (`postgres` via Alembic) separated from least-privilege runtime role (`researchos_api`, `NOLOGIN NOINHERIT NOBYPASSRLS`).
- **Storage:** Private bucket `researchos-private` (`public = false`).
- **Auth:** Supabase Auth (invite-only) + JWKS verification in FastAPI + explicit project/object-level RBAC.

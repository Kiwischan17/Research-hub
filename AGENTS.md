# ResearchOS — Workspace Agent Engineering & Design Rules

1. **Single Source of Truth:**
   - ResearchOS Product & Architecture Specifications (Phase 01–07), Brand Guidelines (*Electric Poetry 2.0*), Design System, Sitemap, Screen Inventory (`M00–M06`), Alembic migrations, and OpenAPI contracts are the authoritative requirements.
   - Never silently alter business logic, database schema, RLS/RBAC security rules, or API contracts when performing UI/UX work.

2. **Mandatory UI/UX Design Workflow (`researchos-ui-design` Skill):**
   - Before starting any UI/UX design, layout refactor, visual component, or motion task, activate and follow `.agents/skills/researchos-ui-design/SKILL.md` and consult `docs/design-knowledge-base.md`.
   - Query `.local-refs/awesome-vibe-coding-websites/data/templates.json` selectively via `.agents/skills/researchos-ui-design/scripts/query_refs.py` and study only 2–4 relevant `DESIGN.md` / `prompt.md` exemplars. Never bulk-read the entire reference library in a session.
   - Focus creative synthesis on **Mathematical Surrealism**, **Spatial Editorial Minimalism**, **Experimental Layout**, **Narrative Motion**, and **Poetic Intelligence** while preserving 100% of ResearchOS *Electric Poetry 2.0* tokens (`#2A28AD`, `#5DEA90`, `#E23D8B`, `#222174`, `#45214D`, `#FBF09E`, `#F6FBFA`, `#151525`; `Cormorant Garamond`, `Be Vietnam Pro`, `IBM Plex Mono`; Material Design Icons SVG).
   - Synthesize original interfaces — never clone external templates, never commit `.local-refs/` or third-party copyrighted/CC BY-NC prompt files to Git, and never introduce paid services or unapproved licenses.

3. **Security & Zero-Secret Hygiene:**
   - Never print, log, or commit `.env`, database passwords, OAuth secrets, or private research datasets.
   - Keep `DATABASE_MIGRATION_URL` (schema owner) separated from `DATABASE_URL` (`researchos_api` least-privilege runtime role).

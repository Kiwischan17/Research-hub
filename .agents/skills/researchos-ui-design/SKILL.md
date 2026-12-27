---
name: researchos-ui-design
description: >-
  Mandatory pre-design synthesis and quality workflow for ResearchOS UI/UX tasks.
  Activate BEFORE designing, styling, refactoring, or prototyping any frontend screen,
  layout, interactive visualization, or motion in ResearchOS. Enforces Electric Poetry 2.0
  branding and the five ResearchOS aesthetic pillars in docs/design-knowledge-base.md.
---

# ResearchOS UI Design & Architecture Workflow

Use this skill before every UI/UX design, layout refactor, component styling, or interactive visualization task in ResearchOS.

## Hard Constraints

1. **Official Precedence:** ResearchOS Brand Guidelines (*Electric Poetry 2.0*: `#2A28AD`, `#5DEA90`, `#E23D8B`, `#222174`, `#45214D`, `#FBF09E`, `#F6FBFA`, `#151525`; `Cormorant Garamond`, `Be Vietnam Pro`, `IBM Plex Mono`; Material Design Icons SVG), Design System, Sitemap, and Screen Inventory (`M00–M06`) are the authoritative source of truth.
2. **Zero Copyright / Third-Party Template Pollution:** Never store, copy, or commit third-party template archives, copyrighted prompts, or paid assets into local workspace folders or Git. Build 100% original ResearchOS interfaces using only approved permissive open-source packages (`MIT`, `Apache-2.0`, `OFL-1.1`, `ISC`).
3. **No Backend / Scope Drift:** During UI tasks, do NOT modify database schemas, RLS/RBAC rules, API contracts, or functional scope unless explicitly requested by the Product Owner.

---

## Mandatory Pre-Design Procedure

1. **Consult ResearchOS Design Knowledge Base:**
   Read [docs/design-knowledge-base.md](../../../docs/design-knowledge-base.md) and align the screen's structure with the 5 core pillars:
   - **Mathematical Surrealism:** Code-drawn geometric/scientific SVG or DPR-capped Canvas2D diagrams, `FIG. 01` labels, zero stock imagery.
   - **Spatial Editorial Minimalism:** Light-table & archival sheet framing, at most ONE `.ros-card-featured` per screen, `1px` `.ros-hairline-row` lists with `[01]` folio numbers, `60ch–68ch` reading measure.
   - **Experimental Layout:** Progressive form concealment via `SlideDrawer` / `Ctrl+K` Command Palette, asymmetric `7/5` or `5/7` split workbenches with sticky inspectors, and 2.5D depth with Adaptive Dock.
   - **Narrative Motion:** `140ms` hover-reveal row actions (`.ros-row-actions`), `data-*` attribute state transitions, inline `2s` confirmations (`CopyChip`), and strict `@media (prefers-reduced-motion: reduce)` support.
   - **Poetic Intelligence:** Tri-voice typography (`Cormorant Garamond`, `Be Vietnam Pro`, `IBM Plex Mono` `tabular-nums`), restrained Pastel Semantic Pills, and calm declarative scholarly microcopy.

2. **Evolve the Knowledge Base:**
   When a new original layout pattern or interaction primitive proves effective in ResearchOS, document the abstract principle in `docs/design-knowledge-base.md`.

3. **Verify Build & Accessibility Before Completion:**
   - Run `npm.cmd run build` in `apps/web` (`tsc -b && vite build`) and confirm zero TypeScript or build errors.
   - Check both *Vapour* (light) and *Deep Ink* (dark) themes, desktop (`1440x900`) and mobile (`390x844`) responsiveness, keyboard navigation (`Esc`, `Ctrl/Cmd + K`), and reduced-motion behavior.

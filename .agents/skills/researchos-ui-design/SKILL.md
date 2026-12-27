---
name: researchos-ui-design
description: >-
  Mandatory pre-design research and synthesis workflow for ResearchOS UI/UX tasks.
  Activate BEFORE designing, styling, refactoring, or prototyping any frontend screen,
  layout, interactive visualization, or motion in ResearchOS. Queries the local
  awesome-vibe-coding-websites reference library selectively, distills cited principles
  into docs/design-knowledge-base.md, and enforces ResearchOS Electric Poetry 2.0 branding.
---

# ResearchOS UI Design & Reference Synthesis Workflow

Use this skill before every UI/UX design, layout refactor, component styling, or interactive visualization task in ResearchOS.

## Hard Constraints

1. **Official Precedence:** ResearchOS Brand Guidelines (*Electric Poetry 2.0*: `#2A28AD`, `#5DEA90`, `#E23D8B`, `#222174`, `#45214D`, `#FBF09E`, `#F6FBFA`, `#151525`; `Cormorant Garamond`, `Be Vietnam Pro`, `IBM Plex Mono`; Material Design Icons SVG), Design System, Sitemap, and Screen Inventory (`M00–M06`) ALWAYS override external templates.
2. **Selective Retrieval Only:** NEVER scan or read the entire `.local-refs/awesome-vibe-coding-websites` directory. Always query `data/templates.json` first and inspect at most **2 to 4** matching templates per task.
3. **No Backend/Scope Drift:** During UI tasks, do NOT alter database schemas, API contracts, authentication/authorization logic, or business scope unless explicitly requested by the Product Owner.
4. **Zero Paid Assets & Strict License Compliance:**
   - Local reference prompts and `DESIGN.md` files in `.local-refs/awesome-vibe-coding-websites` are licensed under **CC BY-NC 4.0** by VibeFather (`https://vibefather.ai`).
   - Never copy templates verbatim and never commit `.local-refs/` or third-party prompt text into the public repository.
   - Extract abstract design/engineering principles, cite the source template slugs in `docs/design-knowledge-base.md`, and implement original code using only open-source permissive dependencies already approved in the project.

---

## Mandatory 5-Step Pre-Design Procedure

### Step 1 — Query `data/templates.json` & Category Indexes
Read [docs/design-knowledge-base.md](../../../docs/design-knowledge-base.md) first to review already-distilled ResearchOS principles. Then run the selective query script to find matching exemplars for the current screen or interaction:

```powershell
python .agents/skills/researchos-ui-design/scripts/query_refs.py --q "<keywords>" --style editorial --limit 8
```

You can filter by:
- `--q`: space-separated keywords (e.g. `"matrix table"`, `"notebook code"`, `"calendar timeline"`, `"graph network"`, `"cymatics math"`)
- `--style`: e.g. `editorial`, `minimal`, `swiss`, `tactile`, `technical`, `dark`
- `--type`: e.g. `dashboard`, `web-app`, `explainer`, `docs`, `slides`

Prioritize exemplars exhibiting **Mathematical Surrealism**, **Spatial Editorial Minimalism**, **Experimental Layout**, **Narrative Motion**, and **Poetic Intelligence**.

### Step 2 — Selectively Study 2–4 Exemplars
For the 2–4 best-matching slugs, inspect their `DESIGN.md`, `prompt.md`, and live demo metadata:

```powershell
python .agents/skills/researchos-ui-design/scripts/query_refs.py --slug <template-slug>
```

*(If `.local-refs/awesome-vibe-coding-websites` is absent on a fresh machine, rely on `docs/design-knowledge-base.md` and ask the user if they want to restore the local reference archive.)*

### Step 3 — Deconstruct Principles Across 7 Dimensions
Analyze the selected exemplars across:
1. **Layout & Spatial Geometry:** Grid columns, rail widths, reading measure (`ch`), sticky inspectors vs. scrollable sheets, progressive concealment (drawers/modals).
2. **Visual Hierarchy:** Single focal frame vs. quiet `1px` hairline lists, whitespace rhythm, color restraint.
3. **Typography:** Display serif vs. functional sans vs. `tabular-nums` monospace roles.
4. **Microcopy:** Calm scholarly tone, figure labels (`FIG. 01`), declarative status cues, zero hype.
5. **Narrative Motion:** Meaningful transitions (`140ms–250ms`), `cubic-bezier` curves, scroll/step interpolation, mandatory `prefers-reduced-motion` static fallback.
6. **Interaction Design:** Hover-reveal row actions, keyboard shortcuts (`Ctrl/Cmd + K`, `Esc`), inline confirmations (`Copied` 2s).
7. **Implementation Technique:** `data-*` attribute CSS state machines, code-drawn SVG/Canvas2D (`DPR <= 2`, `IntersectionObserver` pause offscreen).

### Step 4 — Update `docs/design-knowledge-base.md`
When you discover new reusable principles, append a concise entry (with credited template `slug`s under `CC BY-NC 4.0`) to `docs/design-knowledge-base.md` so ResearchOS's institutional design memory grows over time.

### Step 5 — Synthesize Original ResearchOS UI & Verify
Design and implement an **original** ResearchOS interface grounded in *Electric Poetry 2.0* and verify before finishing:
- Run `npm.cmd run build` inside `apps/web` (`tsc -b && vite build`) to confirm zero TypeScript or build regressions.
- Confirm light (*Vapour*) and dark (*Deep Ink*) theme compatibility, responsive layout (`1440x900` desktop & `390x844` mobile), and `prefers-reduced-motion` compliance.

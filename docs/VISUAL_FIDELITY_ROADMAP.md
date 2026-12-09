# Visual fidelity redesign — owner-approved 2026-12-09

**Canonical task tracker:** [Issue #12](https://github.com/taiduc1302/design-reference-library/issues/12). Keep its checklist updated. This roadmap supersedes the prior generic-demo approach for source-derived visual patterns, not the engineering research or licensing safeguards.

## Why
The existing four demos are original generic implementations, not visually faithful adaptations. See COMPONENT_PROVENANCE.md. The owner rejected that approach. Do not confuse functional QA with visual fidelity.

## Source starting points (previously recorded pins; re-verify before import)
| Source | Commit | Starting evidence |
|---|---|---|
| gusbavia/the-world-of-peaches | 0692068e53acf75550c0290824f0fc0aa6090a8a | docs/screenshots/overview.png; html-components/css/Page-1---001---KPI-Row.css; matching HTML |
| gusbavia/city-sustainability-scorecard | 87020be37c73b8b5e34c91407919987e55e75780 | docs/screenshots/home.png; docs/screenshots/executive-summary.png; html-components/ |
| gusbavia/assisted-report | 93d90e32f713d51234150fd0a1725f9531967625 | index.html; assets/data.js; assets/tour.js |
| gusbavia/pbi-theme | 3f3d2ac7fc4761defffbc7f09a9c0c6c096d074e | README.md; SKILL.md (inspect as source; do not install or execute) |

README claims 17 Peaches and 74 City templates, 37 theme colors, 21 shape presets and 9 button presets; inventory and verify actual source. MIT code rights do not automatically cover third-party media/fonts or dependencies.

## Execution order
1. VF-01: Pin and inventory source files, original previews, layouts, licenses and asset rights.
2. VF-02: Source-first gallery with paired original/adapted previews and independent fidelity/QA status. Label current demos LEGACY_GENERIC without deleting them.
3. VF-03: Port one actual Peaches KPI row/tower with eligible source HTML/CSS, preserving geometry, composition, typography and visual density. Replace DAX with synthetic inputs. Compare with source.
4. VF-04: Catalog 91 reported templates; select and port coherent reusable KPI, rank, radar, filter, insights and sparkline patterns.
5. VF-05: Assemble faithful dashboard/scorecard templates.
6. VF-06: Actual assisted scrollytelling briefing, chart focus, user-controlled pause, captions, reduced motion, accessible fallback.
7. VF-07: Source-derived semantic design systems, light/dark, chart palette and presets.
8. VF-08: Matched screenshots, functional and accessibility QA at 1440/1024/768/390/320 px, regression tests, no overflow. Coordinate with issue #9.
9. VF-09: Reproducible gallery preview; project integrations separately after acceptance.

## Visual acceptance contract
Every candidate needs source URL + commit + exact paths + license/notices; original preview and actual rendered adaptation at comparable dimensions; comparison of typography, composition, hierarchy, spacing, palette, data density, chart style, interaction and motion; documented deviations with explicit reviewer acceptance for material changes; keyboard/focus/contrast, responsive, reduced-motion and state tests. Unrun checks = NOT_RUN. No fake screenshots, no generic substitute called faithful.

Fidelity states: LEGACY_GENERIC, ORIGINAL_CONCEPT, SOURCE_ADAPTATION_PENDING, SOURCE_FAITHFUL (requires review). Keep separate from existing SOURCE_REVIEWED, PROTOTYPED, VISUALLY_CHECKED and ADOPTED statuses.

## Checkpoint (2026-12-09)
- Diagnosed mismatch by reading current demos, tokens, provenance and four upstream READMEs.
- Issue #12 created. No source port, original screenshot verification, browser execution, or redesign QA completed yet.
- Next action: VF-01, then VF-02 and VF-03 in a focused PR. Check current HEAD and open PRs first. Preserve all existing engineering catalogs, legacy demos and private-data safeguards.
- Each agent must update issue #12 and append checkpoint with branch, commit/PR, completed items, actual tests, blockers and next action before stopping. Do not close issue prematurely.

## Checkpoint (2026-12-09, session 2) — branch `vf/01-03-source-inventory-peaches-kpi`, PR #13 (open, not merged)
- **VF-01 done (pending owner review):** `scripts/inventory_upstreams.py` → `catalog/visual-fidelity/upstream-inventory.json`, notes in `docs/VISUAL_FIDELITY_INVENTORY.md`. Pins equal `main` HEAD; all README counts verified. Key finding: `html-components/*.html` are fragments — the full markup is in `dax/*.dax`; port from there.
- **VF-02 done (pending review):** `gallery/fidelity.html` + `catalog/visual-fidelity/patterns.json`; v0.2 components and starter patterns labelled `LEGACY_GENERIC` (kept). Author screenshots load from the pinned GitHub URL only on click.
- **VF-03 done (pending review):** `components/fidelity/peaches-kpi-row/` — 0.16 % pixel difference vs the upstream DAX rendered with the same data (only the configurable source label). Fonts vendored (OFL) in `components/fidelity/fonts/`.
- **VF-04 started:** all 91 templates classified in `catalog/visual-fidelity/template-catalog.json` (`scripts/catalog_templates.py`); second port `components/fidelity/peaches-trade-tower/` — 0.00 % difference in every state except intended long-label handling.
- **Tests run:** `npm run check` (70 Node tests + 3 validators) pass; `python scripts/qa_fidelity_peaches_kpi.py --upstream <clone> --evidence` and `python scripts/qa_fidelity_peaches_tower.py --upstream <clone> --evidence` → 0 failures (Chromium 151, Windows 11). Evidence in `docs/evidence/vf-03/`, `docs/evidence/vf-04-tower/`.
- **NOT_RUN:** owner visual verdict (blocks `SOURCE_FAITHFUL`), Firefox/Safari, screen readers, Power BI rendering, legacy `qa_components.py`/`qa_opportunities.py` (hard-coded `/usr/bin/chromium`, issue #9; localhost navigation does work on this Windows machine).
- **Blockers:** none technical. Material deviations awaiting owner decision: KPI row D1 (original placeholder art instead of the upstream photo) and D5 (responsive layouts).
- **Next action:** continue VF-04 with City templates that have no source risks, in family order: `Card-Rank---*` → note they use inline `<script>`; review first — then `Page-4---*-Peak-Card` + `*-YoY-Pill`, `Page-2---City-Performance-Radar-Elegant-HTML`, `Page-1---Ranking-Display-Sparkline`, `Filter-Panel---Complete`, `Page-2---Insight---Performance-Analysis`, `*---HTML-Header-V2`. City uses its own fonts/tokens: read the City theme and one DAX file first. Reuse `scripts/qa_fidelity_peaches_kpi.py` (`DaxStrings`, `compare`, `serve`) as `qa_fidelity_peaches_tower.py` does; keep reconstruction substitutions explicit. Clone upstreams to a scratch folder (not this repo) and run scripts with the clone path.

## Checkpoint (2026-12-09, session 3, interim) — branch `vf/01-03-source-inventory-peaches-kpi`, PR #13 (open, not merged)
- **VF-05 started — City Executive Summary page** (`components/fidelity/city-dashboard/`): full 1280 × 720 page from `src/Report/sections/001_Executive Summary` (all visible containers at report x/y/w/h/z via `scripts/extract_pbi_layout.py` → `catalog/visual-fidelity/report-layouts/`), frame from the author page SVG (vector parts), 8 HTML measures verbatim, measure semantics in JS, native visuals rebuilt from their configuration, original placeholder art. QA `python scripts/qa_fidelity_city_dashboard.py --upstream <city clone> --evidence`: 48/48 measure pairs + 2 hovers 0.00 %, page vs author screenshot 1.87 % (art masked), behaviour/widths/hostile CSS 0 failures. New tool `scripts/dax_eval.py` rebuilds upstream HTML independently of the JS.
- **VF-04 City components merged** (8 families, 31 measures; `components/fidelity/city-*/`): all DAX reconstruction diffs 0.00 % (focus states differ only by the added outline). Not yet ported: `Page-2---Overall-Performance-Card-HTML`, Page-1 ranking cells, `Filter-Panel---Complete`.
- **VF-07 merged — design systems** (`components/fidelity/design-systems/`): `city.css`, `peaches.css`, `pbi-theme.css` + colour engine, specimen; 18 Node tests; specimen QA 0 failures. Owner decisions needed: D4 (8 unspecified pbi presets taken from the Peaches theme), D6 (City sidebar photo → panel navy).
- **Gallery:** 14 source-based entries, 11 live mounts; `python scripts/qa_gallery.py` added after it caught a render crash.
- **Tests:** `npm run check` → 134 Node tests + 3 validators pass.
- **In progress (separate worktrees, not merged yet):** VF-06 Assisted Report (`vf/06-assisted-report`), Peaches pages (`vf/05-peaches-pages`), remaining City pages (`vf/05-city-pages`).

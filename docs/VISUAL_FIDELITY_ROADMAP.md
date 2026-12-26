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

## Checkpoint (2026-12-10, session 3) — branch `vf/01-03-source-inventory-peaches-kpi`, PR #13 (open, not merged)
- **Merged and pushed since the interim checkpoint:**
  - **VF-06 Assisted Report** (`components/fidelity/assisted-report/`): whole briefing page without CDN (SVG charts instead of ECharts, native scroll + in-house tween instead of Lenis/GSAP, author shaders as a module, silent clock over the author's cue timings instead of the ElevenLabs mp3s, Instrument Sans vendored). QA vs the upstream page rendered locally: sections 0.06–1.66 % (structure pass), chapter holds 0 px apart, 105 chart labels within 0.6 px.
  - **VF-05 Peaches report pages** (`components/fidelity/peaches-dashboard/`): Overview, Trade, Production, Tabular View, Welcome; 63/72 measure pairs 0.00 % (rest documented), pages vs author screenshots 2.46 / 2.02 / 2.78 % masked; shape maps → tile-map placeholder (world-countries json has no licence).
  - **VF-05 City report pages** (`city-dashboard/city-report.mjs`): Welcome, Performance, Ranking, Temporal Analysis, 10 Year Overview + filter pane and notification panels; Temporal vs screenshot 2.83 %, Welcome 1.42 %; 515/515 text measures identical to DAX.
  - **VF-04 City tutorial** (`components/fidelity/city-tutorial/`): 23 step measures, 35 page steps 0.00 %; wired to every page's Tutorial button via `city-dashboard/city-report-tutorial.mjs` (`scripts/qa_fidelity_city_report_tutorial.py` 8/8).
  - **WEB-01** running list of interaction references (`docs/WEB_INTERACTION_REFERENCES.md`, `catalog/web-interaction-references.json`) and the original `components/concepts/with-without-toggle/` (`ORIGINAL_CONCEPT`; idea from fraserlight.com, nothing copied).
  - Tooling: `scripts/qa_gallery.py` (gallery smoke test), template catalog keeps component credit when a page reuses a component.
- **Templates ported: 82 of 91.** Remaining: 4 Peaches tutorial guides, 3 City ranking cells, `_Test-Donut-SVG`, `Field-Parameter---Icon-URL` — in progress on `vf/04-peaches-tutorial-ranking-cells`.
- **Tests:** `npm run check` → 210 Node tests + 3 validators pass; gallery 19 source-based entries, 16 live mounts, no errors at 1440/390; post-merge re-runs of the City Executive Summary, City pages and Peaches pages QA → 0 failures.
- **Reuse by other repositories (owner question 2026-12-09) — in progress, not merged:** `vf/09-consumer-kit` (library index, export tool with dependency closure, consumer simulation, `docs/USING_THIS_LIBRARY.md`, agent skill draft, AGENTS snippet), `vf/09-kit-dashboard` and `vf/09-kit-charts` (domain-neutral APIs over the ports with pixel-equivalence proofs), `vf/09-render-cli` (JSON → PNG / self-contained HTML / SVG), `vf/09-usage-docs` (USAGE.md + input.schema.json per component, tested examples, defect list). These agents were interrupted by an API rate limit on 2026-12-09 and resumed on 2026-12-10.
- **Owner decisions pending:** material deviations — KPI row D1/D5; City Executive Summary D1/D3; City pages DW1/DW2/DW4/DS2; City tutorial D6; Peaches pages D1/D2/D4/D13; Assisted Report D1/D2/D3/D5; design systems D4/D6. Open questions: YoY pill highlight mode (VF-04 N1), Peaches footer credit wording, committing renders of the upstream Assisted Report page as evidence.
- **NOT_RUN (all items):** owner visual verdict, Firefox/Safari, screen readers, Power BI rendering, real high-contrast themes, touch devices.
- **Next action:** merge the five reuse-readiness branches and the remaining-templates branch as they report; regenerate the library index after each merge; then run a black-box "fresh consumer" trial from a scratch project.

## Checkpoint (2026-12-23) — branch `vf/09-integration-2026-12-23`, on top of PR #13 (local, not pushed)
- **Templates:** PR #13 already holds all 91 (82 in the checkpoint above was the state before its last commits).
- **VF-09 joined into one branch:** consumer kit (library index, export tool, consumer simulation, `docs/USING_THIS_LIBRARY.md`), chart kit, dashboard kit, render CLI (`docs/RENDERING_FIGURES.md`) and the usage docs with JSON Schemas, including the unfinished work from the five `backup/wip-2026-12-21-*` branches.
- **Defects found and fixed:** Peaches Overview and Trade lost all sizes below 1000 px; an explanation did not close on a second tap; focus was lost after a page change in the kit's report shell; unsafe `idPrefix` values and `//host` image URLs were accepted; the render CLI crashed on `--list` and started a browser before it checked its arguments. Known open defects: `docs/handoff/usage-docs.md`.
- **Issue #9 / #2:** `qa_components.py` no longer needs `/usr/bin/chromium`; `scripts/qa_local_pages.py` checks Knowledge Explorer, research leads and the component demo over HTTP at five widths, in dark and forced colours and under reduced motion.
- **New dependency of `npm run check`:** the Python package `jsonschema` 4.x (usage schemas).
- **Not done:** usage pages for the 16 items under `notStarted` in `components/fidelity/usage-manifest.json`; the agent skill draft and the AGENTS snippet; Assisted Report and Peaches chart styles in the chart kit; filter, notification and insight panels and tables in the dashboard kit.
- **Checks in the night to 2026-12-24** (Chromium 151, Windows 11), on `7300f40`: `npm run check` passes (280 + 86 Node tests, 3 validators); `qa_local_pages.py` 115 of 115; `qa_components.py`, `qa_opportunities.py`, `qa_gallery.py`, the Peaches, City, misc-template and design-system scripts with `--upstream`, `qa_kit_dashboard.py`, `qa_kit_charts.py` and `qa_usage_examples.py`: 0 failures.
- **Found by that night and fixed after it:** both tutorials added a second layer when mounted on server-rendered markup; the library index named no stylesheet for the two kits, so their exported examples were unstyled; the render CLI gave a misleading reason for `city-metric-image`; `qa_kit_dashboard.py --evidence` copied nothing.
- **Owner decisions pending:** the 20 material deviations marked `PENDING` in `catalog/visual-fidelity/patterns.json`, and the three questions of the previous checkpoint.
- **Next action:** repeat the scripts that the fixes touch, then update PR #13.

## Checkpoint (2026-12-24, day) — same branch, local, not pushed
- **Read again, component by component,** by a second reader; each real fault has its own commit and, where a test can hold it without a browser, a test that failed before.
- **Kits:** a missing value is drawn as a gap; wrong axis steps, opacities, ids and look-alike names are refused or repaired; the sidebar fits a lower canvas.
- **Ports, for other data than the author's** (output for his data is unchanged): a year without data no longer stops Peaches Overview; charts whose values are all zero, negative or below 18 % are drawn; markup in a year and script addresses in the welcome link are harmless; several City reports on one page have their own ids; a long name in the trade tower no longer breaks beside its flag.
- **Checks that could pass without testing:** a name filter that matches nothing, a small missing part, a different picture size, a source page that did not load and the whole-page comparisons now fail. The DAX evaluator follows DAX for blanks, zero sections, signs and errors.
- **Next action:** repeat the browser scripts on this commit (they changed too), then update PR #13. The chart kit's evidence pictures are taken by that repeat.

## Checkpoint (2026-12-25) — branch `vf/10-expansion-2026-12-25`, on top of the integration branch and the prepared PR #11 (local, not pushed)
- **High-star source sweep:** 320 public repositories with 10,000 stars or more as research leads (`catalog/high-star-opportunity-matrix.json`, `docs/HIGH_STAR_SOURCE_SWEEP_2026-12-25.md`, `scripts/validate_high_star_sweep.py`), with a ranked list of twenty additions the library lacks. Nothing was copied, installed or run. The Knowledge Explorer loads the matrix as an eighth collection.
- **Addition No. 1 of that list, built:** a `DESIGN.md` per design system (`components/fidelity/design-systems/DESIGN-*.md`, `scripts/build_design_md.py`), generated from the token catalogue and the library index, exported with its design system (`design_doc` in the index and in the export manifest).
- **Repaired:** `safeImageUrl` took `/\host/x.png` and paths with a tab or line break for relative paths, although a browser reads them as another host; KPI-3, KPI-4 and KPI-5 of `docs/handoff/usage-docs.md` are closed, KPI-2 is recorded as source behaviour (N4).
- **A check that failed one run in three on unchanged code:** the cover comparison of `qa_fidelity_peaches_pages.py`. The source page alone is drawn in two ways by the browser (14 of 477 loads); a pair that differs only by blocks is now captured up to three times and every attempt is reported. The other fidelity scripts capture in the same way and were not changed: if one of them fails on a few blocks around one text, repeat it before reading it as a fault.
- **Checks on `19a6be2`** (Chromium 151, Windows 11): `npm run check` passes (326 + 86 Node tests, 5 validators and builders); `qa_kit_charts.py`, `qa_kit_dashboard.py`, `qa_consumer_simulation.py` (26 items), `render_component.py --batch` (10 of 10), `qa_gallery.py`, `qa_usage_examples.py`, `qa_local_pages.py` (115 of 115), `qa_components.py`, `qa_opportunities.py`, `qa_concept_with_without_toggle.py` and the full `qa_fidelity_peaches_pages.py`: 0 failures. On `8299fd4`, before the three later commits (which change no City, Assisted Report or design-system file): the four City scripts, the City report tutorial, the misc templates, the Assisted Report, the Peaches KPI row and trade tower and the design systems: 0 failures.
- **Not done:** everything the checkpoint of 2026-12-23 lists as not done, except the items above (usage pages for the 16 items, the agent skill and AGENTS snippet, Assisted Report and Peaches styles in the chart kit, panels and tables in the dashboard kit), the other open defects of `docs/handoff/usage-docs.md`, the geometry and evidence-receipt pilots of issue #2, and additions 2 to 20 of the sweep.
- **Owner decisions pending:** unchanged (the verdict on the 20 material deviations; how to merge PR #13).
- **Next action:** additions 2 to 4 of the sweep (consumer skill with a PASS/FAIL report, an icon subset, a default typeface), then the kits.

## Checkpoint (2026-12-26) — branch `vf/10-expansion-2026-12-25`, a pull request of its own on top of PR #13
- **The list of twenty from the sweep is built.** The table in `docs/HIGH_STAR_SOURCE_SWEEP_2026-12-25.md` names the place of each. New since the last checkpoint: 14 kits (`components/kit/`: type, icons, overlays, tour, skeleton, motion, schedule, diagram, deck, print, map, data, forms, site), six styles and seven more chart forms in the chart kit, nine more items in the dashboard kit, the workbench (`gallery/workbench.html`), token bridges, the consumer skill with a PASS/FAIL report, and nine page recipes (`recipes/`, `scripts/start_page.py`).
- **One look:** a page sets `--look-…` once and every neutral kit, the plain chart style and the data table follow, light and dark (`components/kit/README.md`).
- **Closed:** the 16 missing usage pages, the panels and the table of the dashboard kit, the Assisted Report and Peaches chart styles, the two pilots of issue #2, and the open defects of `docs/handoff/usage-docs.md` except those listed there as open.
- **Second reading:** every kit, recipe and tool was read by an agent that did not write it, twice where numbers are read or summed, and the findings are repaired. Left open on purpose: `quiet` places of a map are pale, a scatter chart under about 225 px with long axis numbers has a narrow plot, a line chart of one single month is one dot, and the points marked open in `docs/handoff/usage-docs.md`.
- **One rounding rule** (`components/fidelity/peaches-kpi-row/rounding.mjs`, FMT-1, decided by the owner on 2026-12-26): half away from zero on the digits that are printed, in the ports, the kits and the recipes. The comparisons with the sources did not change by a pixel.
- **Firefox and WebKit:** `scripts/qa_in_browser.py` runs the browser scripts there; five faults that only Safari showed are repaired. What was asked and what cannot be asked: `components/kit/README.md`, "Browsers".
- **Checks** (Windows 11): `npm run check`: 819 + 290 Node tests and all validators and builders. All 45 parts of the browser scripts ran in Chromium 151 on `6a12efd` with 0 failures: the comparisons with the pinned sources (City pages, dashboard, tutorials and ten components, Peaches pages, KPI row and tower, Assisted Report, the other templates, design systems), every kit, recipes, workbench, 26 usage examples at two widths, 139 local pages, mounting twenty times 79 of 79, consumer simulation 40 items, gallery, components, opportunities, toggle. What changed after it (numbers in CSV files, the dashboard recipe, the distance under a block of code) was run again on `8879213`: recipes 106 of 106, workbench, print, dashboard kit, usage examples, local pages, consumer simulation, gallery, 0 failures. Firefox and WebKit ran on `8879213`. After a last change of the plain charts (no new drawing when a typeface loads that changes nothing) charts, dashboard kit, recipes, workbench, usage examples, public pages and mounting ran once more on `805323c`, 0 failures.
- **NOT_RUN:** owner visual verdict, Safari itself, phones and touch devices, screen readers, a real high-contrast theme, Power BI rendering.
- **Owner decisions pending:** the verdict on the material deviations marked `PENDING` in `catalog/visual-fidelity/patterns.json`; the merge of PR #13 and of the pull request on top of it.
- **Next action:** the owner's look at the recipes and the workbench.

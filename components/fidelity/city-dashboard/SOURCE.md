# City Sustainability Scorecard — Executive Summary page (VF-05)

**Fidelity status:** `SOURCE_ADAPTATION_PENDING` (awaiting owner review) · **QA status:** `VISUALLY_CHECKED` (isolated Chromium, evidence below) · **Not** `SOURCE_FAITHFUL`, **not** `ADOPTED`.

## Source

| | |
|---|---|
| Work | *City Sustainability Scorecard* — Power BI World Championship 2026 (Round I) report by Gus Bavia |
| Repository | [gusbavia/city-sustainability-scorecard](https://github.com/gusbavia/city-sustainability-scorecard) |
| Pinned commit | `87020be37c73b8b5e34c91407919987e55e75780` |
| Page | `src/Report/sections/001_Executive Summary/` (section, page config, 85 visual containers) — extracted to [`catalog/visual-fidelity/report-layouts/city.json`](../../../catalog/visual-fidelity/report-layouts/city.json) by `scripts/extract_pbi_layout.py` |
| Page background | `src/StaticResources/RegisteredResources/Page_17161849696096181.svg` — vector parts only (canvas, content panel, header pill, card and panel frames) |
| HTML measures | `dax/12-titles-and-text/Page-1---Header---Title-and-Context.dax` (+ the Page 2/3/4 header variants), `dax/05-html-cards/Page-1---Card---{Livability,Rank,Strongest-Dimension,Weakest-Dimension}-HTML.dax`, `dax/06-html-visuals/Page-1---{Line-Chart,Bar-Chart,Table}---HTML-Header-V2.dax` |
| Measure semantics | `dax/07-normalisation-scoring`, `08-dimensions-strongest-weakest`, `09-ranking`, `10-temporal-analysis`, `11-colours-and-icons/Page-1---Bar-Chart-Color.dax`, `13-metrics-and-aggregates`, `14-helpers/Page-1---Line-Chart---Y-Axis-*-Smart.dax`; model tables in `src/Model/tables/*.tmdl` |
| Licence | MIT, Copyright (c) 2026 Gus Bavia — copy in [`LICENSE-city-sustainability-scorecard.txt`](./LICENSE-city-sustainability-scorecard.txt) |
| Not used | The embedded raster navigation background and the Power BI World Championship logo inside the page SVG, the field-parameter photographs (author CDN), the `.pbix`, the competition dataset and its city names |

## What was ported

- **Page geometry.** Every visible container at its report position, size and z order (`EXEC_LAYOUT` in `city-dashboard.mjs`, each entry naming its container folder). Children of groups are positioned relative to the group upstream; the extractor resolves absolute boxes.
- **HTML measures,** character for character: inline styles, SVG icons, copy, tooltips, colour rules (`#0066CC` / `#C75B5B` / `#C62828`), the flip-up explanation overlay (0.4 s `cubic-bezier(0.165, 0.84, 0.44, 1)`) and the chart headers' 0.8 s fade-in-up. Each measure's `<style>` block moved into `city-dashboard.css`, scoped under `.cty`.
- **Measure logic** (`city-data.mjs`): averages per metric, All Cities benchmark, dense rank, rank context, performance tier (percentile ⅓ / ⅔), strongest/weakest dimension (Housing and Emissions inverted, SWITCH tie order), trend direction (±2 points between the hard-coded 2015 and 2024), period change %, YoY change, years above average, smart axis min/max (padding 15/12/10/8 %, rounding 1/2/5), top city, biggest YoY gain, bar colour ramp. DAX BLANK arithmetic and FORMAT rounding are reproduced.
- **Native visuals,** rebuilt from their configuration (`city-native.mjs`): page navigator "Choose a Page" (rows, fills, bold selection), navigation icons (decoded `sourceUrl` SVGs at 77 % transparency), Tutorial action button, filter and notification icons with their hover/press variants and the 6 s "calm pulse" dot, the advanced slicer metric tiles (2 × 2 cards, 54/70/0 % image transparency, Green Space removed by the visual-level filter), the Trend / Compare / Ranking bookmark navigator, the smooth line chart (#1874CA city with markers, dashed #B0BEC5 benchmark, data labels, dotted year gridlines, italic legend bottom right), the clustered column chart with its Benchmark reference line, and the ranking table.
- **Interaction.** Tiles select the metric (click, arrow keys); the toggle switches the three bookmark views; nav items and icons emit `onAction`.

## Deviations (reviewer acceptance pending for all)

| ID | Material | Change | Why |
|---|---|---|---|
| D1 | **Yes** | Sidebar backdrop, logo and the metric-tile photographs replaced by this repository's own vector art (`city-art.mjs`) with the same composition (navy field, two teal waves, particle crest; skyline / house / bus / smokestacks scenes); callers may pass licensed tile images | Raster media and the event logo have no stated licence; no hot-linking |
| D2 | No | `SUPPORT` label is live text instead of the outlined Figma path | Accessible, same position and size (measured) |
| D3 | **Yes** | Below 1000 px container width the canvas reflows: dark page bar, header, 2-up cards (1-up ≤ 520 px), tiles, toggle, chart panel | Power BI pages are a fixed 1280 × 720 canvas; scaled down it becomes unreadable on phones |
| D4 | No | Canvas scaled with `transform: scale()` from a ResizeObserver; without JavaScript it stays 1:1 and scrolls | Power BI "Fit to page" |
| D5 | No | Cards are focusable; explanation also on keyboard focus and on tap; Esc closes. Tiles are a radiogroup, the toggle uses `aria-pressed`, the navigator is a `nav` list with `aria-current` | Hover-only disclosure and image buttons excluded keyboard/touch users |
| D6 | No | Measure `<style>` blocks scoped under `.cty`; `body{overflow:hidden!important}` dropped | Power BI isolates each visual; one page would otherwise share `.card-content`, `.tooltip-overlay` |
| D7 | No | Line chart data labels use `.` by default (`decimal` option, `,` in the replica) | The author's screenshot was taken in a comma-decimal locale; the HTML measures use `.` |
| D8 | No | Data-label selection at `labelDensity 20` is approximated as first, last and local extremes; native chart geometry (plot insets, label offsets, legend) is MEASURED on the screenshot | Power BI's label-collision algorithm is not public |
| D9 | No | Filter and notification panels, tutorial overlays and the Welcome page are not on this page yet (the buttons emit `onAction`) | Separate measures (`Filter-Panel---Complete`, `Notifications-Panel---Complete`, `Tutorial-*`) — see VF-04 City components |

## Observations (kept as source behaviour)

- **N1** The HTML Content visual renders measures with 16 px text and `line-height: 1.5`; only that pair puts the card rows where the screenshot has them (swept 20 combinations; MEASURED). Both QA sides use it.
- **N2** The author's screenshot is internally inconsistent: the card says All Cities Avg 57.9 for 2024 and "10 of 10 years above avg", while the chart's dashed benchmark ends near 61.4 and crosses above the city in 2021. The replica keeps the card values (benchmark 57.9 in 2024), so its header reads "9 of 10" and the dashed line ends lower.
- **N3** Contrast (computed): `#999999` labels on white 2.85:1; `#C75B5B` 4.13:1; tile labels are white on 46 %-opacity art (unselected) — low contrast by design upstream.
- **N4** "Transit Score" (Strongest/Weakest name) vs "Transit Quality" (metric name) — the cards' icon SWITCH accepts both; tooltips fall back to the generic text for "Transit Score". Kept.
- **N5** The Rank card tooltip mentions tiers "from 'Elite' to 'Improving'" while the measure returns Upper/Middle/Lower Tier. Kept.

## Evidence

2026-12-09, Chromium 151 via Playwright, Windows 11. Command: `python scripts/qa_fidelity_city_dashboard.py --upstream <checkout at the pin> --evidence` → `docs/evidence/vf-05-city-exec/` ([`report.json`](../../../docs/evidence/vf-05-city-exec/report.json)); 0 failures.

| Check | Result (computed) |
|---|---|
| 8 HTML measures × 6 states (base, Housing, Emissions/Compare, All Cities, long labels, sparse years) rebuilt from the DAX by `scripts/dax_eval.py`, DPR 2 | 0.00 % differing pixels in all 48 pairs |
| Card hover (Livability, Strongest) vs upstream hover | 0.00 % |
| Whole page (replica fixture) vs `docs/screenshots/executive-summary.png`, placeholder art masked, threshold 40 | 1.87 % — city name, "9 of 10" (N2), benchmark line end (N2), sidebar art edges, tile labels over different art |
| Region alignment vs screenshot | cards and their rows 0 px offset; header 0; navigation 0; chart axis/plot ≤ 1 px |
| Hover, focus, Esc, tap, tiles (click + arrows), view toggle | PASS |
| Hostile host CSS (`div{padding}`, `button{…}`, `*{box-sizing:border-box}` …) | 0.0 % change |
| Demo at 1440/1024/768/390/320 × reduced motion | no horizontal overflow, no clipped visual, no console error, transitions `0s` under reduce |
| Requests outside the local server | none |
| Forced colours | screenshot only (`page-forced-colors.png`) |

The evidence heat map is drawn on the adaptation; the author's screenshot is not re-published.

Node: `node --test components/tests/fidelity-city-dashboard.test.mjs`.

## NOT_RUN

Owner visual verdict; Firefox and Safari; screen readers; Power BI Desktop / Service rendering; real Segoe UI absence (non-Windows fallback fonts); the other City pages (Performance, Ranking, Temporal Analysis, 10-Year Overview, Welcome) — see the roadmap checkpoint.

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
| D9 | No | On the standalone Executive Summary mount the filter, notification and Tutorial buttons only emit `onAction`; the full report (`city-report.mjs`) wires the panels, and `city-report-tutorial.mjs` attaches the tutorial walkthrough (`../city-tutorial/`) to the Tutorial button of every page | Separate measures; the tutorial host must be a sibling of the report target |
| D10 | No | The input is checked and a wrong field is named; `warnings` / `computeReportWarnings` name what is drawn as in the source but is probably not meant (N12, N13, a selected city without rows, rows of cities that are not listed, several rows for one city and year, scores outside 0 to 100); a history table row without a year in the sparkline range has an empty cell | The source reads a data model whose relations and types are checked by Power BI |

## Observations (kept as source behaviour)

- **N1** The HTML Content visual renders measures with 16 px text and `line-height: 1.5`; only that pair puts the card rows where the screenshot has them (swept 20 combinations; MEASURED). Both QA sides use it.
- **N2** The author's screenshot is internally inconsistent: the card says All Cities Avg 57.9 for 2024 and "10 of 10 years above avg", while the chart's dashed benchmark ends near 61.4 and crosses above the city in 2021. The replica keeps the card values (benchmark 57.9 in 2024), so its header reads "9 of 10" and the dashed line ends lower.
- **N3** Contrast (computed): `#999999` labels on white 2.85:1; `#C75B5B` 4.13:1; tile labels are white on 46 %-opacity art (unselected) — low contrast by design upstream.
- **N4** "Transit Score" (Strongest/Weakest name) vs "Transit Quality" (metric name) — the cards' icon SWITCH accepts both; tooltips fall back to the generic text for "Transit Score". Kept.
- **N12** The header measures of the Executive Summary, Performance and Ranking pages read `SELECTEDVALUE(Year, YEAR(TODAY()))`: without one selected year they print today's year above averages of all years. Kept; `allYearsLabel` prints a text of the caller instead (D10).
- **N13** "2015-2024", "over 10 years", "of 10 years above avg" and the two years the change is measured between are literals of the measures, whatever the model holds. Kept; the models' `warnings` say so (D10).
- **N5** The Rank card tooltip mentions tiers "from 'Elite' to 'Improving'" while the measure returns Upper/Middle/Lower Tier. Kept.

## Evidence

2026-12-09, Chromium 151 via Playwright, Windows 11. Command: `python scripts/qa_fidelity_city_dashboard.py --upstream <checkout at the pin> --evidence` → `docs/evidence/vf-05-city-exec/` ([`report.json`](../../../docs/evidence/vf-05-city-exec/report.json)); 0 failures.

| Check | Result (computed) |
|---|---|
| 8 HTML measures × 6 states (base, Housing, Emissions/Compare, All Cities, long labels, sparse years) rebuilt from the DAX by `scripts/dax_eval.py`, DPR 2 | 0.00 % differing pixels in all 48 pairs |
| Card hover (Livability, Strongest) vs upstream hover | 0.00 % |
| Whole page (replica fixture) vs `docs/screenshots/executive-summary.png`, placeholder art masked, threshold 40 | 1.76 % (1.87 % before the navigator row fix, N11) — city name, "9 of 10" (N2), benchmark line end (N2), sidebar art edges, tile labels over different art |
| Region alignment vs screenshot | cards and their rows 0 px offset; header 0; navigation 0; chart axis/plot ≤ 1 px |
| Hover, focus, Esc, tap, tiles (click + arrows), view toggle | PASS |
| Hostile host CSS (`div{padding}`, `button{…}`, `*{box-sizing:border-box}` …) | 0.0 % change |
| Demo at 1440/1024/768/390/320 × reduced motion | no horizontal overflow, no clipped visual, no console error, transitions `0s` under reduce |
| Requests outside the local server | none |
| Forced colours | screenshot only (`page-forced-colors.png`) |

The evidence heat map is drawn on the adaptation; the author's screenshot is not re-published.

Node: `node --test components/tests/fidelity-city-dashboard.test.mjs`.

## NOT_RUN

Owner visual verdict; Firefox and Safari; screen readers; Power BI Desktop / Service rendering; real Segoe UI absence (non-Windows fallback fonts). The other City pages are in the report section below.

---

# Report pages — Welcome, Performance, Ranking, Temporal Analysis, 10 Year Overview, filter pane, notifications (VF-05 city pages)

**Fidelity status:** `SOURCE_ADAPTATION_PENDING` (awaiting owner review) · **QA status:** `VISUALLY_CHECKED` (isolated Chromium) · **Not** `SOURCE_FAITHFUL`, **not** `ADOPTED`.

Entry points: `city-report.mjs` (`renderCityReport`, `mountCityReport`), demo `report-demo.html`, fixtures `report-fixtures.mjs`, styles `city-report.css` (load after `city-dashboard.css`). The Executive Summary inside the report is the page above, unchanged (same markup; its bell/filter icons now open the panels).

## Source

| | |
|---|---|
| Pages | `src/Report/sections/{000_Welcome,002_Performance,003_Ranking,004_Temporal Analysis,005_10 Year Overview}` → `catalog/visual-fidelity/report-layouts/city.json` (`abs` boxes, z) |
| Page backgrounds | `src/StaticResources/RegisteredResources/Page_{28484639000939793,307821296436392078,45182024128923196,6040743503529796055}.svg` — vector parts only (canvas, panel and card frames, chevrons); the embedded raster backdrop and event logo are not used |
| HTML measures ported here | `dax/05-html-cards/Page-2---Overall-Performance-Card-HTML.dax`, `dax/11-colours-and-icons/Icon---{Livability,Housing,Transit,Emissions,Green-Space}.dax`, `dax/04-html-panels/Filter-Panel---Complete.dax`, `dax/06-html-visuals/Video_HTML_MP4_Intro_Final_V6.dax` (text and layout only), headers `Page-2/3/4---Header---*` (existing `renderPageHeader`) |
| Text / colour measures | `dax/10-temporal-analysis/Page-2---Temporal-Analysis---{Title,Subtitle}.dax`, `dax/12-titles-and-text/Page-2---*---{Title,Subtitle}.dax`, `dax/11-colours-and-icons/Page-2---*---Color.dax`, `Analysis---Trend-Direction-*.dax`, `Analysis---Years-Above-Avg-*.dax`, `Analysis---Period-Change-*.dax`, `dax/12-titles-and-text/Subtitle---*.dax`, `dax/11-colours-and-icons/Bar-Chart-Color---*.dax`, `dax/13-metrics-and-aggregates/Bar-Chart---*.dax`, `Page-2---Avg-Global-*.dax` |
| Reused VF-04 ports | `city-performance-insight`, `city-radar`, `city-dimension-card` (Performance); `city-rank-card` (Ranking); `city-yoy-pill`, `city-trend-sparkline`, `city-peak-card` (10 Year Overview); `city-notifications-panel` (all pages); `city-shared` (disclosure wiring) |
| Native visuals | 5 `lineChart` (Temporal), 5 `clusteredBarChart` (Ranking), `tableEx` "Historical Performance Data" (columns, widths, formatting, display names and sort from its `config.json`), image buttons (decoded `sourceUrl` SVG), `actionButton` back, page navigators |
| Screenshots used for comparison | `docs/screenshots/temporal-analysis.png`, `home.png` (not copied) |
| Licence | MIT, Copyright (c) 2026 Gus Bavia — [`LICENSE-city-sustainability-scorecard.txt`](./LICENSE-city-sustainability-scorecard.txt) |
| Not used | cover videos and trophy image (author CDN), the "CONNECT LINKEDIN" mark and link, the raster filter-pane backdrop and close icons, the event logo, the dataset |

## What was ported

- **Shell, per page:** frame from the page SVG, page navigator (all pages switch; the hidden 10 Year Overview is reached by its image button and left by the Back button), navigation icons, Tutorial button, header measure, filter and bell icons — every container at its report box and z order.
- **Temporal Analysis:** five line charts from their config (categorical year axis, values on the right in `#b3b3b3` 8 pt, dotted `#C8C6C4` gridlines, `#0A1628` smooth city line stroke 1 with size-4 markers, dashed `#B3B3B3` benchmark stroke 2 at 26 % / 23 % transparency) with the dynamic title (trend + arrow), title colour and italic subtitle measures; the Overall Performance card ported from DAX (score, 2 s arrow pulse, strongest/weakest, slide-in Quick Guide); the 10-Year Overview button.
- **Performance:** Page-2 header, Insight card, radar, six dimension cards (VF-04), 10-Year Overview button.
- **Ranking:** five Icon measures, five clustered bar charts (title, measure subtitle, divider, bars sorted by the measure, selected city `#0066CC`, others `#E0E0E0`, 46 % fill transparency with matching border, 75 % inner padding, dotted gridlines, 8 pt labels), five rank cards with the count-up (VF-04).
- **10 Year Overview:** header, the table reconstructed from its config (17 columns in order with the author's display names and widths, years descending, `#F7F7F9` column backgrounds, 5 px white row grid, 76 × 22 images, styled headers), YoY pills and Combined Trend sparkline (VF-04), five peak cards in their `#F1F1F1`/radius-9 containers, Back button.
- **Welcome:** the cover measure's layout, type and the author's keyframes without media; its four page buttons navigate.
- **Filter pane and notifications** (bookmarked groups): dimming layer, backdrop, `Filter-Panel---Complete` with City and Year slicers (native selects at the slicer boxes) and close button; notifications use the page's measure (`Notifications-Panel---Complete` on the Executive Summary, `Page-2---Notifications-Panel` on Performance/Ranking, `Page-4---10-Year-Insights-Panel` on Temporal/10-Year). Dialog semantics, focus moves in, Tab is trapped, Esc or the close button closes and returns focus to the icon.

## Deviations (reviewer acceptance pending for all)

| ID | Material | Change | Why |
|---|---|---|---|
| DW1 | **Yes** | Welcome: no intro/signature video and no trophy image; original vector art where the video was; the author's fade-ins (4.8–6.2 s delays timed to the video) play at once (0 / 0.3 / 0.6 s) | Author-CDN media, rights not stated; no hot-linking |
| DW2 | **Yes** | Welcome copy: kicker "Source adaptation", footer "Synthetic data (design reference)" instead of the author credit and the event line (callers may pass their own text) | A synthetic-data adaptation must not read as the author's or the event's page |
| DW3 | No | Welcome: the measure's `.nav-btn` divs are buttons that navigate; the invisible page navigator laid over them is not reproduced | Same behaviour, keyboard accessible |
| DW4 | **Yes** | The "CONNECT LINKEDIN" image button is not rendered; `welcomeLink: { href, label }` shows a neutral button of the same shape and type at the same box | No third-party mark or personal link |
| DP1 | No | Filter-pane backdrop: `#002D48` at 30 % transparency with the 35 px left radius, without the raster image | Raster not licensed |
| DP2 | No | Close buttons: vector X instead of the raster "close-x" PNGs | Same |
| DP3 | No | Slicers rendered as native `select`s styled for the dark pane | Power BI dropdown slicer not reproducible; accessible |
| DT1 | No | Line-chart plot box, band insets, label positions, marker radius, dash pattern MEASURED on temporal-analysis.png | Power BI internals not public |
| DT2 | No | Auto value axis approximated (`autoAxis`: tick step for ~3 ticks, minimum floored, 10 % headroom); the replica passes the five axes MEASURED on the screenshot | Power BI's algorithm is not public; the observed axes (2-unit ticks for Livability, 10-unit for Housing/Transit) do not follow one simple rule |
| DR1 | No | Bar-chart label precision "0.0" (ASSUMED; the measures have no format string) and category label width estimated from the text length (max 50 %) | Power BI auto precision and label measurement not reproduced |
| DH1 | No | Table: the visual-level filter on `[Page 1 - Ranking Sort Order Paginated]` is not applied (it keeps every row on this page, N-O1); the table scrolls inside its box below the canvas width | — |
| DS1 | No | Year filter per page group: Executive Summary/Performance/Ranking share `year`; Temporal Analysis and 10 Year Overview use `periodYear` (default: all years, as in the screenshot) | Slicer sync groups are not in the export |
| DS2 | **Yes** | Below 1000 px each page reflows into the stacked layout (D3); panels keep their canvas geometry anchored to the left/right edge | Phones |
| DS3 | No | Not ported: the 23 `Tutorial-*` overlays (the Tutorial buttons emit `onAction('tutorial')`) | Separate work item |

## Observations (kept as source behaviour)

- **N6** `[Analysis - Period Change %]` (first part of every temporal subtitle) reads the Parameter selection, which the Temporal page does not have, so it is BLANK and the subtitle starts with " over 10 years" — exactly as on the author's screenshot.
- **N7** Power BI's HTML Content visual lays measures out with **border-box** sizing (MEASURED): the Overall card's 60 % column includes its 20 px padding (text at x = 965 on temporal-analysis.png) and the Welcome buttons are 190 px including their border (home.png). The port applies border-box to these measures and the QA reconstruction uses it on both sides. (The Executive Summary measures are unaffected.)
- **N8** Years Above Avg with no city selected: the city score is BLANK, so Housing/Emissions (`<`) count every year and the others count none — the measure then returns BLANK and the subtitle reads " of 10 years above avg". Kept.
- **N9** The Ranking bar charts show the literal titles "Livability Bar Chart" … (title text in the config); their Benchmark reference line reads `[All Cities Benchmark]`, BLANK without a Parameter selection, so it is not drawn.
- **N10** The Performance page's housing card is bound to `Page 1 - Card - Housing Affordability HTML`; the VF-04 `Page-2` housing card is used (same markup family).
- **N11** Page navigator rows are 26 px apart on both author screenshots; the Executive Summary CSS had 27 px (collapsing margins) and is fixed (MEASURED).
- **N-O1** The table's visual filter `[Page 1 - Ranking Sort Order Paginated] is not blank` ranks a BLANK metric (no Parameter) — every city ranks 1, so no row is removed.

## Evidence

2026-12-09, Chromium via Playwright, Windows 11. `python scripts/qa_fidelity_city_pages.py --upstream <checkout at the pin> --evidence` → [`docs/evidence/vf-05-city-pages/`](../../../docs/evidence/vf-05-city-pages/) ([`report.json`](../../../docs/evidence/vf-05-city-pages/report.json)); 0 failures.

| Check | Result (computed) |
|---|---|
| Text measures (5 temporal titles, subtitles, colours, trend directions, period changes × 5 states; 5 ranking subtitles, bar colours, values, sort × 3 states) evaluated from the DAX with base values computed in Python from the rows | 515 / 515 identical |
| Overall Performance card × 5 states (replica, base, all cities, one year, declining) vs DAX reconstruction, DPR 2 | 0.07 % max differing pixels |
| Icon × 5, Filter Panel × 3, Page-2/3/4 headers × 3 states each | 0.00 % |
| Welcome cover vs DAX reconstruction (media VARs emptied, same copy) | 0.43 % |
| Temporal page (replica) vs temporal-analysis.png, dimming layer composited, tutorial card and placeholder art masked, threshold 40 | 2.83 % — charts 3.6–4.1 % (anti-aliased text, benchmark lines read from pixels, title/subtitle advance widths ±2 %), header 3.6 % (city name), navigation 7.4 % (art behind the menu; the menu text sits 1 px higher on this screenshot than on executive-summary.png, to which the navigator is aligned) |
| Welcome (copy injected at QA time only, art off) vs home.png, logo and LinkedIn masked | 1.42 % |
| Navigation, nav/back buttons, filter pane (focus in, Tab trap, slicers filter, Esc returns focus), notifications, Overall card hover/focus/Esc/tap, Executive Summary tiles/toggle/bell inside the report, reduced motion | 24 / 24 PASS |
| Hostile host CSS on 8 states | 0.0 % change each |
| `report-demo.html` × 8 states × 1440/1024/768/390/320 × reduced motion | 80 / 80: no horizontal overflow, no visual outside the root, no errors |
| Requests outside the local server | none |

Node: `node --test components/tests/fidelity-city-pages.test.mjs`.

## NOT_RUN

Owner visual verdict; Firefox and Safari; screen readers; Power BI rendering of the Performance, Ranking and 10 Year Overview pages (no author screenshot exists — those pages are compared at measure level only); tutorial overlays; non-Windows fonts.

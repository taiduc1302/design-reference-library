# The World of Peaches — report pages (VF-05)

**Fidelity status:** `SOURCE_ADAPTATION_PENDING` (awaiting owner review) · **QA status:** `VISUALLY_CHECKED` for the pages listed under Evidence (isolated Chromium) · **Not** `SOURCE_FAITHFUL`, **not** `ADOPTED`.

## Source

| | |
|---|---|
| Work | *The World of Peaches* — Power BI World Championship 2026 report by Gus Bavia |
| Repository | [gusbavia/the-world-of-peaches](https://github.com/gusbavia/the-world-of-peaches) |
| Pinned commit | `0692068e53acf75550c0290824f0fc0aa6090a8a` (clone verified at the pin, clean tree, 2026-12-09) |
| Pages | `src/Report/sections/{000_Welcome,001_Overview,002_Production,003_Trade,004_Tabular View}/` (section, page config, visual containers) — extracted to [`catalog/visual-fidelity/report-layouts/peaches.json`](../../../catalog/visual-fidelity/report-layouts/peaches.json) by `scripts/extract_pbi_layout.py` |
| HTML measures | `dax/Page-1---001---KPI-Row.dax` (reused component), `Page-1---002---Overview-Trend-Chart.dax`, `Page-1---003---Continental-Share.dax`, `Page-1---004---Map-Value.dax`; `Page-3---001---Trade-Insight.dax`, `Page-3---002---Trade-Bar-Chart.dax`, `Page-3---003---Map-Header-Combo.dax`, `Page-3---004---Map-Value.dax`, `Page-3---005---KPI-Trade-Tower.dax` (reused component); `Page-2---000---KPI-Row.dax`, `Page-2---001---Production-Waffle.dax`, `Page-2---002---Volume-Efficiency.dax`; `Page-4---001---Tabular-View.dax`; `Page-0---001---Cover.dax`, `Page-0---002/0021---Explore-Button*.dax`, `Page-0---005/0051/006/0061.dax` (Welcome image buttons) |
| Model | `src/Model/tables/{Peach Production,Peach Trade,Countries,Year,Page * Slicer}.tmdl`, `relationships.tmdl` |
| Native visuals | `visualContainers/*/config.json` + theme `src/StaticResources/RegisteredResources/Peach.Theme*.json` (`visualStyles`: `slicer`, `advancedSlicerVisual` "*", `pageNavigator` "*", `image` "How to Read") |
| Page backgrounds | `src/StaticResources/RegisteredResources/Page_*.png` (2560 × 1440 wireframes) — **measured, not vendored**: redrawn in `peaches-native.mjs` (D3) |
| Licence | MIT, Copyright (c) 2026 Gus Bavia — copy in [`LICENSE-the-world-of-peaches.txt`](./LICENSE-the-world-of-peaches.txt) |
| Not used | The author's CDN photographs and video loops (`pub-…r2.dev`), flags, the Power BI World Championship emblem inside the page backgrounds, `world-countries*.json` (D2), Google Fonts requests, the `.pbix`, FAOSTAT data |

`world-countries6605264845516694.json` / `world-countries9766024490075106.json` are TopoJSON topologies (115 KB, identical) with no licence, attribution or provenance in the file or the repository; the repository's MIT notice covers the author's own work only, and map geometry of this kind is usually derived from third-party datasets with their own terms. **Not copied** (D2).

## Files and API

| File | Content |
|---|---|
| `peaches-dashboard.mjs` | `renderPeachesPage(input)`, `mountPeachesDashboard(target, input, { onChange, onAction })` → `{ update, destroy, state }`, `renderVisual(key, input)`, `drawCharts(root, input)`, `computePage(input)` (JSON values the QA feeds to the DAX, and `warnings` about input that is drawn but probably not meant), `LAYOUTS`, `PAGES`, `PAGE_MODULES`, `normaliseState` |
| `peaches-page-overview.mjs`, `peaches-page-trade.mjs`, `peaches-page-production.mjs` | One module per page (`OVERVIEW`, `TRADE`, `PRODUCTION`, `TABULAR`, `WELCOME`): `layout` (abs boxes, z, container folder), `compute(model, ctx, state)`, `visuals`, optional `afterRender` / `bind`. Visual keys — Overview: `kpi`, `trend`, `metric`, `share`, `map`; Trade: `insight`, `bars`, `flow`, `mapHeader`, `tmap`, `tower`; Production: `kpi2`, `waffle`, `prodMetric`, `viewMode`, `volume`; Tabular View: `tabular`; Welcome: `cover`, `explore`, `link1`, `link2` |
| `peaches-data.mjs` | Model (`createModel`, `context`, `sum`, `perCountry`), DAX helpers (`fmt` = FORMAT, `roundHalfAway` = ROUND, `divide` = DIVIDE), Overview measure semantics |
| `peaches-measures.mjs` | Overview HTML measures: trend chart (header + the inline script ported to `buildTrendSvg` / `trendTooltip`), continental share ring |
| `peaches-native.mjs` | Page frame, page navigator, dropdown slicers, advanced (button) slicers, "How to read" image button, tile-map placeholder |
| `peaches-art.mjs` | Original art: emblem, navigation icons, sidebar gradient, insight / orchard / cover backdrops |
| `peaches-dashboard.css` | Measure `<style>` blocks (prefixed `wt-`, `wtb-`, `wmh-`, `wti-`, `wk-`, `wf-`, `wv-`, `wtv-`, `wc-`; scoped under `.wopd`), native-visual styles, stacked layout, reduced motion, forced colours |
| `fixtures.mjs` | `buildDataset()` (79 fictional countries × 2010–2024, FAOSTAT shape), `BASE` / `REPLICA` and stress `STATES` |

`input` = `{ data, page, year, firstYear?, continent, country, metric, prodMetric, viewMode, tradeFlow, heroImageUrl?, insightArt?, sourceLabel?, credit? }`. `data` = `{ countries: [{ name, continent, flagUrl? }], production: [{ country, year, element: 'Production'|'Area harvested'|'Yield', value }], trade: [{ country, year, element: 'Export value'|'Import value'|'Export quantity'|'Import quantity', value }] }` (units: t, ha, kg/ha, 1000 USD). Unknown continents and countries throw; image URLs are allow-listed (`https:`, relative, `data:image/…`); every string is escaped.

## What was ported

- **Page geometry.** Every visible container at its report position, size and z order (each layout entry names its container folder). Hidden-by-default containers (tutorial guides, close icons) are not rendered (D7).
- **Page frame.** The background rasters were measured — panel rectangles (radius 12, `#FFFFFF`, dark `#3D2F28`, trade sub-panels `#F7F7F6`), the 1 px `#E8E0D6` border, the 976 × 3 px header rule (`#F2BFA0 → #C96A3A`), title / subtitle / Year / Region labels, the sidebar (a single linear gradient fitted to 1 300 sampled colours, mean error 4/255), navigation pill (`#C96A3A`, radius 10) and label colours (`#FFFFFF` active, `#A09080`, Welcome `#8C7B6B`) — and redrawn as SVG.
- **HTML measures,** character for character: inline styles, copy, SVG icons, colour rules and the `<style>` blocks (prefixed, scoped under `.wopd`). Inline scripts are ported to pure string builders with the same arithmetic and element/attribute order, and their handlers to `bind()`: the trend chart (smooth path with tension 0.35, 15 % padding, peak / low call-outs, the two largest YoY gains and drops, hover tooltip; redrawn at the chart element's measured size like the script), the production waffle (top-5 carousel with 5 s auto-advance, pager, table view), the tabular view (grouping, search, sort, column toggles, collapsible groups, pager) and the Welcome cover.
- **Measure logic** (`compute` per page): CALCULATE filter contexts of the Year and Continent/Country slicers (`ALL('Year')`, `ALL('Countries')`, `ALL('Countries'[Continent])` and the context transition that keeps a country filter), HASONEVALUE branches, TOPN tie order, DIVIDE / BLANK arithmetic, FORMAT patterns (`0.#` keeps its decimal point like DAX), the China-parts exclusion of the trend chart, the SUBSTITUTE name chains per measure, and the top-5 cut-off of the trade map.
- **Native visuals** rebuilt from their configuration: page navigator (text hidden, hover fill `#D1CAC4` at 80 % transparency, radius 10 — labels are part of the frame as in the report), dropdown slicers (8 pt Segoe UI `#3C4653` on white, `#E6E6E6` border, MEASURED box insets), the advanced slicers (Table style, rounded 6, `#d9d9d9` lines, selected `#f0f0f0` bold `#202020`), the "How to read" image button (theme preset SVGs, default / hover) and the shape maps (placeholder, D2).
- **Reused components:** `peaches-kpi-row` (Page 1 KPI row) and `peaches-trade-tower` (Page 3 tower) render unchanged at 1 css px per canvas px; the dashboard only sets their unit and, for the tower, the Jost font the author's report shows (D6).

## Deviations (reviewer acceptance pending for all)

| ID | Material | Change | Why |
|---|---|---|---|
| D1 | **Yes** | Photographs and video loops (KPI hero, Trade Insight, Volume Efficiency, Welcome cover), flags and the event emblem replaced by this repository's own art (`peaches-art.mjs`, KPI fixtures); callers may pass licensed `heroImageUrl` / `insightArt` and `flagUrl` | Media rights not stated; no hot-linking |
| D2 | **Yes** | The two `shapeMap` visuals are replaced by a hex tile map (one tile per country of the filter context, grouped by continent, filled with the visual's own `linearGradient3` min / mid / max and blank-as-zero rule) | `world-countries*.json` has no licence or provenance (see Source) |
| D3 | No | Page backgrounds redrawn as SVG from measurements; title / labels are live text; navigation icons are own drawings | The rasters are author artwork with the event logo; live text is accessible |
| D4 | **Yes** | Below 1000 px container width the canvas reflows into a stack (page bar, slicers, visuals in reading order, reused components in their own responsive layouts) | A fixed 1280 × 720 canvas scaled to a phone is unreadable |
| D5 | No | Canvas scaled with `transform: scale()` from a ResizeObserver (≤ 1.5×) | Power BI "Fit to page" |
| D6 | No | Tower shown in Jost (`--wtt-font`), not the component's system-UI default | The author's screenshot shows Jost in every visual (the fonts were installed where it was captured) |
| D7 | No | Tutorial guides, close icons and bookmarks are not ported; "How to read" emits `onAction('tutorial')` | Separate onboarding measures (low priority in VF-04) |
| D8 | No | Hover-only content also opens on keyboard focus and tap; Esc closes; dropdowns are listboxes (arrows, Home/End, Enter, Esc); metric buttons are radio groups (arrows); the trend chart is focusable and steps through points with ←/→/Home/End | Hover-only disclosure excluded keyboard and touch users |
| D9 | No | Measure `<style>` blocks prefixed and scoped; `html,body{…}` rules applied to the visual box; `100vh` → `100%` | Power BI isolates each visual in its own frame |
| D10 | No | Footer credit reads "Design by Gus Bavia / the-world-of-peaches · MIT" instead of "Powered by Gus Bavia / www.gusbavia.com" (input `credit`) | Attribution without implying the author's endorsement of a template |
| D11 | No | Synthetic source label `SYNTH` in the KPI row footer (component D8) | Fictional data must not cite FAOSTAT |
| D12 | No | Reduced motion: drawn lines, fades, bar fills, ring ticks and the pulse appear in their final state | Accessibility |
| D13 | **Yes** | Welcome cover: the background video, mute button, intro-video thumb and modal and the author's logo are omitted; the author/event branding lines ("Gus Bavia Presents", "Power BI World Championship 2026 (FINAL)" and its logo) are replaced by neutral configurable copy (`COVER_TEXT`) and an original mark; "FAOSTAT Data" reads `<sourceLabel> Data`; the LinkedIn / gusbavia.com image buttons become "Source · GitHub" and "Licence · MIT" links to the pinned repository (same pill geometry, own icons). The reconstruction applies the same substitutions (listed in `computePage().media`) | Media rights; no impersonation of the author or the event; fictional data |
| D14 | No | Waffle auto-advance (5 s) pauses on hover and focus and is off under reduced motion; pager dots and table pager are buttons; tabular toolbar is keyboard-operable (Enter collapses a group) | Moving content must be pausable; keyboard access |
| D15 | No | The page reset's `min-width: 0` is restored to `auto` on the waffle and Production KPI flex children so long names lay out as upstream | Host-CSS isolation must not change the author's flex layout |
| D16 | No | Fonts the cover requests but the vendored subset lacks (Cormorant 400, Jost 200/700) fall back to the nearest vendored weight; the 180 × 40 Welcome link images are fitted into their 154 × 34 boxes (no Welcome screenshot to check — ASSUMED) | Vendored OFL subset only (VF-03) |
| D17 | No | Empty filter contexts show 0 where DAX would concatenate a BLANK (e.g. `$M`) in the Map Header and the trade tower. A selection or a year without rows (2026-12-25): the CAGR card and the map header's CAGR print "–". By the measures' arithmetic (read, not run in Power BI) the card would say "CAGR 2010—", "0.%" and "-2010-year growth" when the selection has rows in other years only (`_LatestYear` BLANK, `_MinYear` 2010, `_N` -2010), and "CAGR —", "-year growth" when it has none at all; the map header would print "-2010-YEAR CAGR" and raise 0 to the power 1 / -2010. From 2010 to 2010 the map header raises 1 to the power 1 / 0; the port prints "–" there too. The trade tower is drawn with the rows there are, the Trade Insight says that no country has a value when nobody trades, the cover's year range is the bare dash of the measure, and the Year slicer names the year asked for. Without any row the year is 2024, the end of the source's Year table | The port printed "Infinity" or a blank, or stopped. Whether the source's data reach these states was not checked: its Region slicer carries no filter (`filters.json` of the visual is empty), so it offers every country of the table, also one without production |
| D18 | No | Trend chart in a narrow container (less than 30 px from year to year, about 510 px of chart for 15 years): a year or value label that would touch one already placed, or a PEAK / LOW call-out, is left out; the best, the worst and the latest years are placed first, and the tooltip still gives every year. At the report's own size (566 px, 34 px per year) every label is drawn as before | The measure's script draws at one size and labels every point; in the stacked layout of D4 the labels ran into each other (measured at 390 and 320 px) |
| D19 | No | Trend chart, the changes below the years ("+6.2%", "-2.8%"): where two of them would touch, the later one stands 8 px lower, below its own year; where there is no room on the second line either, it is left out, and the tooltip gives it. The largest gain and the largest drop choose first. In a narrow container the 0 of the balance axis counts as a label of D18: a value that would touch it is left out, and it is left out itself under a call-out; the words PEAK and LOW do not leave the top of the chart. With the author's numbers nothing touches at the report's own size, so nothing moves there | The measure's script prints all changes on one line and draws at one size. Run at 334 and 264 px (the chart in a 390 and a 320 px page) it covers the sign itself: "+6.2%" lay on "-2.8%" by 4.7 and 9.7 px, and a fall read as 2.8 %. At 566 px it takes changes of about 1,000 % and more in two years running |

## Observations (kept as source behaviour)

- **N1** The HTML Content visual renders measures with 16 px text and `line-height: 1.5` (as on the City page); both QA sides use it, and the KPI row inherits it inside the page.
- **N2** The trend chart's balance view clamps the axis to include 0, so an all-negative balance draws no zero line (the line would sit on the top edge).
- **N3** `Page-3 - 002` title is built as `LOWER("EXPORT") & " SHARE BY CONTINENT"` and shown uppercase by CSS.
- **N4** Trade Insight and Map Header measures load no web font; the author's screenshot nevertheless shows Jost / Cormorant (installed fonts), so the reconstruction gets the vendored fonts too.
- **N6** In the author's production screenshot the Page 2 KPI row renders in Segoe UI (its Google Fonts link evidently did not load there); the port uses the declared Jost, so that row differs in the page diff.
- **N7** The production screenshot caught the waffle mid-crossfade (ghost of the next slide, partly drawn dots).
- **N8** The Tabular View measure ignores the Region slicer and prints trade values, which are in 1000 USD, as dollars (e.g. "$110.2K"); DAX TOPN keeps ties, so the waffle's top 5 can hold six countries. All kept.
- **N5** Contrast (computed): muted `#98989D` on white 2.87:1, `#737378` 4.69:1, accent `#C96A3A` on white 3.75:1, import accent `#D4A86A` 2.19:1, nav labels `#A09080` on the sidebar ≈ 4.2:1 — low contrast by design upstream.

- **N9** The trend chart (`_MinYear`) and the map header (`_StartYear`) start in 2010 whatever the data hold (`dax/Page-1---002---Overview-Trend-Chart.dax`, `dax/Page-3---003---Map-Header-Combo.dax`): with data that start later the left part is empty and the growth is 0 %. Kept as the default; the input `firstYear` (not in the source) moves the start, and `computePage(input).warnings` says when it differs from the first year of the data.
- **N10** The Trade Insight measure joins the names of three countries, or the rank of the selected one, into fixed sentences without asking whether they exist. For a region with fewer than three traders, or a country without a value in the chosen flow, the BLANKs leave holes ("led by , and .", "ranked # of 78"). The port prints the same; `computePage().warnings` says so. Only when nobody trades at all does the card say that instead (D17).
- **N11** The trend chart's script returns when it has fewer than two values, so for 2010, the first year of the slicer, the box is empty. Kept; `computePage().warnings` says so.

## Evidence

2026-12-09, Chromium 151.0.7922.34 (Playwright, headless), Windows 11; 0 failures. Command: `python scripts/qa_fidelity_peaches_pages.py --upstream <checkout at the pin> --evidence` → [`docs/evidence/vf-05-peaches/`](../../../docs/evidence/vf-05-peaches/) ([`report.json`](../../../docs/evidence/vf-05-peaches/report.json)). Measure registry: the script itself (Overview, Trade) and `scripts/qa_peaches_pages_registry.py` (Production, Tabular View, Welcome).

| Check | Result (computed) |
|---|---|
| 12 HTML measures rebuilt from the pinned DAX by `scripts/dax_eval.py` (scoped) — the KPI row and tower through their own VF-03 / VF-04 reconstructions — each in 2–7 states (base, other metric / flow / view, continent, single country, long labels, sparse years), DPR 2 | 0.00 % in 63 of 72 pairs: trend, continental share (7 states); trade insight, bar chart, map header (6); production KPI row, waffle, volume efficiency (7 incl. Harvested / Yield / Table); tabular view (4); Welcome cover (2). KPI row 0.15 % (source label `SYNTH`, D11), 2.37 % long labels (component D6); tower 0.00 % except import flow 2.42 % and long labels 10.33 % (component D5: the leader name wraps inside the card) — all within the recorded limits |
| Page vs author screenshot (REPLICA state, 1280 × 720, screenshot resampled at 4.0021 px per canvas px, offset searched ±1 px in 0.25 px steps, threshold 40, placeholder art and own nav icons masked) | Overview 2.46 %, Trade 2.02 %, Production 2.78 % (offsets −3.14/−1.06, −1.14/−0.81, −0.89/−1.06 canvas px) |
| Frame vs page background raster (frame only, DPR 2 → 1×, emblem and nav icons masked) | Overview 0.23 %, Production 0.19 %, Trade 0.18 %, Tabular View 0.21 % |
| Navigator (4 pages), metric buttons (click + arrows, focus follows), Year dropdown by keyboard (ArrowDown, Enter, Esc), Region dropdown by mouse, trend tooltip (hover, End, Esc), KPI focus reveal, tap toggle | 17 checks PASS |
| Hostile host CSS (`div{padding}`, `button{…}`, `svg{width:100%}`, `*{box-sizing:content-box}` …), four pages | 0.0 % change on all four pages |
| Demo at 1440 / 1024 / 768 / 390 / 320 × reduced motion × four pages | 40 / 40 PASS: no horizontal overflow, no clipped visual, no page error, no running animation under reduced motion. An earlier run did not notice that the stacked layout lost the sizes of the KPI row and the tower (fixed in 830911d). The check now also looks for oversized icons and cut button labels; this result is the rerun on 7300f40 (2026-12-24) |
| Requests outside the local server / console errors | none / none |
| Forced colours | screenshot only (`page-forced-colors.png`) |

Residual page differences are text rasterisation (Power BI vs Chromium glyph positions of ~1 px, KPI values in the author's Jost build — KPI row N3), the fictional names and figures that differ from the screenshot (e.g. "Calvera" for the top producer), the Production KPI row in Segoe UI on the screenshot (N6), the mid-crossfade waffle (N7) and the trade insight / tower flag art. Evidence images are this repository's renders; heat maps are drawn on the adaptation; the author's screenshots and backgrounds are not re-published.

Node: `node --test components/tests/fidelity-peaches-dashboard.test.mjs`.

## NOT_RUN

Owner visual verdict; Firefox and Safari; screen readers; Power BI Desktop / Service rendering; tutorial overlays; page-vs-screenshot for Tabular View and Welcome (no author screenshot); Welcome in the recorded viewport sweep (probed during development only); the City page QA after the additive `dax_eval.py` changes (its FORMAT patterns use no `#` or `,`, so its non-scoped path is unchanged by inspection).

## Use

```html
<link rel="stylesheet" href="/components/fidelity/fonts/fonts.css">
<link rel="stylesheet" href="/components/fidelity/peaches-kpi-row/peaches-kpi-row.css">
<link rel="stylesheet" href="/components/fidelity/peaches-trade-tower/peaches-trade-tower.css">
<link rel="stylesheet" href="/components/fidelity/peaches-dashboard/peaches-dashboard.css">
<div id="report"></div>
<script type="module">
  import { mountPeachesDashboard } from '/components/fidelity/peaches-dashboard/peaches-dashboard.mjs';
  import { buildDataset } from '/components/fidelity/peaches-dashboard/fixtures.mjs';
  const view = mountPeachesDashboard(document.querySelector('#report'), { data: buildDataset(), page: 'Overview', year: 2024 }, {
    onChange: (state) => {},            // page, year, continent, country, metric, prodMetric, viewMode, tradeFlow
    onAction: (action, page) => {},     // 'page' | 'tutorial' | ...
  });
  // view.update({ page: 'Trade', tradeFlow: 'Import' }); view.destroy();
</script>
```

`renderPeachesPage(input)` returns the static HTML of one page (charts that read their size are drawn by `drawCharts(root, input)` after insertion). Bring your own `data` in the FAOSTAT shape; pass licensed media through `heroImageUrl`, `insightArt` and `countries[].flagUrl`.

**Do not** use it for a different report without re-deriving the layout (the geometry is the author's canvas), hot-link the author's photos, flags or map file, present the fictional fixtures as real figures, or label a deployment `SOURCE_FAITHFUL` / `ADOPTED` without the owner's verdict and project QA. Keep the MIT notice with any copy.

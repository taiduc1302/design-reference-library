# Usage docs (VF-09): handoff

Seven items have a full usage page with a tested input schema: `peaches-kpi-row`, `peaches-trade-tower`, `city-peak-card`, `city-yoy-pill`, `city-trend-sparkline`, `city-radar`, `city-notifications-panel`. The other source-based items are listed under `notStarted` in `components/fidelity/usage-manifest.json`. For those, use the item's `SOURCE.md`, the comment above its `render…` function and its fixtures; `catalog/library-index.json` names the default call.

To add one: write the entry in the manifest, the schema and the page, run `python scripts/build_usage_docs.py --sync-examples`, then `node --test components/tests/usage-docs.test.mjs`.

## Fixed on 2026-12-23

- KPI-1, TWR-1, CPK-1, CRD-2: an `idPrefix` with quotes, spaces or brackets reached the markup. Every port and kit now refuses it with a `TypeError` (`idStem` in `peaches-kpi-row.mjs`).
- KPI-3, first half: `//host/x.png` passed as a relative image path. It is now dropped.
- TCH-1 for the City dimension, peak and rank cards and the dashboard kit: a second tap did not close the explanation on a touch screen, because the tapped tile keeps `:hover`.

## Fixed on 2026-12-25

- KPI-3, second half: a bare relative path (`img/flag.png`) is now a relative path, as the header comment always said.
- KPI-3, a new case of the fault closed on 2026-12-23: `/\host/x.png` and a path with a tab or line break passed as relative paths, but a browser reads "\" as "/" and drops tabs and line breaks, so they name another host (`new URL('/\evil.example/x.png', base).host` is `evil.example`). `safeImageUrl` now drops any URL with a backslash or a control character. It is the one function behind the image URLs of every port and of the dashboard kit.
- KPI-4: `labels` and `aliases` values that are not strings are refused with their path (`labels.hero must be a string`); a `null` or `undefined` entry keeps the default text. An empty string is still the caller's choice.
- KPI-5: `renderPeachesKpiRow(input, null)` treats `null` as no options.
- KPI-2 is source behaviour, not a defect of the port: the measure prints "Growth of " and the absolute change in both explanations (`dax/Page-1---001---KPI-Row.dax`, lines 121 and 131). Recorded as observation N4 in the item's `SOURCE.md`; the wording is unchanged, so the port still matches the source when a value fell.

## Added on 2026-12-25: eight more usage pages (lane A)

`city-performance-insight`, `city-dimension-card`, `city-rank-card`, `city-ranking-cells`, `city-metric-image`, `peaches-test-donut`, `with-without-toggle` and `city-executive-summary` now have a usage page, a tested schema and a second example. Three of them do not follow the one-folder, one-schema pattern:

- `city-ranking-cells` has one schema per cell (`input.schema.json` for the gap, `input-yoy.schema.json`, `input-sparkline.schema.json`), because each cell reads a different part of the same object. The manifest lists the example page once per schema, so the page is opened three times by `qa_usage_examples.py`.
- `city-metric-image` (in `city-shared/`) and `city-executive-summary` (in `city-dashboard/`) share their folder with other items, so their files carry the item id: `USAGE.<id>.md`, `<id>.input.schema.json`, `usage-example.<id>.html`. `scripts/build_library_index.py` already looks for the first two names.
- `with-without-toggle` lives in `components/concepts/`; its manifest `folder` is `../concepts/with-without-toggle`.
- Two manifest switches are new in `components/tests/usage-docs.test.mjs`: `args` (the function takes positional arguments; the schema's members are passed in that order) and `nullable` (the function may answer `null`). Only `city-metric-image` uses them.

Repaired while writing them, each with a test that failed before:

- `city-dimension-card`, `city-rank-card`: `dimension: "constructor"` (or another inherited object key) passed the lookup and ended in a misleading error about the series or the city values. Now the usual `RangeError`.
- `city-ranking-cells` (`computeYoyModel`): a row city without any row had `PrevYear = -1`, which reached the text alternative ("from -1 to –").
- `with-without-toggle` (`normalizeInput`): `metrics: [null]` or a null split part threw the engine's "Cannot read properties of null (reading 'id')".
- `city-executive-summary` (`tileArt` in `city-dashboard.mjs`): `tileImages` had its own URL test that accepted `//host/x.png` and `/\host/x.png` and refused a bare relative path. It now uses `safeImageUrl` like every other port.

## Open defects

None of these stops normal use. Items marked "may be source behaviour" need a look at the source before a change.

- TCH-1 on the full pages (`city-dashboard.mjs`, `city-report.mjs`, `peaches-dashboard.mjs`) and in the Peaches KPI row and trade tower: the same second tap is not handled there. Read in the code, not measured. The explanation closes only with a further tap somewhere else.
- PPG-1 `peaches-dashboard` Overview at 390 and 320 px: in "Production 14y Trend" the value labels of neighbouring years overlap. Seen in `docs/evidence/vf-05-peaches/demo-overview-390.png`; no check measures it.
- CNP-1 `city-notifications-panel.mjs` (`renderNotificationsPanel`): missing texts print "undefined", a missing `badge`, `cards`, `body` or `footer` ends in the engine's own TypeError. The schema catches both.
- CNP-2 same file: the option `label` sets `aria-label`, which has no effect because `aria-labelledby` is always present.
- KPI-6 no range validation: negative tonnes/usd, fractional or zero years are accepted and printed ("-338%" share, "vs -1").
- TWR-2 `computeTowerModel`: `producers: 'Maren Isles'` (not an array) throws the raw `TypeError: (input.producers ?? []).map is not a function`; a missing `producers` is reported as `RangeError: producers must contain at least 4 countries with production > 0` while `exporters`/`importers` report `TypeError: … must be an array`. Expected: one consistent "producers must be an array".
- TWR-3 `computeTowerModel` rankRows in single-country mode: the selected country is always followed by ranks 1 and 2, so `selectedCountry: { name: <the leader> }` prints the leader twice ("1 Tidewater Union", "1 Tidewater Union", "2 Brightwater"). Expected: no duplicate (may be source behaviour; then an observation in SOURCE.md).
- TWR-4 `computeTowerModel`: `globalImportTonnes` is validated in the export flow (where it is unused) but `globalExportTonnes` is not validated in the import flow; both `exporters` and `importers` must be arrays in either flow. The JSDoc marks all of them as plainly required.
- TWR-5 `computeTowerModel`: an unknown `selectedCountry.name` (typo, or a name given in its alias form) is not an error: the tile shows "$0/year", "0K tonnes", "#– of N" and an empty rank cell. The JSDoc says the name "must be in the flow list or have zero trade".
- CPK-2 `computePeakCardModel`: `city` is validated as a non-empty string but never printed; it is only a visibility switch. `renderPeakCard({ dimension, series })` (no `city`) returns `''` without any error, so a caller who leaves out a field that looks optional gets an empty host. Expected: either render without a city or throw.
- CPK-3 `city-peak-card.mjs:27` (`SVG_OPEN`) hard-codes `stroke='#4A9B9B'` and `city-peak-card.css` `.cpk-action` hard-codes `rgba(74,155,155,0.12)`: overriding `--cpk-accent` recolours the Action rule, title and focus ring but not the icon or the tint (measured in Chromium: icon stroke unchanged).
- CPK-4 `computePeakCardModel`: `currentYear` defaults to the literal 2024; a series that ends in another year is silently judged on its 2024 value, and a series without that year on 0 (source notes N1/N2 in SOURCE.md). The panel title "10-Year Analysis" and "over the decade" are printed for any series length.
- CYP-1 `components/fidelity/city-yoy-pill/city-yoy-pill.mjs` (`yoyPillSvg`): no width guard; a change of six or more characters (`+12340.6`) overflows the fixed 90 px SVG and is clipped.
- CTS-1 `components/fidelity/city-trend-sparkline/city-trend-sparkline.mjs` (`computeSparklineModel`, `at()`): a year missing from one dimension counts as 0 without warning; a missing emissions year adds 100 to the sum (`series.emissions: []` lifts every score by 20 points). Source BLANK semantics, but nothing tells the caller.
- CTS-2 `sparklineLabel`: with the default `startYear` (2015) and data that starts later, the text alternative still says "Overall score 2015–2024" and the line starts part-way across.
- CTS-3 `sparklineSvg(input, null)` / `renderSparkline(input, null)`: `TypeError: Cannot read properties of null (reading 'animate')`.
- CRD-1 `components/fidelity/city-radar/city-radar.mjs` (`computeRadarModel`): `city` is not validated; `String(input.city)` puts "[object Object]: performance by dimension …" (or "5: …") into the accessible name. Expected: `requireText` like the other City components, or ignore non-strings.
- CRD-3 `city-radar.css` / markup: no custom property for any colour; all are SVG attributes. Axis labels just fit with Segoe UI (text spans x = 2 … 499 of 500 units, measured); a wider fallback font clips "Emissions" and "Livability" because `.crd-svg` has `overflow: hidden`.
- CRD-4 `city-radar.css` `.crd-box { height: 95%; overflow: hidden }`: in a host wider than tall the chart (as wide as the host) is cut top and bottom (800 × 300 host: a 780 px chart in a 285 px box). Nothing scales the chart to the smaller side.
- OPT-1 options passed as `null` end in the engine's destructuring `TypeError` in `renderDimensionCard`, `dimensionSparklineSvg`, `renderRankCard`, `renderTestDonut`, `donutSvg`, `renderGapCellImage`, `renderYoyCellImage`, `renderSparklineCellImage`, `sparklineCellSvg`, `renderSparklineCell`, `gapCellLabel`, `yoyCellLabel`, `sparklineCellLabel`, `renderWithWithoutToggle` and `renderExecutiveSummary` (each one was run). KPI-5 fixed this for the KPI row only. Expected: `null` is no options.
- CPI-1 `computePerformanceInsightModel([])`: an array is reported as `scores.livability must be a finite number`, not as `input must be an object`.
- CPI-2 `formatDax` (`city-shared.mjs`, through `formatFixed` in `peaches-kpi-row.mjs`): a value of 1e21 prints "1.000000001e+21%". No range check anywhere in the City components.
- CDC-1 `dimensionSparklineSvg` (`city-dimension-card.mjs`): the labels "2015", "2020" and "2024" are fixed, and "2024" is drawn under the last point. A series from 2018 to 2020 shows "2024" on top of "2020"; a single row shows "2024" under it (seen in Chromium). May be source behaviour (`LastX`).
- CDC-2 `computeDimensionCardModel`: a selected year outside 2015 to 2024 that has a row is accepted. Its value is the headline, the dot is placed outside the image (cx 95, cy -140 for 2026) and the text alternative still says "2026 marked". Expected: an error, or no "marked".
- CRK-1 `computeRankCardModel`: `year` is required and checked but used for nothing (it is only returned as `CurrentYear`). Like CPK-2.
- CRK-2 `renderRankCard`: a selected city without a value this year gives a card with a bare "#" and "N/A" (accessible name "Transit Rank #"). May be source behaviour (BLANK rank).
- CRK-3 `computeRankCardModel`: `current` and `previous` are not type-checked (a string or an array counts as "no value"), and a negative value this year turns the sign of the percentage (a fall from 72.8 to -5 prints "+1556.0%").
- CRK-4 `city-rank-card.css`: no width guard. At 120 px a three-digit rank breaks into "#" and "153" on two lines and the Rank Insights text is cut; at 100 px the percentage is cut (measured in Chromium at 184 px height).
- WTD-1 `donutSvg` (`peaches-test-donut.mjs`): `idPrefix` defaults to the fixed `wtd` and is escaped but not checked, so two drawings made with `donutSvg` share one title id. `renderTestDonut` is not affected.
- WTD-2 `computeDonutModel`: a value given as text is a `RangeError` where the other fields raise `TypeError`; `label: ""` is accepted and leaves a text alternative that starts with a space; two values of 1e308 (sum Infinity) draw three 1-unit arcs named "0%".
- CRC-1 `computeSparklineModel` (`city-ranking-cells.mjs`): a `selectedYear` outside 2015 to 2024 puts the dot outside the image (cx -127 for 1999) while the text alternative says "1999 marked, not down from 1998". Same fault as CDC-2.
- CRC-2 `city-ranking-cells.mjs` (`topBottom`, `normalize`): with six cities or fewer every pill is coloured (blue wins); for a year without any row every cell is blue and empty ("no value …, among the three largest gaps"); `benchmarks` given as an array or `null` is ignored without a word; the sparkline checks `year` although it does not use it.
- MIM-1 `selectMetricImage` (`city-shared/metric-image.mjs`): a partial `images` object returns `null` for the metrics it leaves out instead of their placeholder, although the JSDoc types it as `Partial<Record<…>>`.
- WWT-1 `normalizeInput` (`with-without-toggle.mjs`): a `labels` value that is not an object (a string, a number) is ignored and the defaults are used.
- EXS-1 `renderExecutiveSummary` / `computeExecutiveModel` (`city-dashboard.mjs`, `city-data.mjs`): no input validation. `null` input, missing `data`, `data.rows` or `data.cities`, or a null row end in engine errors ("Cannot read properties of undefined (reading 'rows')"). An unknown city, a year given as text, a year without rows and a `metricOrder` outside 0 to 4 render a page with empty cards (unknown city: "Gap -65.8"; `metricOrder: 9`: header "Livability Index", chart named "Metric"). Expected: errors that name the field, as in the single components.
- EXS-2 `renderPageHeader` (`city-page-html.mjs`, line 49): without a selected year the header prints the current calendar year (`new Date().getFullYear()`), so the page changes with the date and names a year the data may not hold. Source behaviour (`SELECTEDVALUE(Year, YEAR(TODAY()))`); needs a decision.
- EXS-3 `city-dashboard.mjs`: element ids are fixed (`cty-tiles-title`, `cty-clip`), so two pages in one document repeat them; `mountExecutiveSummary(null, …)` fails with "Cannot read properties of null (reading 'addEventListener')" instead of "target must be a DOM element"; the mount uses the global `document`, not `target.ownerDocument` (read in the code).

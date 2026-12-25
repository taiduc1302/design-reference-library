# Usage docs (VF-09): handoff

Seven items have a full usage page with a tested input schema: `peaches-kpi-row`, `peaches-trade-tower`, `city-peak-card`, `city-yoy-pill`, `city-trend-sparkline`, `city-radar`, `city-notifications-panel`. The other source-based items are listed under `notStarted` in `components/fidelity/usage-manifest.json`. For those, use the item's `SOURCE.md`, the comment above its `render…` function and its fixtures; `catalog/library-index.json` names the default call.

To add one: write the entry in the manifest, the schema and the page, run `python scripts/build_usage_docs.py --sync-examples`, then `node --test components/tests/usage-docs.test.mjs`.

Seven more have a page since 2026-12-25: the report pages (`peaches-report-pages` in `peaches-dashboard/USAGE.md`, `city-report-pages` in `city-dashboard/USAGE.city-report-pages.md`), the two tutorials (`city-tutorial`, `peaches-tutorial`) and the three design systems (`design-systems/USAGE.design-system-*.md`). `assisted-report` is still under `notStarted`.

## Pages, tutorials and design systems: what the format can describe

Manifest members added for items that are not one component with one JSON input. Each is checked by `components/tests/usage-docs.test.mjs`.

- `cssGroups` with the block `css-groups`: custom properties by group (`title`, `pattern`, `effect`, `override`) in place of `cssVars`, for a token file with dozens of properties. Every property of the stylesheets must match exactly one pattern.
- `classes` with the block `classes`: the class names and data attributes the stylesheets select on. A key that ends in `*` documents a family (`.pbi-shape--*`). Nothing may be missing or left over.
- `listings` with the block `listing <name>`: a table read from an exported constant (`module`, `from`, optional `each` and `where`, `columns` as `[heading, path, "code"?]`): the steps of a tutorial, the visuals of a page, the contrast pairs that fail.
- `inputs[].accepts`: demo fixtures that are too large to copy into a schema; the schema must accept them and they must render.
- `inputs[].returns: "json"`: the documented function returns data (the palette generator); its JSON text is checked.
- `examples[].module: false`: a stylesheet-only example. Several example files may share one schema (`input.index`).
- A doc in a folder that holds several items is named `USAGE.<item id>.md`, its schema `<item id>.input.schema.json`; `scripts/build_library_index.py` finds both.
- In prose, write a command with flags (`--id`) in a fenced block: the test reads `--name` outside code fences as a custom property.

## Fixed on 2026-12-23

- KPI-1, TWR-1, CPK-1, CRD-2: an `idPrefix` with quotes, spaces or brackets reached the markup. Every port and kit now refuses it with a `TypeError` (`idStem` in `peaches-kpi-row.mjs`).
- KPI-3, first half: `//host/x.png` passed as a relative image path. It is now dropped.
- TCH-1 for the City dimension, peak and rank cards and the dashboard kit: a second tap did not close the explanation on a touch screen, because the tapped tile keeps `:hover`.

## Fixed on 2026-12-25

- KPI-3, second half: a bare relative path (`img/flag.png`) is now a relative path, as the header comment always said.
- KPI-3, a new case of the fault closed on 2026-12-23: `/\host/x.png` and a path with a tab or line break passed as relative paths, but a browser reads "\" as "/" and drops tabs and line breaks, so they name another host (`new URL('/\evil.example/x.png', base).host` is `evil.example`). `safeImageUrl` now drops any URL with a backslash or a control character. It is the one function behind the image URLs of every port and of the dashboard kit.
- KPI-4: `labels` and `aliases` values that are not strings are refused with their path (`labels.hero must be a string`); a `null` or `undefined` entry keeps the default text. An empty string is still the caller's choice.
- KPI-5: `renderPeachesKpiRow(input, null)` treats `null` as no options.
- PBI-1 `generatePalette()` without an argument, with `null` or with a string failed inside the engine; it now throws `TypeError: input must be an object with primary, secondary and tertiary`.
- CTU-1 `city-tutorial`: a page or measure name that is a member of `Object.prototype` (`constructor`, `toString`) passed the lookup and ended in `Cannot read properties of undefined`; it is now an unknown page like any other. CTU-2: `renderTutorialStep(input, null)` and `renderTutorialCard(key, null)` read `null` as no options.
- PPG-6 Peaches Welcome page: `coverLinks[].icon` was inserted as markup (a `script` element or an `onload` attribute reached the page) and a link without an icon printed "undefined". An icon is now kept only when it is plain SVG shapes. PPG-7: `credit: null` is the default credit.
- CRP-1 `renderCityReport` without a state, or with a page other than Welcome and no `cities` and `rows` arrays, failed inside the engine; it now throws `TypeError: state must be an object` or `state.data must have cities and rows arrays`. `null` options are no options.
- KPI-2 is source behaviour, not a defect of the port: the measure prints "Growth of " and the absolute change in both explanations (`dax/Page-1---001---KPI-Row.dax`, lines 121 and 131). Recorded as observation N4 in the item's `SOURCE.md`; the wording is unchanged, so the port still matches the source when a value fell.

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
- PPG-2 `peaches-page-production.mjs` (`productionKpi`, CAGR card): a selection without production rows (an unknown `country`, a continent without countries, `production: []`) prints "CAGR Infinity—2025 0.% -Infinity-year growth". Expected: a blank or a dash (may be source behaviour for BLANK).
- PPG-3 `peaches-page-production.mjs` (`coverData`): with `production: []` the Welcome page prints "Infinity — -Infinity" as the year range.
- PPG-4 `peaches-page-trade.mjs` (`TRADE.compute` calls `computeTowerModel`): the Trade page throws `RangeError: producers must contain at least 4 countries with production > 0` (or `exporters … at least 3`) when the chosen year has too few rows, for example `year: 2030`, or a model with three countries. After mounting, the same error comes out of the click handler when the reader picks such a year. Expected: the page with an empty tower.
- PPG-5 `peaches-native.mjs` (year slicer): a model with countries but no production and no trade row fails on every page but Welcome with `TypeError: Cannot read properties of undefined (reading 'label')`.
- PPG-8 `peaches-native.mjs` (`frameSvg`): `credit: 'Harbourline'` (a string instead of an array) prints its first two letters as the two credit lines. Expected: a `TypeError` or one line.
- PPG-9 `peaches-data.mjs` (`FIRST_YEAR = 2010`, the measure's `_MinYear`): the trend chart starts in 2010 for any data; a model that starts later has an empty left part and "+0%" growth, earlier years are never shown. Source behaviour; no input changes it.
- CRP-2 `city-report.mjs` (`renderOverviewPage`): the 10 Year Overview page with a `city` that has no rows throws `RangeError: series has no year in the sparkline range` (from the history table's sparkline); every other page draws its frame without values.
- CRP-3 `city-page-html.mjs` (`renderPageHeader`): with `year: null` the Executive Summary, Performance and Ranking headers print the current calendar year ("Year: 2026") while the values are averages over all years. May be source behaviour (a default in the header measure); needs a look at `dax/12-titles-and-text/`.
- CRP-4 `city-data.mjs` (`PERIOD = { first: 2015, last: 2024 }`) and the Temporal measures: "Period: 2015-2024", "over 10 years" and "of 10 years above avg" are printed for any data (measured with rows from 2021 to 2027: "Best: 2027 … 7 of 10 years above avg"). Source behaviour; recorded here because nothing tells the caller.
- CRP-5 `city-report.mjs`: the rows are not validated. A score written as a string, a row for a city that is not listed and two rows for one city and year are accepted without a word; `mountCityReport` does not check `target`.
- CRP-6 `city-report.mjs` (`renderPanel`): the filter pane uses the fixed id `cty-fp-title`; two reports on one page with the pane open have the same id twice (read in the code, not measured).
- CRP-7 `city-report.mjs` (`renderWelcomePage`, option `coverArt`): the art is inserted as markup (`<script>x</script>` passes; measured in Node). It is an option for the page author, not data, but nothing says so in the code comment.
- WPT-1 `peaches-tutorial.mjs` (`renderTutorialGuide(input, null)`): `TypeError: Cannot destructure property 'idPrefix'`. Expected: `null` as no options, as in the KPI row.
- WPT-2 `peaches-tutorial.mjs` (`labels`): `labels: { close: null, contents: 5 }` gives `aria-label="null"` and `aria-label="5"`. Expected: the default for `null`, a `TypeError` for a non-string (as KPI-4).
- WPT-3 `peaches-tutorial.mjs` (`mountTutorialGuide`, the returned handle): the object literal defines `get open()` and then the method `open()`; the method wins, so `handle.open` is always a function and the state can only be read from `handle.element.hidden` or `onToggle`. Expected: a flag under another name (`isOpen`).
- PBI-2 `pbi-theme-engine.mjs` (`generatePalette`): a missing brand colour is reported as `not a hex colour: undefined`, without the name of the member.
- PBI-3 `pbi-theme-engine.mjs`: a grey, black or white `primary` has no hue; hue 0 with the fixed saturations of the source gives reddish neutrals (`#808080` gives `text_black` `#1a1414`). Source formula; a note in SOURCE.md would help.
- USG-1 `scripts/build_usage_docs.py` (`jsdoc_before`): the "Source comment" column of the api tables stops at the first colon, so a comment that starts "accessibility.md: change lightness only" is shown as "accessibility.md:". Changing the rule rewrites the api table of every usage page, so it was left for one pass after the join.
- ARP-1 `assisted-report.mjs` (`validateReport`, found while starting the usage page, which is not written yet): only part of the report is validated. A missing `fin.aging.values`, `fin.years`, `copy.hero`, `copy.kpis`, `copy.nav`, `copy.summary`, `copy.footer`, `copy.hero.cube`, `copy.closing.orbit` or a section's `chart` ends in the engine's own `TypeError: Cannot read properties of undefined`; an unknown `copy.kpis[].key` likewise; a missing plain text such as `copy.hero.eyebrow` or `copy.segments.headline` prints "undefined". Expected: the `assisted-report: <field> …` errors the function gives for the fields it does check. The input schema should be written against a completed `validateReport`.

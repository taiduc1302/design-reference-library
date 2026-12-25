# Usage docs (VF-09): handoff

Seven items have a full usage page with a tested input schema: `peaches-kpi-row`, `peaches-trade-tower`, `city-peak-card`, `city-yoy-pill`, `city-trend-sparkline`, `city-radar`, `city-notifications-panel`. The other source-based items are listed under `notStarted` in `components/fidelity/usage-manifest.json`. For those, use the item's `SOURCE.md`, the comment above its `render…` function and its fixtures; `catalog/library-index.json` names the default call.

To add one: write the entry in the manifest, the schema and the page, run `python scripts/build_usage_docs.py --sync-examples`, then `node --test components/tests/usage-docs.test.mjs`.

## Fixed on 2026-12-23

- KPI-1, TWR-1, CPK-1, CRD-2: an `idPrefix` with quotes, spaces or brackets reached the markup. Every port and kit now refuses it with a `TypeError` (`idStem` in `peaches-kpi-row.mjs`).
- KPI-3, first half: `//host/x.png` passed as a relative image path. It is now dropped.
- TCH-1 for the City dimension, peak and rank cards and the dashboard kit: a second tap did not close the explanation on a touch screen, because the tapped tile keeps `:hover`.

## Fixed on 2026-12-25

- KPI-3, second half: a bare relative path (`img/flag.png`) is now a relative path, as the header comment always said.
- KPI-3, a new case of the fault closed on 2026-12-23: `/\\host/x.png` and a path with a tab or line break passed as relative paths, but a browser reads "\\" as "/" and drops tabs and line breaks, so they name another host (`new URL('/\\evil.example/x.png', base).host` is `evil.example`). `safeImageUrl` now drops any URL with a backslash or a control character. It is the one function behind the image URLs of every port and of the dashboard kit.
- KPI-4: `labels` and `aliases` values that are not strings are refused with their path (`labels.hero must be a string`); a `null` or `undefined` entry keeps the default text. An empty string is still the caller's choice.
- KPI-5: `renderPeachesKpiRow(input, null)` treats `null` as no options.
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

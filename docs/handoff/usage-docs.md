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

### The list that stood under "Open defects" until 2026-12-25

Where the source does the same, the default output is unchanged and the caller is told instead: the `compute…Model` functions of the trade tower, the peak card and the trend sparkline now return `warnings`, a list of sentences that is empty for ordinary input and is never drawn.

- TCH-1: on the three full pages and in the Peaches KPI row and trade tower a second tap now closes the explanation. Measured in Chromium with touch before the repair: open after taps 1, 2 and 3 in all fourteen places tried; the tile that is closed gets `data-dismissed`, which switches `:hover` and `:focus` off for it. The five check scripts now tap three times.
- PPG-1: in a trend chart with less than 30 px from year to year a label that would touch another one or a PEAK / LOW call-out is left out (measured before: 12 overlapping value pairs at 390 px, and every pair of year labels at 320 px). At the report's own size every label is drawn as before.
- CNP-1: `renderNotificationsPanel` checks the view first; a missing part or a text that is not a string throws a `TypeError` that names it, and nothing prints "undefined".
- CNP-2: with the option `label` the section carries `aria-label` and no `aria-labelledby`, so the label is what is read.
- KPI-6: negative tonnes or dollars, a count that is not a whole number and a year that is not an integer from 1 up throw.
- TWR-2: `producers` that is missing or not an array throws `TypeError: producers must be an array`.
- TWR-3: source behaviour (the measure prints the selected country, then always ranks 1 and 2). The default is unchanged; `warnings` says when a country is printed twice, and the new input option `ranking: 'distinct'` avoids it.
- TWR-4: each flow needs only its own total and list; the other pair may be left out, and a value that is given there is checked.
- TWR-5: a selected country without trade is drawn with $0 as in the source; `warnings` names a selected country that is in none of the three lists, and the short form of a listed name (`USA`) throws.
- CPK-2: an input without the `city` member throws; `city: null` still renders nothing, as the source measure does.
- CPK-3: the icon stroke and the Action tint follow `--cpk-accent` (measured: both change with the property; default colours are the same).
- CPK-4: source behaviour (literal year 2024, literal "10-Year Analysis"). The card is unchanged; `warnings` names a series that ends in another year while `currentYear` is not given, a judged year without a row and a series that is not ten rows.
- CYP-1: a change of nine characters or more is squeezed to stay inside the pill; shorter texts keep the measure's markup. The defect as written was not confirmed: measured in Chromium, the image is scaled as a whole, `+12340.6` fitted, and only a text of about 13 characters was cut.
- CTS-1: source behaviour (a blank counts as 0). The image is unchanged; `warnings` names each series and year without a row. The earlier sentence "lifts every score by 20 points" was imprecise: a missing emissions year scores the full 100 for emissions, which is its real value divided by 5 too much.
- CTS-2: the text alternative names the first and last year that have data; the line still starts part-way across (source arithmetic), and `warnings` names the `startYear` to pass.
- CTS-3: `null` as options means no options.
- CRD-1: a `city` that is neither a string nor null throws; a blank string counts as no city.
- CRD-3: five custom properties (`--crd-accent`, `--crd-text`, `--crd-muted`, `--crd-grid`, `--crd-dot-ring`) with the source colours as fallbacks; `mountRadar` squeezes an axis label that is wider than its room, and `fitRadarLabels` does it for string output. String output that is never touched by script is still cut in a font wider than Segoe UI (measured: 12 px in Verdana).
- CRD-4: source behaviour (the wrapper is 95 % of the host's height around a chart as wide as the host). The default is unchanged; the new option `fit: 'contain'` scales the chart to the smaller side of the host (measured: a 300 px chart in an 800 × 300 host, nothing cut).

## Open defects

None of these stops normal use.

- FMT-1 `roundHalfAway` in `components/fidelity/peaches-kpi-row/peaches-kpi-row.mjs` (behind `formatFixed` and `formatDax` of every port): the correction it adds before rounding grows with the number and reaches half a unit at about 500 million scaled units, so `formatFixed(123456789, '0.0')` gives `123456789.1`. Found while testing CYP-1 with a very large change; figures of ordinary size are not affected. Not repaired: the function decides the rounding of every port.
- CTS-4 `computeSparklineModel`: an input without the `city` member returns an empty string without an error, as the peak card did before CPK-2. Read in the schema (`x-fallbacks`), not changed.
- CYP-2 `pillSvg` in `components/fidelity/city-yoy-pill/city-yoy-pill.mjs` (the function the chart kit uses): it has no width guard; `yoyPillSvg` has one since CYP-1.

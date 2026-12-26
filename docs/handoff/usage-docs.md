# Usage docs (VF-09): handoff

Every source-based item except `assisted-report` has a usage page with tested examples, and a tested input schema where it takes data (22 entries in `components/fidelity/usage-manifest.json`). For `assisted-report`, the one id left under `notStarted`, use its `SOURCE.md`, the comment above its `render…` function and its fixtures; `catalog/library-index.json` names the default call.

To add one: write the entry in the manifest, the schema and the page, run `python scripts/build_usage_docs.py --sync-examples`, then `node --test components/tests/usage-docs.test.mjs`.

Where several items share a folder the page carries the item id: `peaches-dashboard/USAGE.md` (`peaches-report-pages`), `city-dashboard/USAGE.city-report-pages.md`, `city-dashboard/USAGE.city-executive-summary.md`, `city-shared/USAGE.city-metric-image.md` and `design-systems/USAGE.design-system-*.md`.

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
- CRP-6: the filter pane, the frame, the art and the titles of a City page take the `idPrefix` too, so two City pages in one document share no id. The prefix is checked like every other one.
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
- TWR-5: a selected country without trade is drawn with $0 as in the source; `warnings` names a selected country that is in none of the three lists, and the short form of a listed name (`USA`) throws. The first version of this repair also refused a listed country whose name is the short form of another listed one (FAOSTAT has both "China" and "China, mainland"); a listed name is now always accepted.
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

### City items, second pass

Reproduced on the code before each repair. Where the source does the same (its DAX was read), the drawing is unchanged and the model's `warnings` say so.

- FMT-1, in part: above 10 million `roundHalfAway` rounds on the decimal digits JavaScript prints for the number, at any size, so `formatFixed(123456789, '0.0')` gives `123456789.0`; up to that limit nothing changed (1,680,008 values compared, halves included, none differs). The rest stays under "Open defects".
- CTS-4: `computeSparklineModel` without the `city` member throws; `city: null` still draws nothing.
- CPI-1: an array as input is `input must be an object` in the insight, dimension, rank, ranking and sparkline items and on the Executive Summary.
- CPI-2: a number of 1e21 or more prints in full, without an exponent. The source has no range check, so a score outside 0 to 100 is still drawn; `warnings` names it.
- CDC-1: source behaviour (three literal labels, "2024" at the last point). The default is unchanged; the new input `yearLabels: 'data'` names the last year and leaves out a label that would touch it, and `warnings` says when the two differ.
- CDC-2, CRC-1: source behaviour (the position of the dot has no bounds). The dot still lies outside the image; the text alternative no longer says "marked", and names the years that have data.
- CRK-1: `year` may be left out; when given it must be an integer.
- CRK-2: source behaviour (a BLANK rank). The card still shows a bare "#"; its accessible name is now "Transit Rank: no value".
- CRK-3: `current` and `previous` must be objects or null. The sign of the percentage is the source's arithmetic and stays; `warnings` names a value below zero.
- CRK-4: the "#" and the number stay on one line, the rank gets smaller below 130 px, and the insights scroll below 146 px. Measured in Chromium from 180 to 100 px: nothing is cut, and from 146 px up nothing changed.
- CRC-2: source behaviour (`TOPN` twice, blue first). The colours are unchanged; `warnings` names six cities or fewer, a year without values and benchmarks without the year, an empty cell is no longer called "among the three largest", `benchmarks` must be an object by year or null, and the sparkline ignores `year`.
- MIM-1: a metric left out of `images` keeps its placeholder; `null` means no picture.
- EXS-1, CRP-5: `renderExecutiveSummary`, `computeExecutiveModel` and `renderCityReport` check the data and the filters and name the wrong field. The Executive Summary refuses a city that is not listed and a year without a row; the report draws an empty frame for them, as documented. Unlisted cities in the rows, double rows and odd scores are drawn as before and named by `warnings` and the new `computeReportWarnings(state)`. `mountCityReport` checks `target`.
- EXS-2, CRP-3: source behaviour (`SELECTEDVALUE(Year, YEAR(TODAY()))` in the header measures). The default is unchanged; the new input `allYearsLabel` prints a text in place of today's year.
- EXS-3: `mountExecutiveSummary` names a wrong target, uses the target's own document, and the second and later City pages get their own ids.
- CRP-2: the 10 Year Overview draws its frame for a city without rows; the sparkline cells stay empty.
- CRP-4: source behaviour (literals of the measures). The texts are unchanged; `warnings` says when the data does not run from 2015 to 2024.
- CRP-7: `coverArt` is documented as trusted markup in the code and on the usage page, and must be a string. It is still inserted as it is.
- OPT-1, the City functions: `null` options are no options, in the exported page functions of the report, the radar, the peak card and the notification panels too.
- Two findings of a later reading: a tile image whose address holds a space, a quote, "<" or ">" is shown (escaped) instead of dropped, and the schemas refuse a text that is a lone byte order mark in every engine, as the code does.

After an independent reading of these repairs:

- CRK-4: with reduced motion Tab did not reach the scrolling insights of a narrow card and the focus was lost; it now works as with motion.
- TWR-5: a selected country that is listed under exactly the given name is accepted, also when another listed name shortens to it ("China" beside "China, mainland").
- CRC-1: a year without a row is never called "marked"; the dot can lie inside the image, off the line.
- EXS-1: `tileImages` that is not an object throws. The peak card names an inherited object key (`constructor`) as an unknown dimension.
- The dashboard kit's `cityExecutiveShell` prints `allYearsLabel`. It checks its input like `renderExecutiveSummary`, so an unlisted city or a year without a row throws there too; before 2026-12-25 it drew a page with empty cards.
### Second pass on 2026-12-25: Peaches pages, tutorial, test donut, theme engine, toggle

- PPG-2: a selection without production rows in the chosen year prints "–" and "no production rows" in the CAGR card (it printed "Infinity", or 100 % down for a country that has earlier rows only). The same repair was needed in the CAGR of the Trade page's map header, also for a period of 0 years. What the source would print there ("0.%" and "-2010-year growth", or "-year growth" without any row) was read from the DAX, not run; see deviation D17 of the pages' `SOURCE.md`.
- PPG-3: with no production rows the Welcome page prints the bare dash that the source measure prints.
- PPG-4: the Trade page is drawn with a tower of the rows there are; the trade tower has the new input option `sparse` for it and still throws without it. When nobody trades in the chosen year the insight card says so instead of naming a leading region.
- PPG-5: a model without any row shows 2024, the end of the source's Year table, or the `year` that is given. The two slicers now name a year or a country that is not in their list; before, they showed the first entry while the page was filtered by the other value.
- PPG-8: a `credit` that is not an array of strings throws `TypeError: credit must be an array of strings`.
- PPG-9: source behaviour (`_MinYear = 2010` in the trend chart, `_StartYear = 2010` in the map header), unchanged by default; the new input `firstYear` moves the start.
- For all of these `computePage(input)` returns `warnings`: an unknown country or continent, a year, a table or a selection without rows, data that do not start in `firstYear`, a trend chart of one year, and a Trade insight card whose fixed sentences name a rank or countries that do not exist (source behaviour, observation N10). The list is empty for the demo fixtures and is never drawn.
- An arrow key on a trend chart without points (the chosen year is not after the first one, or nothing is selected) failed inside the engine; it now does nothing. The empty box is source behaviour (N11).
- A `year`, `firstYear` or row year that is not a whole number from 1 to 9999, and a row that is not an object, throw with their path on every page. Before, 2019.5 failed on the Overview page only and a `null` row inside the engine.
- WPT-1: `renderTutorialGuide(input, null)`, `renderHowToReadButton(null)` and `mountTutorialGuide(host, input, null)` read `null` as no options.
- WPT-2: a `null` accessible name of the tutorial guide is the default; a name that is empty or not a string throws and names the entry, before the mount changes the page.
- WPT-3: the handle of `mountTutorialGuide` has the flag `isOpen`; `open` is only the method. The demo page read `guide.open` as a flag, so it opened the guide on every change of page; it now keeps the state.
- WTD-1: `donutSvg` without an `idPrefix` numbers its title id (`wtd-1`, `wtd-2`, …) like `renderTestDonut`, and an `idPrefix` is checked.
- WTD-2: a segment value that is not a finite number is a `TypeError`, values whose sum overflows are refused, and an empty caption no longer leaves a space at the start of the text alternative.
- The schemas of the tutorial guide and of the toggle refused `null` in optional members that the code reads as left out (`variant`, `badge`, `tip`, …; `labels`, `metrics`, `initialState`). They accept it now, and the usage pages say so.
- WWT-1: a `labels` value of the toggle that is not an object throws `TypeError: labels must be an object`.
- OPT-1 for `renderTestDonut`, `donutSvg` and `renderWithWithoutToggle` (and the trade tower and the Peaches pages with `mountPeachesDashboard`, which had the same fault): `null` is no options. The City functions of the list are still open.
- PBI-2: a missing or wrong brand colour is named: `primary must be a hex colour such as #c96a3a, got undefined`.
- PBI-3: source formula (the neutrals take the primary's hue with fixed saturations; the source does not mention greys), palette unchanged. `generatePalette(...).meta.warnings` reports a primary without a hue; recorded as N-pbi-13 in `design-systems/SOURCE.md`.
- Trade tower: two listed countries with one short form ("China" and "China, mainland") are still printed as two rows named "China", as in the source; `warnings` now names them (observation N5 of the tower's `SOURCE.md`).
- Trade tower, KPI row and report pages: a country named like a member of `Object.prototype` (`constructor`) printed the source text of a function, or stopped the Overview page. Every name is now looked up among the own entries of the short-name tables.
- USG-1: the "Source comment" column of the api tables shows the whole first sentence of a comment; it stopped at the first colon. The usage pages were rebuilt with the new rule.

## Added on 2026-12-25: usage pages for components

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

None of these stops normal use.

- FMT-1, what is left: up to 10 million `roundHalfAway` (`peaches-kpi-row.mjs`) keeps its old arithmetic, value for value, because it decides the rounding of every port. The fault begins below that limit (measured against the decimal digits, 200,000 numbers per range): a number that already has the printed decimals comes out one last digit too high from 5 million with two decimals (`5523611.76` becomes `5523611.77`) and from 500,000 with three; a number that lies below a half by less than a billionth of its own size is rounded up (`123456.7849` to two decimals gives `123456.79`; in random numbers the first case with two decimals was near 30,000). The ports themselves were measured to pass numbers up to about 1,300, so no drawing is affected. Rounding on the digits everywhere would repair it and change such results; that needs a decision. `peaches-dashboard/peaches-data.mjs` (line 39) and `components/kit/charts/peaches.mjs` (line 191) hold copies of the old correction, and `formatDax` in `city-dashboard/city-data.mjs` has its own and prints an exponent from 1e21.
- CYP-2 `pillSvg` in `components/fidelity/city-yoy-pill/city-yoy-pill.mjs` (the function the chart kit uses): it has no width guard; `yoyPillSvg` has one since CYP-1.
- OPT-1 options passed as `null` end in the engine's destructuring `TypeError` in `renderTestDonut`, `donutSvg` and `renderWithWithoutToggle`. The City functions on the first list were repaired on 2026-12-25. Expected: `null` is no options.
- WTD-1 `donutSvg` (`peaches-test-donut.mjs`): `idPrefix` defaults to the fixed `wtd` and is escaped but not checked, so two drawings made with `donutSvg` share one title id. `renderTestDonut` is not affected.
- WTD-2 `computeDonutModel`: a value given as text is a `RangeError` where the other fields raise `TypeError`; `label: ""` is accepted and leaves a text alternative that starts with a space; two values of 1e308 (sum Infinity) draw three 1-unit arcs named "0%".
- WWT-1 `normalizeInput` (`with-without-toggle.mjs`): a `labels` value that is not an object (a string, a number) is ignored and the defaults are used.
- PPG-2 `peaches-page-production.mjs` (`productionKpi`, CAGR card): a selection without production rows (an unknown `country`, a continent without countries, `production: []`) prints "CAGR Infinity—2025 0.% -Infinity-year growth". Expected: a blank or a dash (may be source behaviour for BLANK).
- PPG-3 `peaches-page-production.mjs` (`coverData`): with `production: []` the Welcome page prints "Infinity — -Infinity" as the year range.
- PPG-4 `peaches-page-trade.mjs` (`TRADE.compute` calls `computeTowerModel`): the Trade page throws `RangeError: producers must contain at least 4 countries with production > 0` (or `exporters … at least 3`) when the chosen year has too few rows, for example `year: 2030`, or a model with three countries. After mounting, the same error comes out of the click handler when the reader picks such a year. Expected: the page with an empty tower.
- PPG-5 `peaches-native.mjs` (year slicer): a model with countries but no production and no trade row fails on every page but Welcome with `TypeError: Cannot read properties of undefined (reading 'label')`.
- PPG-8 `peaches-native.mjs` (`frameSvg`): `credit: 'Harbourline'` (a string instead of an array) prints its first two letters as the two credit lines. Expected: a `TypeError` or one line.
- PPG-9 `peaches-data.mjs` (`FIRST_YEAR = 2010`, the measure's `_MinYear`): the trend chart starts in 2010 for any data; a model that starts later has an empty left part and "+0%" growth, earlier years are never shown. Source behaviour; no input changes it.
- WPT-1 `peaches-tutorial.mjs` (`renderTutorialGuide(input, null)`): `TypeError: Cannot destructure property 'idPrefix'`. Expected: `null` as no options, as in the KPI row.
- WPT-2 `peaches-tutorial.mjs` (`labels`): `labels: { close: null, contents: 5 }` gives `aria-label="null"` and `aria-label="5"`. Expected: the default for `null`, a `TypeError` for a non-string (as KPI-4).
- WPT-3 `peaches-tutorial.mjs` (`mountTutorialGuide`, the returned handle): the object literal defines `get open()` and then the method `open()`; the method wins, so `handle.open` is always a function and the state can only be read from `handle.element.hidden` or `onToggle`. Expected: a flag under another name (`isOpen`).
- PBI-2 `pbi-theme-engine.mjs` (`generatePalette`): a missing brand colour is reported as `not a hex colour: undefined`, without the name of the member.
- PBI-3 `pbi-theme-engine.mjs`: a grey, black or white `primary` has no hue; hue 0 with the fixed saturations of the source gives reddish neutrals (`#808080` gives `text_black` `#1a1414`). Source formula; a note in SOURCE.md would help.
- USG-1 `scripts/build_usage_docs.py` (`jsdoc_before`): the "Source comment" column of the api tables stops at the first colon, so a comment that starts "accessibility.md: change lightness only" is shown as "accessibility.md:". Changing the rule rewrites the api table of every usage page, so it was left for one pass after the join.
- PPG-10 `peaches-dashboard.mjs` / `peaches-dashboard.css` (`.wopd__canvas`, `transform: scale(var(--wopd-k))`): when a report page is mounted after its web fonts are already loaded, headless Chromium paints the SVG text of the page frame (title, sidebar and slicer labels) at its unscaled position while the shapes are scaled, so at 1440 px the labels sit beside their icons. Measured on the Trade page: the first pixel of the title is at x = 273 instead of 308, while `getBoundingClientRect` still reports the right place. Mounted while the fonts are still loading (as the demo page does) it is drawn correctly. The same before the repairs of 2026-12-25; the cause was not looked for, and other browsers were not tried.
- FMT-1 `roundHalfAway` in `components/fidelity/peaches-kpi-row/peaches-kpi-row.mjs` (behind `formatFixed` and `formatDax` of every port): the correction it adds before rounding grows with the number and reaches half a unit at about 500 million scaled units, so `formatFixed(123456789, '0.0')` gives `123456789.1`. Found while testing CYP-1 with a very large change; figures of ordinary size are not affected. Not repaired: the function decides the rounding of every port.
- CTS-4 `computeSparklineModel`: an input without the `city` member returns an empty string without an error, as the peak card did before CPK-2. Read in the schema (`x-fallbacks`), not changed.
- CYP-2 `pillSvg` in `components/fidelity/city-yoy-pill/city-yoy-pill.mjs` (the function the chart kit uses): it has no width guard; `yoyPillSvg` has one since CYP-1.
- OPT-1 options passed as `null` end in the engine's destructuring `TypeError` in `renderDimensionCard`, `dimensionSparklineSvg`, `renderRankCard`, `renderGapCellImage`, `renderYoyCellImage`, `renderSparklineCellImage`, `sparklineCellSvg`, `renderSparklineCell`, `gapCellLabel`, `yoyCellLabel`, `sparklineCellLabel` and `renderExecutiveSummary` (each one was run). KPI-5 fixed this for the KPI row; `renderTestDonut`, `donutSvg` and `renderWithWithoutToggle` were repaired in the second pass of 2026-12-25. Expected: `null` is no options.
- CPI-1 `computePerformanceInsightModel([])`: an array is reported as `scores.livability must be a finite number`, not as `input must be an object`.
- CPI-2 `formatDax` (`city-shared.mjs`, through `formatFixed` in `peaches-kpi-row.mjs`): a value of 1e21 prints "1.000000001e+21%". No range check anywhere in the City components.
- CDC-1 `dimensionSparklineSvg` (`city-dimension-card.mjs`): the labels "2015", "2020" and "2024" are fixed, and "2024" is drawn under the last point. A series from 2018 to 2020 shows "2024" on top of "2020"; a single row shows "2024" under it (seen in Chromium). May be source behaviour (`LastX`).
- CDC-2 `computeDimensionCardModel`: a selected year outside 2015 to 2024 that has a row is accepted. Its value is the headline, the dot is placed outside the image (cx 95, cy -140 for 2026) and the text alternative still says "2026 marked". Expected: an error, or no "marked".
- CRK-1 `computeRankCardModel`: `year` is required and checked but used for nothing (it is only returned as `CurrentYear`). Like CPK-2.
- CRK-2 `renderRankCard`: a selected city without a value this year gives a card with a bare "#" and "N/A" (accessible name "Transit Rank #"). May be source behaviour (BLANK rank).
- CRK-3 `computeRankCardModel`: `current` and `previous` are not type-checked (a string or an array counts as "no value"), and a negative value this year turns the sign of the percentage (a fall from 72.8 to -5 prints "+1556.0%").
- CRK-4 `city-rank-card.css`: no width guard. At 120 px a three-digit rank breaks into "#" and "153" on two lines and the Rank Insights text is cut; at 100 px the percentage is cut (measured in Chromium at 184 px height).
- CRC-1 `computeSparklineModel` (`city-ranking-cells.mjs`): a `selectedYear` outside 2015 to 2024 puts the dot outside the image (cx -127 for 1999) while the text alternative says "1999 marked, not down from 1998". Same fault as CDC-2.
- CRC-2 `city-ranking-cells.mjs` (`topBottom`, `normalize`): with six cities or fewer every pill is coloured (blue wins); for a year without any row every cell is blue and empty ("no value …, among the three largest gaps"); `benchmarks` given as an array or `null` is ignored without a word; the sparkline checks `year` although it does not use it.
- MIM-1 `selectMetricImage` (`city-shared/metric-image.mjs`): a partial `images` object returns `null` for the metrics it leaves out instead of their placeholder, although the JSDoc types it as `Partial<Record<…>>`.
- EXS-1 `renderExecutiveSummary` / `computeExecutiveModel` (`city-dashboard.mjs`, `city-data.mjs`): no input validation. `null` input, missing `data`, `data.rows` or `data.cities`, or a null row end in engine errors ("Cannot read properties of undefined (reading 'rows')"). An unknown city, a year given as text, a year without rows and a `metricOrder` outside 0 to 4 render a page with empty cards (unknown city: "Gap -65.8"; `metricOrder: 9`: header "Livability Index", chart named "Metric"). Expected: errors that name the field, as in the single components.
- EXS-2 `renderPageHeader` (`city-page-html.mjs`, line 49): without a selected year the header prints the current calendar year (`new Date().getFullYear()`), so the page changes with the date and names a year the data may not hold. Source behaviour (`SELECTEDVALUE(Year, YEAR(TODAY()))`); needs a decision.
- EXS-3 `city-dashboard.mjs`: `mountExecutiveSummary` takes `idPrefix` since 2026-12-25 but does not choose one for a second mount, so two pages in one document repeat the fixed ids (`cty-tiles-title`, `cty-clip`) unless the caller passes it; `mountExecutiveSummary(null, …)` fails with "Cannot read properties of null (reading 'addEventListener')" instead of "target must be a DOM element"; the mount uses the global `document`, not `target.ownerDocument` (read in the code).
- CRP-2 `city-report.mjs` (`renderOverviewPage`): the 10 Year Overview page with a `city` that has no rows throws `RangeError: series has no year in the sparkline range` (from the history table's sparkline); every other page draws its frame without values.
- CRP-3 `city-page-html.mjs` (`renderPageHeader`): with `year: null` the Executive Summary, Performance and Ranking headers print the current calendar year ("Year: 2026") while the values are averages over all years. May be source behaviour (a default in the header measure); needs a look at `dax/12-titles-and-text/`.
- CRP-4 `city-data.mjs` (`PERIOD = { first: 2015, last: 2024 }`) and the Temporal measures: "Period: 2015-2024", "over 10 years" and "of 10 years above avg" are printed for any data (measured with rows from 2021 to 2027: "Best: 2027 … 7 of 10 years above avg"). Source behaviour; recorded here because nothing tells the caller.
- CRP-5 `city-report.mjs`: the rows are not validated. A score written as a string, a row for a city that is not listed and two rows for one city and year are accepted without a word; `mountCityReport` does not check `target`.
- CRP-7 `city-report.mjs` (`renderWelcomePage`, option `coverArt`): the art is inserted as markup (`<script>x</script>` passes; measured in Node). It is an option for the page author, not data, but nothing says so in the code comment.
- ARP-1 `assisted-report.mjs` (`validateReport`, found while starting the usage page, which is not written yet): only part of the report is validated. A missing `fin.aging.values`, `fin.years`, `copy.hero`, `copy.kpis`, `copy.nav`, `copy.summary`, `copy.footer`, `copy.hero.cube`, `copy.closing.orbit` or a section's `chart` ends in the engine's own `TypeError: Cannot read properties of undefined`; an unknown `copy.kpis[].key` likewise; a missing plain text such as `copy.hero.eyebrow` or `copy.segments.headline` prints "undefined". Expected: the `assisted-report: <field> …` errors the function gives for the fields it does check. The input schema should be written against a completed `validateReport`.

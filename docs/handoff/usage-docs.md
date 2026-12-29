# Usage docs (VF-09): handoff

Every source-based item has a usage page with tested examples, and a tested input schema where it takes data (23 entries in `components/fidelity/usage-manifest.json`; `notStarted` is empty).

To add one: write the entry in the manifest, the schema and the page, run `python scripts/build_usage_docs.py --sync-examples`, then `node --test components/tests/usage-docs.test.mjs`.

Where several items share a folder the page carries the item id: `peaches-dashboard/USAGE.md` (`peaches-report-pages`), `city-dashboard/USAGE.city-report-pages.md`, `city-dashboard/USAGE.city-executive-summary.md`, `city-shared/USAGE.city-metric-image.md` and `design-systems/USAGE.design-system-*.md`.

## Pages, tutorials and design systems: what the format can describe

Manifest members added for items that are not one component with one JSON input. Each is checked by `components/tests/usage-docs.test.mjs`.

- `cssGroups` with the block `css-groups`: custom properties by group (`title`, `pattern`, `effect`, `override`) in place of `cssVars`, for a token file with dozens of properties. Every property of the stylesheets must match exactly one pattern.
- `classes` with the block `classes`: the class names and data attributes the stylesheets select on. A key that ends in `*` documents a family (`.pbi-shape--*`). Nothing may be missing or left over.
- `listings` with the block `listing <name>`: a table read from an exported constant (`module`, `from`, optional `each` and `where`, `columns` as `[heading, path, "code"?]`): the steps of a tutorial, the visuals of a page, the contrast pairs that fail.
- `inputs[].accepts`: demo fixtures that are too large to copy into a schema; the schema must accept them and they must render.
- `inputs[].tryMembers`: every member of the second example (first item of each list) is removed and replaced by ten wrong values, and schema and code must agree each time. `rules` lists, as patterns of the error message, the rules a schema cannot say (two members that depend on each other); a rule that never fires fails the test. For an input with far more members than anyone lists by hand.
- `x-throws[].group` in a schema: entries with the same group become one row of the table ("… and 23 more of this kind"). They must all be missing members with the same reason and the same message apart from the path; each is still tested on its own.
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
- PPG-11 (2026-12-28): the changes below the years of the same chart were not covered by PPG-1. At 320 to 430 px one lay on the sign of the next, so "-2.8%" read as 2.8 %, in every metric of the example data. The source's own script does the same when it is run that narrow. A change that would touch another one now stands one line lower (deviation D19). The browser check of PPG-1 could not have seen it: its page was 1280 px wide whatever the window was. It opens the demo page now, looks at the changes too, and fails 16 times out of 16 on the state before.
- PPG-12 (2026-12-28): found while PPG-11 was looked for on the other pages, both in the stacked layout, which is this port's own (the report is a fixed canvas). On the Welcome page at 320 to 430 px the badge lay on the figures ("27.9M", "1.6M"); the words and the figures stand one below the other now. In the table of yields (Production) the column of the country names had no width at all; the table scrolls sideways now, as the Tabular View does. The browser check looks at both at four widths and fails 8 times out of 8 on the state before.
- PPG-13 (2026-12-29): on the Production page below 1000 px, this port's own stacked layout again, a country name of about 40 letters was cut at the top of the dot charts, because the slides lay in a card of fixed height. The card grows now; with short names it looks the same to the pixel at six widths from 320 to 998 px. The browser check asks for the name and its explanation at four widths.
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

- FMT-1: numbers are rounded by one rule everywhere, `components/fidelity/peaches-kpi-row/rounding.mjs`: half away from zero on the decimal digits JavaScript prints, and a half lost to an error of the computation (`0.285 * 100`) is still a half. Before, six places had a rule of their own: `5523611.76` printed as `5523611.77` in the KPI row, `98765432.125` as `98765432.22` on the Peaches pages, `2.675` as `2.67` in the dashboard table beside a chart that said `2.68`, and a share of 0.285 as 28 % in the progress ring. Compared with integer arithmetic: 272,000 numbers of up to fifteen digits, none wrong (6,511 with the old rule); 300,000 computed halves, none missed. Recorded over all Node tests, the ports asked for about 166,000 roundings and none of them changed, so no drawing beside its source moves. The `toFixed` calls left in the ports are the authors' own scripts. Decided by the owner on 2026-12-26. Cases: `rounding.test.mjs`.
- PPG-10, and the same in both City pages: in a canvas that is scaled (any width but 1280 px) Chromium drew the SVG text of the page frame and of the chart axes at the size and place it had before the scale was set. On the Peaches pages this needed fonts that were loaded already; on the City pages, whose typeface comes with the system, it was the normal case: at 1920 px the name in the logo lay on its towers and the years and scores of the axes stood beside their lines. `getBoundingClientRect` showed nothing of it. The text of a scaled canvas is now drawn with `text-rendering: geometricPrecision` (`data-scaled` on the root); at 1280 px, where the pages are compared with their sources, nothing changed. Check: `qa_after_mount.py --only scale` (0 of 6 before, 6 of 6 after).
- ARP-2: `reducedMotion: true` stops the animations of `assisted-report.css` too (class `ar-still` on the root). Check: `qa_after_mount.py --only report`.
- CYP-2: `pillSvg` fits a long text into the pill like `yoyPillSvg`, by the same function (`pillTextFit`).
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
- ARP-1 `assisted-report`: `validateReport` checks every member the page reads and names its path (319 members of the author's report, each missing and with fifteen wrong values; before, more than 1,700 of these inputs were drawn, some with "undefined", or ended in an engine error). Schema and code agree on 4,832 changed inputs apart from five rules about two members. Found with the second report and repaired: one to three tiles or segment cards left holes in the row, a cube with fewer than four sides and a ring with fewer than six were turned as if complete, "FY25" was printed for any year, an eight-quarter axis had two labels, a negative total was drawn outside the plot, a spoken topic started the wrong chapter, and without JavaScript most texts were invisible. The author's report is drawn as before.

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

None of these stops normal use. ARP-3 to ARP-6 are closed by an option and open without it: the port stays a copy of the author's page, so the default repeats the source. Checks: `components/tests/fidelity-assisted-report-options.test.mjs` and `qa_after_mount.py --only repairs`, which also hold the default to what it was.

- ARP-3 `motion.mjs` (custom pointer): before the first mouse movement, and always under reduced motion, the dot and the ring stand in the top left corner of the page. Source behaviour (`assets/motion.js`); a repair changes the author's first frame. Closed by `repairSource: true`: both are hidden until the pointer moves, begin where it is, and never show under reduced motion.
- ARP-4 `assisted-report.css` (`.ar-hero-display`, `.ar-closing h2`): the headline is painted with a gradient clipped to a box of line height 1, so the tails of g, j, p, q and y in its last line are cut. Accents on capitals in the first line are cut the same way, and by 1 to 4 px the words of the section headlines (`.ar-gl-word`). At the sides the box is as wide as the word, so the hook of a j at the start of a line (of any word in a section headline) and the ends of a wide accent (Î) are cut too. Source behaviour. Room for them in the stylesheet moved the author's page (measured: one colour level in the closing area at 1440 px, one footer line redrawn at 320 px), so the default is unchanged. Closed by `repairSource: true` for all three, on all four sides: the room is 0.12em at the sides, the largest overhang measured (Instrument Sans 0.09em, Inter, Segoe UI, Arial, Times New Roman up to 0.08em, Georgia 0.12em).
- ARP-5 `assisted-report.css` (`.ar-divider-word`): the large section words do not wrap; "Services" is 298 px wide in a column of 280 px at 320 px (no sideways scrolling: the page clips it). Closed by `repairSource: true`: a word wider than its column is set smaller, on one line, at the mount and after a change of the window. A page that is only rendered as a string is not fitted.
- ARP-6 `charts.mjs`, `assisted-report.mjs`: "$", "B", "M", "YoY", "margin" and the English text alternatives are fixed, and speech is always `en-US`. Source wording. Closed by the option `labels` (`labels.mjs`). It does not change the number format, the marks between parts or the English topic words of a spoken answer; the usage page lists this under "Not covered by `labels`".
- ARP-7 `assisted-report.css`: in forced colours with a mouse no pointer is visible, because the page sets `cursor: none` and hides the dot. An addition of this port (D15), not the source. Found while closing ARP-3; `repairSource: true` keeps the system pointer, the default is unchanged.


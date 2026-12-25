# City Overall Trend Sparkline — source adaptation (VF-04)

**Fidelity status:** `SOURCE_ADAPTATION_PENDING` (awaiting owner review) · **QA status:** `VISUALLY_CHECKED` (isolated Chromium, evidence below) · **Not** `SOURCE_FAITHFUL`, **not** `ADOPTED`.

## Source

| | |
|---|---|
| Work | *City Sustainability Scorecard* by Gus Bavia — page “10 Year Overview”, last column of the “Historical Performance Data” table |
| Repository / pin | [gusbavia/city-sustainability-scorecard](https://github.com/gusbavia/city-sustainability-scorecard) @ `87020be37c73b8b5e34c91407919987e55e75780` |
| Files | `dax/06-html-visuals/Page-4---Overall-Trend-Sparkline.dax`; fragment `html-components/Page-4---Overall-Trend-Sparkline.html` |
| Licence | MIT, Copyright (c) 2026 Gus Bavia — [`../city-shared/LICENSE-city-sustainability-scorecard.txt`](../city-shared/LICENSE-city-sustainability-scorecard.txt) |
| Reference size | viewBox 84 × 28; shown at 76 × 22 (table `grid.imageWidth/imageHeight`, `14000_Historical Performance Data`) |
| External assets | None |
| Original preview | None (page not among the author's screenshots; NOT_RUN) |

## What was ported

`computeSparklineModel` mirrors the VARs: the years 2015…row year, overall score `(L + A + T + (100 − E) + G) / 5`, `@X = 5 + INT(74 · DIVIDE(year − 2015, CurrentYear − 2015))` (the single 2015 point sits at x = 5 because DIVIDE by zero is BLANK), `@Y = 4 + INT(16 · DIVIDE(score − min, SafeRange))` with `SafeRange = 1` for a flat series, `Points` in year order, `LastX`, the low bullet at the **earliest** year with the minimum and the peak bullet at the **latest** year with the maximum, bullets only after 2015, and `GradID`. `sparklineSvg` emits `SVG_Raw` element for element (gradient `#0066CC` → transparent at 18 %, `#B8B8B8` 0.9 px line drawn by `stroke-dashoffset` 500 → 0 in 1.2 s, bullets `#C75B5B` / `#0066CC` r = 3 with 1.5 px white stroke fading in after 1 s).

## Deviations (reviewer acceptance pending)

| ID | Material | Change | Why |
|---|---|---|---|
| D1 | No | The data URI is fully percent-encoded (the source encodes only `#` as `%23`) | Safe for any caller text; the decoded SVG is identical |
| D2 | No | `GradID` also drops characters other than letters, digits, `_` and `.` (the source drops spaces and hyphens) | A city name must not break the XML id or `url(#…)`; ids are local to each image |
| D3 | No | `animate: false` (chosen by `mountSparkline` from `prefers-reduced-motion`) omits the SMIL `<animate>` elements and the dash offset and draws the end state | SMIL inside an `<img>` ignores reduced-motion CSS |
| D4 | No | `alt` text (“Overall score 2015–2024: low in 2016, peak in 2024”), which names the first and last year that have data; `<img class="cts">` 76 × 22 shielded from host CSS | The source image has no text alternative |
| D5 | No | `city: null` or a year before 2015 returns `''` (source: BLANK()); an input without the `city` member throws | An empty cell is never an accident |

Source observations kept: **N1** the bullets and area have no initial opacity, so they show for the first second, disappear when their `begin='1s'` animation starts at 0 and fade back in (visible only on first paint). **N2** `ALL('City Metrics'[Year])` takes every year of the model, not only the city's; a year without data for the city counts as BLANK (0) in the score, so a missing emissions value adds 100 (kept: missing values count as 0; `computeSparklineModel(input).warnings` names each series and year without a row). **N4** the x axis runs from the literal 2015 (`XMinYear`) to the row's year whatever the data: a history that starts later is drawn from part-way across. Kept; `computeSparklineModel(input).warnings` says so and names the `startYear` to pass. **N3** the line `#B8B8B8` on white is 1.98:1 (computed) — decorative; the low/peak bullets carry the meaning.

## Evidence (2026-12-09, Chromium via Playwright, Windows 11)

`python scripts/qa_fidelity_city_components.py --upstream <checkout at the pin> --only trend-sparkline --evidence` → `docs/evidence/vf-04-city/trend-sparkline--*.png`. The DAX `RETURN SVGImageURL` is evaluated with the model's `GradID`, `Points`, `LastX`, bullet coordinates and conditions (no other substitution); screenshots after 2.5 s (animations finished):

| State | Pixels differing |
|---|---|
| Full decade, 2015 only, three years, declining city, spaced name, flat series, no city, three more table rows | 0.00 % each |
| Intrinsic 84 × 28 (three states) | 0.00 % |
| Host page with hostile CSS | 0.00 % |

Demo page at 1440/1024/768/390/320 px × reduced motion: no overflow, no external requests or errors; under reduced motion no image contains `<animate>`.

**NOT_RUN:** owner verdict; frame-by-frame comparison of the animation (only the end state is diffed); Power BI; Firefox/Safari; screen readers.

## Use

```js
import { mountSparkline } from '/components/fidelity/city-trend-sparkline/city-trend-sparkline.mjs';
mountSparkline(cell, { city: 'Larkhaven', year: 2024, series: { livability, affordability, transit, emissions, greenSpace } });
```

Use it per row of a year-by-year table (each row draws the series up to its year). It is not a chart with axes; do not use it to read values.

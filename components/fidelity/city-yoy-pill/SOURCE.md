# City YoY Pill — source adaptation (VF-04)

**Fidelity status:** `SOURCE_ADAPTATION_PENDING` (awaiting owner review) · **QA status:** `VISUALLY_CHECKED` (isolated Chromium, evidence below) · **Not** `SOURCE_FAITHFUL`, **not** `ADOPTED`.

## Source

| | |
|---|---|
| Work | *City Sustainability Scorecard* by Gus Bavia — page “10 Year Overview”, year-on-year columns of the “Historical Performance Data” table |
| Repository / pin | [gusbavia/city-sustainability-scorecard](https://github.com/gusbavia/city-sustainability-scorecard) @ `87020be37c73b8b5e34c91407919987e55e75780` |
| Files | `dax/10-temporal-analysis/Page-4---{Livability,Affordability,Transit,Emissions,Green-Space}-YoY-Pill.dax`; fragments in `html-components/Page-4---*-YoY-Pill.html` |
| Licence | MIT, Copyright (c) 2026 Gus Bavia — [`../city-shared/LICENSE-city-sustainability-scorecard.txt`](../city-shared/LICENSE-city-sustainability-scorecard.txt) |
| Reference size | SVG canvas 90 × 28; shown at 76 × 22 — `grid.imageWidth` / `imageHeight` of `src/Report/sections/005_10 Year Overview/visualContainers/14000_Historical Performance Data/config.json` |
| External assets | None |
| Original preview | None (page not among the author's screenshots; NOT_RUN) |

## What was ported

The five measures were diffed: identical except the measure name and, for Emissions, the swapped `TOPN` filters (“lower is better”). `computeYoyPillModel` mirrors the VARs: `PrevValue` of the previous calendar year, `HasPrevious`, `Change`, the three largest rises / falls of the decade by `TOPN(3, …)` including boundary ties, `_BgColor` / `_TextColor` (`#E3F2FD`/`#1565C0`, `#FFEBEE`/`#C62828`, transparent/`#424242`, no previous year transparent/`#9E9E9E` “—”) and `FORMAT(Change, "+0.0;-0.0")`. `yoyPillSvg` emits the SVGOutput document byte-for-byte (including its whitespace); `renderYoyPill` returns it as a data URI, `renderYoyPillImage` / `mountYoyPill` as a 76 × 22 `<img>`.

## Deviations (reviewer acceptance pending)

| ID | Material | Change | Why |
|---|---|---|---|
| D1 | No | The data URI is percent-encoded (`encodeURIComponent`, plus `'`, `(`, `)`) | The measure writes `#` raw; Chromium reads it as the fragment start and the image does not load (observation N2). Caller text cannot break out of the URI |
| D2 | No | `<img class="cyp">` sized 76 × 22 by CSS variables `--cyp-width/--cyp-height`, shielded from host `img` rules | The table sets the image size in the report |
| D3 | No | `alt` text: “2020: -2.9 vs 2019, among the three worst changes” | The source image has no text alternative |
| D4 | No | Typed input (dimension, yearly series, row year); a row year missing from the series throws | Never invent a value |
| D5 | No | A text wider than about 60 of the 90 SVG units (nine characters or more, a change of 100 000 or more) gets `textLength` (its Segoe UI width, at most 78) and `lengthAdjust='spacingAndGlyphs'`. Shorter texts keep the measure's element unchanged | The measure has no width guard (its scores change by a few points). Measured in Chromium on 2026-12-25: the 90 × 28 image is scaled as a whole into 76 × 22, `+1234567.8` (72 units) still fits and a text of about 13 characters is cut at both ends |

Source observations: **N1 (open question for the owner)** — `AllYearsYoY` computes each year's change with `CALCULATE([m], 'City Metrics'[Year] = 'City Metrics'[Year])` and `… = 'City Metrics'[Year] - 1`. In DAX a boolean filter is `FILTER(ALL(Year), …)` whose column references bind to the inner row, so the first is always true (all-year average) and the second never (BLANK). Every year would then carry the same positive “change”, `TOPN(3, …)` would return all of them as ties, and every pill with a previous year would be blue (red for Emissions). This is an analysis of the DAX, not observed in Power BI (no screenshot of the page exists). The adaptation follows the stated intent (“Top3”) by default and offers `highlight: 'all-years'` to reproduce the analysed behaviour. **N2** — checked in Chromium: the raw measure URI loads with `naturalWidth` 0, the `%23`-encoded one with 90 (`report-*.json` → `observations`); Power BI may encode it itself (not verified). **N3** — contrast (computed): blue 5.03:1, red 4.92:1, neutral `#424242` 10.05:1, grey dash `#9E9E9E` 2.68:1 on white. **N4** — the SVG has width/height but no viewBox; Chromium still scales it into the 76 × 22 box (seen in the evidence).

## Evidence (2026-12-09, Chromium via Playwright, Windows 11)

`python scripts/qa_fidelity_city_components.py --upstream <checkout at the pin> --only yoy-pill --evidence` → `docs/evidence/vf-04-city/yoy-pill--*.png`. The DAX `RETURN SVGOutput` is evaluated with the model's `_BgColor`, `_TextColor`, `FormattedValue`; the one extra reconstruction substitution is `#` → `%23` (N2). Both sides at 76 × 22 (DPR 4) and at the intrinsic 90 × 28:

| State | Pixels differing |
|---|---|
| First year, good, bad, neutral, emissions good/bad, `-0.0`, widest value, all-years mode (×2), six more table rows | 0.00 % each |
| Intrinsic 90 × 28 (four states) | 0.00 % |
| Host page with hostile CSS | 0.00 % |

Demo page (pills in plain tables, one per dimension) at 1440/1024/768/390/320 px × reduced motion: no horizontal overflow, no content outside its card, no external requests or errors. The pill has no motion or interaction.

**NOT_RUN:** owner verdict and N1 decision; Power BI rendering (does Power BI encode `#`?); Firefox/Safari; screen readers; macOS/Linux fonts.

## Use

```js
import { renderYoyPillImage, renderYoyPill } from '/components/fidelity/city-yoy-pill/city-yoy-pill.mjs';
cell.innerHTML = renderYoyPillImage({ dimension: 'emissions', year: 2021, series: [{ year: 2020, value: 38.9 }, { year: 2021, value: 41.6 }] });
// or a data URI for a canvas/table library: renderYoyPill(input)
```

Do not use it outside a year-by-year table: the colour means “one of the three biggest moves of this series”, which needs the whole series.

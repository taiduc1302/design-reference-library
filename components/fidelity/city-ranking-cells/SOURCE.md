# City ranking table cells — source adaptation (VF-04)

**Fidelity status:** `SOURCE_ADAPTATION_PENDING` (awaiting owner review) · **QA status:** `VISUALLY_CHECKED` (isolated Chromium, evidence below) · **Not** `SOURCE_FAITHFUL`, **not** `ADOPTED`.

## Source

| | |
|---|---|
| Work | *City Sustainability Scorecard* by Gus Bavia — Executive Summary, ranking table (`tableEx` 214e0, columns *Trend*, *YoY*, *Gap*) |
| Repository / pin | [gusbavia/city-sustainability-scorecard](https://github.com/gusbavia/city-sustainability-scorecard) @ `87020be37c73b8b5e34c91407919987e55e75780` (HEAD and clean tree verified) |
| Measures | `dax/09-ranking/Page-1---Ranking-Display-Gap.dax`, `dax/06-html-visuals/Page-1---Ranking-Display-Sparkline.dax`, `dax/09-ranking/Page-1---Ranking-YoY-Display.dax` (same text in `src/Model/tables/_Measures.tmdl`); base measures `Selected Metric` and `All Cities Benchmark` (TMDL) |
| Table | `src/Report/sections/001_Executive Summary/visualContainers/…tableEx (214e0)/config.json`: fields Fixed Rank, City, Display Value, **Sparkline**, **YoY**, **Gap**; `grid.imageWidth 77`, `imageHeight 22`, row padding 2.5, values 9 pt (`catalog/visual-fidelity/report-layouts/city.json`) |
| Licence | MIT, Copyright (c) 2026 Gus Bavia — [`LICENSE-city-sustainability-scorecard.txt`](./LICENSE-city-sustainability-scorecard.txt) (byte-identical to upstream `LICENSE`; same as `../city-shared/`) |
| Reference size | 77 × 22 (table image); SVG canvases 240 × 75 (gap, YoY) and viewBox 84 × 22 (sparkline) |
| External assets | None |
| Original preview | None: the table is hidden by default (inside a toggled group) and does not appear in `docs/screenshots/executive-summary.png`; paired evidence uses the DAX reconstruction |

## What was ported

Each `compute*Model` mirrors its measure's VARs over a typed table `{ city, cities: { name: [{year, value}] }, selectedYear?, year?, benchmarks? }` (`cities` = `[Selected Metric]` for every city and year, i.e. `ALL('City Lookup'[City])`), with DAX BLANK arithmetic for missing rows (`daxSub`):

- **Gap** — `CurrentYear = MAX(Year)` in the row's context (the selected year, else the city's latest year), `CurrentValue`, `BenchmarkValue` (= `AVERAGE` over all cities' rows that year, overridable by `benchmarks`), `Gap`, `AllCitiesGap`, `TOPN(3 …, DESC/ASC)` with boundary ties, `_BgColor`/`_TextColor` (`#E3F2FD`/`#1565C0`, `#FFEBEE`/`#C62828`, transparent/`#252423`), `FORMAT(Gap, "+0.0;-0.0")`.
- **YoY** — the same with `PrevYear = CurrentYear − 1`, `Change`, `AllCitiesYoY`.
- **Sparkline** — `SparklineTable` over every model year 2015–2024 (`@X = 5 + INT(74·DIVIDE(year − 2015, 9))`), `MINX`/`MAXX` skipping BLANK, `SafeRange`, `@Y = 3 + INT(16·DIVIDE(value − min, SafeRange))`, `Points` (`x,22−y` by year), and with a single selected year `ValCurrent`, `ValPrev`, `Diff`, `BulletColor` (`#0066CC` when `Diff >= 0`, else `#C75B5B`), `SelectedX/Y`; `GradID = "grad" & SUBSTITUTE(city, " ", "")`; BLANK without a city.

`gapCellSvg` / `yoyCellSvg` / `sparklineCellSvg` return the measures' SVG text exactly (including the gap/YoY line breaks and indentation, and the sparkline's SMIL animations: line drawn by `stroke-dashoffset` 500 → 0 in 1.2 s, area and dot fading in after 1 s). `renderGapCell` / `renderYoyCell` / `renderSparklineCell` return safe data URIs; `render*CellImage` return `<img class="crc">` strings at 77 × 22 with a text alternative; `mountRankingCell(td, 'gap'|'yoy'|'sparkline', input)` mounts one.

## Deviations (reviewer acceptance pending)

| ID | Material | Change | Why |
|---|---|---|---|
| D1 | No | Data URIs fully percent-encoded (`encodeURIComponent` plus `'()`); decoded SVG is identical | The gap/YoY measures write `#` raw, which Chromium reads as a fragment (N2); caller text cannot break the URI |
| D2 | No | `GradID` also drops characters other than letters, digits, `_ . -` (source drops spaces only) | A city name must not break the XML id / `url(#…)` |
| D3 | No | `animate: false` (chosen by `mountRankingCell` from `prefers-reduced-motion`) omits the `<animate>` elements and the dash array and draws the end state | SMIL inside an `<img>` ignores CSS motion preferences |
| D4 | No | `alt` text, e.g. “Larkhaven 2024: Livability +3.7 vs the all-cities benchmark, among the three largest gaps” (`metric` option names the measure). An empty cell reads “no value” without a place among the three, and a dot outside the image is not called marked | The source images have no text alternative |
| D5 | No | Typed table input; unknown city, duplicate year or non-numeric value throws; `benchmarks` may supply `[All Cities Benchmark]` when the model averages more than one row per city-year | Never invent values |
| D6 | No | `img.crc` sized by `--crc-width/--crc-height` (77 × 22) and shielded from host CSS; under forced colours the image keeps a white background and a `CanvasText` frame | Images are not recoloured; dark text on a black canvas would vanish |
| D7 | No | The models return `warnings` (N9, N10) and the sparkline `dotVisible`; `benchmarks` must be an object by year or null; a cell does not check members it does not read | The caller can tell a misleading cell from an ordinary one; the drawing is the source's |

## Source observations

- **N1** — `[All Cities Benchmark]` is `CALCULATE([Selected Metric], ALL('City Lookup'[City]))`, an average over rows; with one row per city and year it equals the mean of the cities' values (the default here).
- **N2** — Measured in Chromium 151: the gap measure's URI with raw `#` loads with `naturalWidth` 0, the `%23`-encoded one with 240 (`report.json` → `observations`). The sparkline measure already writes `%23`. Power BI may encode it itself (not verified).
- **N3** — A city without the previous year gets `Change = value − BLANK = value` (e.g. +59.6) and is ranked among the largest changes (blue). Kept.
- **N4** — `MAX(Year)` is evaluated per row, so a city without the latest year compares its own last year; and in every other row its BLANK latest value enters `AllCitiesGap` as `−benchmark`, the smallest gap, taking one of the three red places (fixture `staleOther`: Port Elm-Vale loses its red cell). TOPN ranks BLANK as 0 here (DAX comparison semantics; ASSUMED). Kept.
- **N5** — The sparkline takes every year of the model (`ALL(Year)`), not only the city's; a missing year gives `BLANK − YMin`, a point far below the 22-unit box (fixture `sparse`: `37,306`). Kept.
- **N6** — No “lower is better” rule: for Emissions as the selected metric, the largest positive gaps/changes are blue (the good colour), unlike the Page-4 YoY pills which invert for Emissions. Kept; callers can pass a negated series if they want the other reading.
- **N7** — As in the Page-4 sparkline, the area (`fill-opacity` 0.2) and the dot have no initial opacity: they show for the first second, drop to 0 when their `begin='1s'` animations start, then fade in. The gap/YoY SVGs have `width`/`height` but no `viewBox`; Chromium scales them into 77 × 22 (seen in the evidence).
- **N8 — contrast (computed):** blue `#1565C0` on `#E3F2FD` 5.03:1, red `#C62828` on `#FFEBEE` 4.92:1, neutral `#252423` on white 15.49:1, at about 11.7 px rendered (40 px × 22/75); sparkline line `#BDBDBD` 1.88:1 (decorative; the value is in the YoY/gap cells and the alt text).
- **N9** — `TOPN(3, …)` twice, with blue tested first: with six cities or fewer every pill is coloured, and for a year without any row all values are BLANK, tie, and every empty cell is blue. Kept.
- **N10** — `SelectedX`/`SelectedY` have no bounds: a selected year outside 2015 to 2024 puts the dot outside the image. A year without a row for the city counts as 0: the dot falls outside the image too, or, when the lowest value is small against the range, inside it but off the line. Kept; the text alternative says "marked" in none of these cases.

## Evidence (2026-12-10, Chromium 151.0.7922.34 via Playwright, Windows 11)

`python scripts/qa_fidelity_misc_templates.py --peaches <checkout> --city <checkout> --evidence` → [`docs/evidence/vf-04-misc/`](../../../docs/evidence/vf-04-misc/) (`ranking--*.png`, `report.json`). For every state the measure's `RETURN` is evaluated by `scripts/dax_eval.py` (subclassed in the QA script for nested `VAR … RETURN`, `INT`) with `CurrentValue`, `BenchmarkValue`/`PrevValue`, `IsTop3Positive/Negative`, `YMin/MaxValue`, `Points`, `ValCurrent/ValPrev` computed **in Python from the fixture data** (not from the JavaScript models). One substitution for gap/YoY: `#` → `%23` (N2). Both sides are `<img>` at 77 × 22, DPR 4, screenshots after the animations (1.8 s).

| State | Pixels differing | Decoded SVG text |
|---|---|---|
| 8 table rows × 3 cells (no year filter) | 0.00 % each | identical |
| Tie at the third gap, missing previous year, city without the latest year (own row and another row), year slicer 2020 / 2018 / 2015, `-0.0`, flat series, sparse years (× 3 cells) | 0.00 % each | identical |
| No city: sparkline BLANK on both sides | — | — |
| Intrinsic 240 × 75 (gap, YoY) and 84 × 22 (sparkline); reduced-motion end state vs animated end state | 0.00 % | — |
| Host page with hostile CSS | 0.00 % | — |

Demo (`demo.html`, fictional table) at 1440/1024/768/390/320 px × reduced motion: no horizontal overflow (cards below 600 px), 24 images loaded with text alternatives, dots appear with a year selected, no `<animate>` under reduced motion, no external requests or errors.

**NOT_RUN:** owner verdict; Power BI rendering (does Power BI encode `#`? how the table scales an image without `viewBox`); frame-by-frame comparison of the animation (end state only); Firefox/Safari; screen readers.

## Use

```js
import { renderGapCellImage, renderYoyCellImage, renderSparklineCellImage, mountRankingCell } from '/components/fidelity/city-ranking-cells/city-ranking-cells.mjs';
const table = { cities: { Larkhaven: [{ year: 2023, value: 61.5 }, { year: 2024, value: 62.7 }], /* every city */ }, selectedYear: null };
td.innerHTML = renderGapCellImage({ ...table, city: 'Larkhaven' }, { metric: 'Livability' });
mountRankingCell(trendTd, 'sparkline', { ...table, city: 'Larkhaven' }); // follows prefers-reduced-motion
```

Use the cells inside a ranking of all cities (the colours mean “top / bottom three of this table”). Do not show a single cell on its own or read values off the sparkline (it has no axis). Keep the MIT notice with any copy.

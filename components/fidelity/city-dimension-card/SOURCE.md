# City Dimension Card — source adaptation (VF-04)

**Fidelity status:** `SOURCE_ADAPTATION_PENDING` (awaiting owner review) · **QA status:** `VISUALLY_CHECKED` (isolated Chromium, evidence below) · **Not** `SOURCE_FAITHFUL`, **not** `ADOPTED`.

## Source

| | |
|---|---|
| Work | *City Sustainability Scorecard* by Gus Bavia — page “Performance”, the six cards right of the radar |
| Repository / pin | [gusbavia/city-sustainability-scorecard](https://github.com/gusbavia/city-sustainability-scorecard) @ `87020be37c73b8b5e34c91407919987e55e75780` |
| Files | `dax/05-html-cards/Page-2---Card---{Livability,Housing-Affordability,Transit-Score,Emissions,Green-Space,Overall-Baseline}-HTML.dax`; fragments in `html-components/` |
| Licence | MIT, Copyright (c) 2026 Gus Bavia — [`../city-shared/LICENSE-city-sustainability-scorecard.txt`](../city-shared/LICENSE-city-sustainability-scorecard.txt) |
| Reference size | 222 × 191 — `src/Report/sections/002_Performance/visualContainers/14xxx_* Card` (222.2 × 191; Livability 224 × 191) and `15000_Overall Baseline Card` (222 × 191) |
| External assets | None |
| Original preview | None (Performance page not among the author's screenshots; NOT_RUN) |

## What was ported

The six measures were diffed: one markup and `<style>` block (class suffixes `-livability/-housing/-transit/-emissions/-green/-baseline`), differing in icon, caption, `%` unit (Green Space), Quick Guide text, gradient-id prefix (`gradLiv`, `grad`, `gradTransit`, `gradEmissions`, `gradGreen`, `gradBase`), the dot colour rule (Housing and Emissions blue when `Diff <= 0`, others when `Diff >= 0`) and, for Overall Baseline, the value (mean of the five raw dimensions per year). `computeDimensionCardModel` mirrors the VARs: years 2015–2024, `@X = 5 + INT(74 · DIVIDE(year − 2015, 9))`, `@Y = 4 + INT(16 · DIVIDE(value − min, SafeRange))`, `Points`, `LastX`, `MidX` (2020 → 46), `ValCurrent`/`ValPrev` (BLANK = 0), `BulletColor`, `SelectedX/Y`, `GradID` and `FORMAT([measure], "0.0")`. `dimensionSparklineSvg` emits `SVG_Raw` (area gradient, dash-drawn line, 4-unit year labels 2015/2020/2024, 2.8-unit dot fading in after 1 s). Card markup and styles are kept (white, radius 10, padding 12/14, 20 px grey icon, 25 px 700 value at line-height 1.1, 11 px 500 caption, `#f0f0f0` rule above the full-width sparkline image, blue `#0066CC` Quick Guide sliding up with `0.4s cubic-bezier(0.165, 0.84, 0.44, 1)`).

## Deviations (reviewer acceptance pending)

| ID | Material | Change | Why |
|---|---|---|---|
| D1 | No | Styles moved to `cdc-*` classes; root resets | No inline styles; host CSS cannot leak in |
| D2 | No | Sparkline data URI fully percent-encoded with single-quoted SVG attributes (the source replaces `#` with `%23` and `'` with `"`) | Safe for any caller text; decoded SVG renders identically |
| D3 | No | Card focusable (labelled by value and caption, described by the guide); guide also on keyboard focus and touch tap; Esc dismisses; inset focus outline; reduced motion: no slide transition and a still sparkline (no SMIL) | Hover-only disclosure in the source |
| D4 | No | `GradID` also drops characters other than letters, digits, `_`, `.` | Safe XML id |
| D5 | No | A city is required (the source falls back to “Global”, which matches no city, so its sparkline would be empty); with no year selected the value is the mean of the yearly values | Never draw an empty chart silently |
| D6 | No | Typed input (`dimension`, `city`, `year`, yearly series per dimension); a selected year missing from the series throws | — |
| D7 | No | Kept, not changed: the root is `content-box` with `height: 100%` plus 12 px padding, so it is 24 px taller than its host and the host clips the bottom (as in the report). The inset focus outline's bottom edge is therefore clipped too | Fidelity of the Quick Guide position |
| D8 | No | Text alternative (“Avg Transit Score 2015–2024, 2024 marked”) names the years that have data, and says “marked” only when the dot is inside the image; option `yearLabels: 'data'` prints the year of the last point instead of the literal 2024; the model's `warnings` name data that ends before 2024, a selected year outside the axis and a value outside 0 to 100 | The source image has no text alternative; the default drawing is unchanged (N4) |

Source observations kept: **N1** the dot's colour compares with the previous year, where a missing previous year counts as 0 (2015 is always “up”). **N2** the housing card text says lower values are better while the Page-4 peak cards treat higher affordability as better. **N4** the labels 2015, 2020 and 2024 are literals, and “2024” is placed at `LastX`, the last point (`Page-2---Card---Livability-HTML.dax` lines 105 to 107), so a history that ends in 2020 shows “2024” on top of “2020”; a selected year outside 2015 to 2024 puts the dot outside the image (`SelectedX`). Kept. **N3** contrast (computed on white): caption `#666666` 5.74:1; Quick Guide white on `#0066CC` 5.57:1; sparkline year labels `#9E9E9E` 2.68:1 at ≈ 9 px rendered size.

## Evidence (2026-12-09, Chromium via Playwright, Windows 11)

`python scripts/qa_fidelity_city_components.py --upstream <checkout at the pin> --only dimension-card --evidence` → `docs/evidence/vf-04-city/dimension-card--*.png`. Each measure's `RETURN` is evaluated with the model's values; `SVGSparkline` is rebuilt from the evaluated `SVG_Raw` with the measure's own two `SUBSTITUTE` steps (`card_reconstruct`); screenshots at 222 × 191, DPR 2, after 2 s; hover by moving the mouse over the visible part (no scrolling). Results (`report-*.json`):

| State | Pixels differing |
|---|---|
| Six cards for Larkhaven and for Marrowdale (2024), 2020 selected (×2), no year, 2015, spaced city name | 0.00 % each |
| Hover (Livability, Overall Baseline) vs source hover | 0.00 % |
| Keyboard focus vs source hover | 2.82 % — only the added inset focus outline (D3) |
| Host page with hostile CSS, rest and hover | 0.00 % |

Demo page at 1440/1024/768/390/320 px × reduced motion: no horizontal overflow, no content outside a card, no external requests or errors, focus reveals the guide, Esc dismisses it, no transition and no SMIL animation under reduced motion.

**NOT_RUN:** owner verdict; crop comparison; animation frames; Firefox/Safari; screen readers; Power BI.

## Use

```js
import { mountDimensionCard } from '/components/fidelity/city-dimension-card/city-dimension-card.mjs';
mountDimensionCard(host, { dimension: 'overall', city: 'Larkhaven', year: 2024, series: { livability, affordability, transit, emissions, greenSpace } });
```

Give the host a height (191 px in the report). Do not use it without a 2015–2024 history; the x axis is fixed to those years.

# City Performance Insight — source adaptation (VF-04)

**Fidelity status:** `SOURCE_ADAPTATION_PENDING` (awaiting owner review) · **QA status:** `VISUALLY_CHECKED` (isolated Chromium, evidence below) · **Not** `SOURCE_FAITHFUL`, **not** `ADOPTED`.

## Source

| | |
|---|---|
| Work | *City Sustainability Scorecard* by Gus Bavia — page “Performance”, narrative card above the radar |
| Repository / pin | [gusbavia/city-sustainability-scorecard](https://github.com/gusbavia/city-sustainability-scorecard) @ `87020be37c73b8b5e34c91407919987e55e75780` |
| Files | `dax/14-helpers/Page-2---Insight---Performance-Analysis.dax`; fragment `html-components/Page-2---Insight---Performance-Analysis.html` |
| Licence | MIT, Copyright (c) 2026 Gus Bavia — [`../city-shared/LICENSE-city-sustainability-scorecard.txt`](../city-shared/LICENSE-city-sustainability-scorecard.txt) |
| Reference size | 471 × 210 — `src/Report/sections/002_Performance/visualContainers/17000_Insight Card` (471.1 × 210) |
| External assets | None |
| Original preview | None (Performance page not among the author's screenshots; NOT_RUN) |

## What was ported

`computePerformanceInsightModel` mirrors the VARs: strongest and weakest dimension by `MAX`/`MIN` with the `SWITCH(TRUE(), …)` order (Livability, Housing, Transit, Green Space, Emissions) and its two phrase sets (“transit infrastructure” vs “transit quality”, …), mean, population variance (`Variancee`, kept spelling) with `IsBalanced = Variancee < 200`, `OverallCategory` (≥ 70 strong, ≥ 50 moderate, else developing), `DimensionsAboveAvg` and `FORMAT(…, "0.0")`. Markup and every inline style are kept (3 px `#0066CC` left rule, 6 px radius, 10/14 px padding, 16 px 600 headline `#0A1628` including its trailing space, 13 px body `#475569` at line-height 1.5, accents `#0066CC`, `#059669` “well-balanced”, `#DC2626` “Variance”).

## Deviations (reviewer acceptance pending)

| ID | Material | Change | Why |
|---|---|---|---|
| D1 | No | Inline styles → `cpi-*` classes, conditional colours by `data-tone`; root resets | No inline styles; host CSS cannot leak in |
| D2 | No | Semantic `section`/`h3`/`p` | Accessibility; identical pixels |
| D3 | No | Below 300 px container width the headline is 15 px and the body 12.5 px | The source has no narrow rule |
| D4 | No | Typed input (`scores` per dimension, optional `city`) | — |

Source observations kept (`computePerformanceInsightModel(input).warnings` names a score outside 0 to 100, which the measure prints unchecked): **N1** emissions is compared raw with the other scores, so a high emissions value can be called the “strongest” dimension (“emissions control”) and a low one the weakest (“emissions management”). **N2** the variance threshold 200 is in squared points (standard deviation ≈ 14.1). **N3** contrast (computed on white): body `#475569` 7.58:1, `#0066CC` 5.57:1, `#059669` 3.77:1 and `#DC2626` 4.83:1 for 13 px semibold words.

## Evidence (2026-12-09, Chromium via Playwright, Windows 11)

`python scripts/qa_fidelity_city_components.py --upstream <checkout at the pin> --only performance-insight --evidence` → `docs/evidence/vf-04-city/performance-insight--*.png`. The DAX `RETURN` is evaluated with the model's `SelectedCityName`, `OverallCategory`, dimension phrases, `FORMAT` strings, `IsBalanced` and `DimensionsAboveAvg` (no other substitution); 471 × 210, DPR 2:

| State | Pixels differing |
|---|---|
| Larkhaven (balanced), strong, uneven (variance), Marrowdale, no city, long city name | 0.00 % each |
| Host page with hostile CSS | 0.00 % |

Demo page at 1440/1024/768/390/320 px × reduced motion: no overflow, no content outside the card, no external requests or errors (the card has no motion).

**NOT_RUN:** owner verdict; crop comparison; Firefox/Safari; screen readers; Power BI.

## Use

```js
import { mountPerformanceInsight } from '/components/fidelity/city-performance-insight/city-performance-insight.mjs';
mountPerformanceInsight(host, { city: 'Larkhaven', scores: { livability: 62.7, affordability: 34.6, transit: 69.2, emissions: 37.8, greenSpace: 41.3 } });
```

Do not use it for metrics where lower is better without adapting the phrases (see N1).

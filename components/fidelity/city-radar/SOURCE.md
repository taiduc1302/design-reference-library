# City Performance Radar — source adaptation (VF-04)

**Fidelity status:** `SOURCE_ADAPTATION_PENDING` (awaiting owner review) · **QA status:** `VISUALLY_CHECKED` (isolated Chromium, evidence below) · **Not** `SOURCE_FAITHFUL`, **not** `ADOPTED`.

## Source

| | |
|---|---|
| Work | *City Sustainability Scorecard* by Gus Bavia — page “Performance”, radar (“Spider Chart”) |
| Repository / pin | [gusbavia/city-sustainability-scorecard](https://github.com/gusbavia/city-sustainability-scorecard) @ `87020be37c73b8b5e34c91407919987e55e75780` |
| Files | `dax/06-html-visuals/Page-2---City-Performance-Radar-Elegant-HTML.dax`; fragment `html-components/Page-2---City-Performance-Radar-Elegant-HTML.html` |
| Licence | MIT, Copyright (c) 2026 Gus Bavia — [`../city-shared/LICENSE-city-sustainability-scorecard.txt`](../city-shared/LICENSE-city-sustainability-scorecard.txt) |
| Reference size | 515 × 508 — `src/Report/sections/002_Performance/visualContainers/16000_Spider Chart` |
| External assets | None |
| Original preview | None (the Performance page is not among the author's screenshots; NOT_RUN) |

## What was ported

`computeRadarModel` mirrors the VARs: centre (250, 250), radius 180, label offset 210, axis angles 270° Transit, 342° Livability, 54° Green Space, 126° Housing, 198° Emissions converted with π ≈ 3.14159 (as the measure), outer, data and label points, `OuterPentagon`, `DataPolygon` and `FORMAT(score, "0") & "%"`. `renderRadar` emits the measure's SVG element for element: rings at 25/50/75/100 % (`#e8e8e8 → #d0d0d0`, 8 px labels), spokes, the dashed outer pentagon, the gradient (`#0066CC` 40 % → 10 %) data polygon with the `feGaussianBlur` glow and a 0.8 s fade-in, value dots growing from r = 0 at 0.3–0.7 s, and two-line axis labels with the source anchors and the +5 px Emissions nudge. The wrapper keeps `padding: 0 10px; height: 95%; display:flex; align-items/justify-content: center` and the SVG `max-width:100%; height:auto`.

## Deviations (reviewer acceptance pending)

| ID | Material | Change | Why |
|---|---|---|---|
| D1 | No | Gradient and filter ids are prefixed per instance (`<idPrefix>-grad`, `-glow`) instead of `radarGrad` / `softGlow` | Two radars on one page would share the first instance's definitions |
| D2 | No | Wrapper and stop styles moved to `crd-*` classes; root resets shield the chart from host CSS | No inline styles |
| D3 | No | `role="img"` with a `<title>` listing every dimension and value (and the city when given) | The source SVG has no text alternative |
| D4 | No | `animate: false` (chosen by `mountRadar` from `prefers-reduced-motion`) omits the SMIL entry animation | SMIL ignores reduced-motion CSS |
| D5 | No | Typed input (`scores` 0–100 per dimension, optional `city`) | — |
| D6 | No | Each colour attribute is repeated in `city-radar.css` as the fallback of a custom property (`--crd-accent`, `--crd-text`, `--crd-muted`, `--crd-grid`, `--crd-dot-ring`); the coloured elements carry `crd-*` classes for that | The source has no way to recolour the chart. Default pixels unchanged |
| D8 | No | Added, off by default: the option `fit: 'contain'` scales the chart to the smaller side of its host | The measure's wrapper (`height:95%; overflow:hidden` around an SVG as wide as the visual) cuts the chart in a host that is wider than tall. That box is kept as the default |
| D7 | No | `mountRadar` (and `fitRadarLabels`) squeeze an axis label that is wider than its room in the 500-unit drawing | The measure's labels fit in Segoe UI by 1 to 2 units; a wider fallback font was cut at the image edge. Nothing changes in Segoe UI |

Source observations kept: **N1** the measure reads the city and year but never prints them. **N2** Emissions is plotted as its raw value, so a larger spike means *more* emissions, unlike the other axes. **N3** scores are not clamped; values above 100 leave the 100 % ring (state `overflow`). **N4** value labels can collide with axis labels near 100 % (Transit “Quality”). **N5** contrast (computed on white): ring labels `#999999` 2.85:1 at 8 px, sub-labels `#666666` 5.74:1, values `#0066CC` 5.57:1. **N6** DAX prints the coordinates with its own number-to-text conversion; the reconstruction uses the model's JavaScript number strings (identical geometry; the exact digits DAX prints are not known).

## Evidence (2026-12-09, Chromium via Playwright, Windows 11)

`python scripts/qa_fidelity_city_components.py --upstream <checkout at the pin> --only radar --evidence` → `docs/evidence/vf-04-city/radar--*.png`. The DAX `RETURN` is evaluated with the model's coordinates and `FORMAT` strings; the parenthesised sums in the measure (`(DataLivabilityX + 14)`, `(CenterY - MaxRadius * 0.25 - 5)` …) are computed from those values by a restricted arithmetic evaluator (`ArithmeticDax`). Screenshots at 515 × 508, DPR 2, after 1.8 s:

| State | Pixels differing |
|---|---|
| Larkhaven, Marrowdale, all 100, near zero, above 100 | 0.00 % each |
| Host page with hostile CSS | 0.00 % |

Demo page at 1440/1024/768/390/320 px × reduced motion: no overflow, no external requests or errors, no `<animate>` under reduced motion.

**NOT_RUN:** owner verdict; crop comparison; animation frames; Firefox/Safari; screen readers; Power BI.

## Use

```js
import { mountRadar } from '/components/fidelity/city-radar/city-radar.mjs';
mountRadar(host, { city: 'Larkhaven', scores: { livability: 62.7, affordability: 34.6, transit: 69.2, emissions: 37.8, greenSpace: 41.3 } });
```

Give the host a size (the report uses 515 × 508). Do not use it for more or fewer than five axes, or for scores outside 0–100.

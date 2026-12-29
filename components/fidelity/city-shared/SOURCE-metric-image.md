# Metric image picker (`metric-image.mjs`) — selection logic of `Field-Parameter---Icon-URL` (VF-04)

**Fidelity status:** `SOURCE_ADAPTATION_PENDING` (logic only; no visual of its own) · **Not** `SOURCE_FAITHFUL`, **not** `ADOPTED`.

| | |
|---|---|
| Source | [gusbavia/city-sustainability-scorecard](https://github.com/gusbavia/city-sustainability-scorecard) @ `87020be37c73b8b5e34c91407919987e55e75780`, `dax/03-field-parameters/Field-Parameter---Icon-URL.dax` |
| Licence | MIT, Copyright (c) 2026 Gus Bavia — [`LICENSE-city-sustainability-scorecard.txt`](./LICENSE-city-sustainability-scorecard.txt) |
| Ported | `SWITCH(SELECTEDVALUE('Parameter'[Parameter Order]), 0 livability, 1 housing, 2 transit, 3 green space, 4 emissions, BLANK())` → `metricForParameterOrder(order)` / `selectMetricImage(order, images?)` (`null` = BLANK for no single selection or another value) |
| Not ported | The returned media: five hot-linked photographs (an R2 bucket and `images.unsplash.com`; rights not stated) and two commented-out variants (Iconify CDN icons, one inline star SVG). Nothing is copied or requested. |
| Default images | `METRIC_PLACEHOLDERS`: this repository's original 64 × 64 glyph tiles (City navy `#0A1628`, teal stroke), inline data URIs. Callers pass their own licensed images; URLs go through `safeImageUrl` (https, relative, or `data:image/png|jpeg|webp|svg+xml`). |

Deviations: **D1** placeholder art instead of the photographs (material only in that the images differ; the measure's selection is unchanged). **D2** unsafe caller URLs return `null` instead of being passed through. **D3** a metric that the caller's `images` leaves out keeps its placeholder (the measure always has a URL for each metric); `null` means no picture.

Observation: the field parameter orders green space (3) before emissions (4), unlike `CITY_DIMENSIONS` (emissions before green space) — use `METRIC_PARAMETER_ORDER` for this picker.

Evidence: Node tests in `components/tests/fidelity-misc-templates.test.mjs`; `scripts/qa_fidelity_misc_templates.py` parses the measure's `SWITCH` and checks it against `METRIC_PARAMETER_ORDER` (`report.json` → `observations`), and renders the placeholders once (`docs/evidence/vf-04-misc/ranking--metric-placeholders.png`). NOT_RUN: Power BI; owner verdict on the placeholder art.

```js
import { selectMetricImage } from '/components/fidelity/city-shared/metric-image.mjs';
tile.src = selectMetricImage(parameterOrder, { livability: '/img/skyline.webp' }) ?? '';
```

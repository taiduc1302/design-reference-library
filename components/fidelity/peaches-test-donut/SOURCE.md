# Peaches test donut — source adaptation (VF-04, P3)

**Fidelity status:** `SOURCE_ADAPTATION_PENDING` (awaiting owner review) · **QA status:** `VISUALLY_CHECKED` (isolated Chromium, evidence below) · **Not** `SOURCE_FAITHFUL`, **not** `ADOPTED` · **Source status: a test draft** — the author named the measure `_Test Donut SVG`, and no report page uses it.

## Source

| | |
|---|---|
| Work | *The World of Peaches* by Gus Bavia — measure `_Test Donut SVG` (catalogued `TEST_DRAFT`, P3) |
| Repository / pin | [gusbavia/the-world-of-peaches](https://github.com/gusbavia/the-world-of-peaches) @ `0692068e53acf75550c0290824f0fc0aa6090a8a` (HEAD and clean tree verified) |
| Files | `dax/_Test-Donut-SVG.dax` (also `html-components/_Test-Donut-SVG.html`, TMDL `src/Model/tables/_Measures.tmdl`) |
| Use in the report | None: no visual in `src/Report/sections/*` references the measure |
| Licence | MIT, Copyright (c) 2026 Gus Bavia — [`LICENSE-the-world-of-peaches.txt`](./LICENSE-the-world-of-peaches.txt) (byte-identical to upstream `LICENSE`) |
| Reference size | 400 × 400 (the measure's own fixed tile); SVG 300 × 300 |
| External assets | None (fonts are named, not loaded) |
| Original preview | None |

## What was ported

The measure is one static string: a 400 px `rgba(55,42,35,1)` tile centring a 300 px SVG with four 24-unit stroked arcs on one r = 90 circle (`rgba(201,106,58,.35)`, `rgba(232,144,106,.25)`, `rgba(242,191,160,.2)`, `rgba(212,137,42,.2)`; dash arrays 216/126/90/133 of 565 units with cumulative negative offsets, clockwise from 3 o'clock), a r = 65 hole, “SHARE” (11 px, letter-spacing 2, 30 % white, `font-family='Jost'`) and “63.2%” (24 px Cormorant Garamond 600, white at 0.7). `donutSvg` emits the same elements, attributes and indentation. There are no VARs; `computeDonutModel` derives the hard-coded numbers the way they were built — `apportion` (largest remainder) of 1–4 segment values onto the author's 565-unit circumference — so `DONUT_BASE` reproduces the measure exactly.

## Deviations (reviewer acceptance pending)

| ID | Material | Change | Why |
|---|---|---|---|
| D1 | No | No font loading in the component (as the measure); pages that load `components/fidelity/fonts/fonts.css` get the declared Jost / Cormorant (the demo does), others the browser default for the SVG text (as the measure) | Both states diffed at 0.00 % |
| D2 | No | Segments (1–4, positive values) and the centre text are inputs; the centre figure is not computed (static “63.2%” in the source, N2) | Parameterised; the colours stay the source palette in order |
| D3 | No | `<figure class="wtd">` instead of the inline-styled `div`; SVG `role="img"` with a `<title>` listing label, value and each part's share | Text alternative; CSP-friendly |
| D4 | No | Tile `min(400px, 100%)` square, SVG 75 % | No overflow on narrow screens; identical at 400 px |
| D5 | No | Root resets inherited text properties; forced colours keep the tile colours (`forced-color-adjust: none`) with an outline | Hostile hosts (`letter-spacing` on body changed the label); readable in high contrast |

## Source observations

- **N1** — Named as a test and unused; kept as a P3 reference, not as a recommended chart.
- **N2** — The centre “63.2%” matches no arc sum (216/565 = 38.2 %, 342/565 = 60.5 %): a placeholder.
- **N3** — 565 units vs. the real circumference 2π·90 = 565.49: the ring leaves a 0.49-unit gap at 3 o'clock (sub-pixel at 300 px).
- **N4 — contrast (computed):** “SHARE” 2.62:1, value 7.58:1 on the tile; arcs 1.57–1.61:1 against the tile (low-alpha design) — the arcs alone do not carry the values (the `<title>` does).

## Evidence (2026-12-10, Chromium 151.0.7922.34 via Playwright, Windows 11)

`python scripts/qa_fidelity_misc_templates.py --peaches <checkout> --city <checkout> --evidence` → [`docs/evidence/vf-04-misc/`](../../../docs/evidence/vf-04-misc/) (`donut--*.png`, `report.json`). The measure string is evaluated by `scripts/dax_eval.py`; for non-source states the four dash arrays/offsets (computed in Python), the unused arcs and the two texts are substituted explicitly. 400 × 400, DPR 2:

| State | Pixels differing |
|---|---|
| Source numbers, no fonts on either side | 0.00 % |
| Source numbers, other four parts, three parts, one part — vendored fonts on both sides | 0.00 % |
| Host page with hostile CSS | 0.00 % |

Demo at 1440/1024/768/390/320 px × reduced motion: no overflow, four titled SVGs, no external requests or errors (the donut has no motion).

**NOT_RUN:** owner verdict; Power BI (the measure is not on any page); Firefox/Safari; screen readers.

## Use

```js
import { mountTestDonut } from '/components/fidelity/peaches-test-donut/peaches-test-donut.mjs';
mountTestDonut(el, { segments: [{ label: 'Fresh', value: 70 }, { label: 'Canned', value: 20 }, { label: 'Dried', value: 10 }], label: 'USE', valueText: '70%' });
```

Kept for provenance and as a sketch of the Peaches dark-tile donut. Prefer the report's real Continental Share chart for production work; do not use the faint arcs to show values that matter without labels.

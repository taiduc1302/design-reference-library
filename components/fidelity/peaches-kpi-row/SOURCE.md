# Peaches KPI Row — source adaptation (VF-03)

**Fidelity status:** `SOURCE_ADAPTATION_PENDING` (awaiting owner review) · **QA status:** `VISUALLY_CHECKED` (isolated Chromium, evidence below) · **Not** `SOURCE_FAITHFUL` and **not** `ADOPTED`.

## Source

| | |
|---|---|
| Work | *The World of Peaches* — Power BI World Championship 2026 report, by Gus Bavia |
| Repository | [gusbavia/the-world-of-peaches](https://github.com/gusbavia/the-world-of-peaches) |
| Pinned commit | `0692068e53acf75550c0290824f0fc0aa6090a8a` (verified equal to `main` HEAD on 2026-12-09) |
| Files | [`dax/Page-1---001---KPI-Row.dax`](https://github.com/gusbavia/the-world-of-peaches/blob/0692068e53acf75550c0290824f0fc0aa6090a8a/dax/Page-1---001---KPI-Row.dax) (full markup and formulas), [`html-components/Page-1---001---KPI-Row.html`](https://github.com/gusbavia/the-world-of-peaches/blob/0692068e53acf75550c0290824f0fc0aa6090a8a/html-components/Page-1---001---KPI-Row.html), [`html-components/css/Page-1---001---KPI-Row.css`](https://github.com/gusbavia/the-world-of-peaches/blob/0692068e53acf75550c0290824f0fc0aa6090a8a/html-components/css/Page-1---001---KPI-Row.css) |
| Licence | MIT, Copyright (c) 2026 Gus Bavia — copy in [`LICENSE-the-world-of-peaches.txt`](./LICENSE-the-world-of-peaches.txt) |
| Not used | The hero photograph and flag images (CDN-hosted, rights not stated), the Power BI file, FAOSTAT data, the Google Fonts request |

Fonts: Jost (© 2020 The Jost Project Authors) and Cormorant Garamond (© 2015 the Cormorant Project Authors), SIL OFL 1.1, from `google/fonts@1179807583d55291a13604e30b6affd988d08bb4`, Latin subset built by `scripts/build_fidelity_fonts.py`. Licence texts: `../fonts/OFL-*.txt`.

## What was ported

The upstream component is an HTML string assembled by a DAX measure and rendered by the *HTML Content* visual in a 982 × 210 px container (measured from `docs/screenshots/overview.png`: 3915 × 836 px at 3.9875 px per canvas px). This adaptation keeps:

- the markup order and nesting: hero tile (`.hero`, `.hero-bg`, `.hero-ov2`, `.hero-c`, `.bot`, `.hov`) and three cards (`.card` → `.kpi`, `.btm`, `.ov`);
- every CSS declaration from the `<style>` block and every inline style, with the same values (`flex: 2.2` vs `1`, 16 px gap, 12 px radius, 24 px padding, 0.35 s fade, gradients, letter-spacing, the 16 px vs 17 px footer offsets);
- the eleven colour constants (`_Ink` … `_Border`, plus `#E8E0D6`, `#2C1F17`) as `--wop-*` custom properties with the source values;
- the icons (same SVG paths, stroke widths and sizes) and the copy, including the “WHY THIS MATTERS” and “HOW TO READ” explanations;
- the number formats of the measure (`FORMAT(...,"0.0")`, `"0.#"`, `"#,##0"`, `"0.0%"`, `"0%"`, `DIVIDE(...,0)`, sign prefixes, deficit/surplus branch, green/red trend logic, country-name shortening).

Mapping of upstream class names to adaptation classes: `row→wop-row`, `hero→wop-hero`, `hero-bg→wop-hero-bg`, `hero-ov2→wop-hero-ov2`, `hero-c→wop-hero-c`, `card→wop-card`, `kpi→wop-kpi-body`, `btm→wop-btm`, `bot→wop-bot`, `ov→wop-ov`, `hov→wop-hov`; each former inline style became one named class (`wop-hero-label`, `wop-kpi-value`, `wop-delta-pct`, …) holding the same declarations.

## Deviations (reviewer acceptance pending for all)

| ID | Material | Change | Why |
|---|---|---|---|
| D1 | **Yes** | Hero photo and flags replaced by original placeholder art in `fixtures.mjs`; callers can pass their own `https:`/`data:image` URLs | Media rights not stated; no hot-linking |
| D2 | No | Google Fonts `<link>` → vendored OFL woff2 with the same weight availability (Cormorant only at 700, so `font-weight:400` renders the 700 face exactly as upstream) | No network dependency |
| D3 | No | Inline styles → prefixed classes with identical declarations; px values written as `calc(N * var(--u))`, `--u` = 1 px at the 982 px reference width, scaling like a Power BI canvas up to 1.6 px | Reusable and overridable |
| D4 | No | Tiles are focusable; explanation also on keyboard focus and touch tap; Esc closes; focus ring; no pointer cursor | Hover-only disclosure excluded keyboard/touch users |
| D5 | **Yes** | Responsive layouts: container ≤ 900 px → hero above three cards; ≤ 560 px → one column at 1.15× | Source is a fixed-size visual |
| D6 | No | Long leader names end with an ellipsis; values do not wrap | Upstream pushes the footer out of the card with long names |
| D7 | No | `FORMAT(3,"0.#")` prints `3`, not the DAX `3.` | Trailing separator reads as a defect |
| D8 | No | Footer source label (`FAOSTAT` literal upstream) and the noun in the copy (`peach`) are inputs | Synthetic data must not cite a real source |
| D9 | No | `section`/`article`/`h3`/`p` instead of `div`s; screen-reader-only “up/down/deficit” words | Accessible structure; identical pixels at reference size |
| D10 | No | Negative tonnes or dollars, a country count that is not a whole number and a year that is not an integer from 1 up throw (`RangeError` / `TypeError` that names the field) | The measure has no check: a negative total prints “-338% share”, year 0 prints “vs -1”. Output for valid figures is unchanged |
| D11 | No | `roundHalfAway` (behind `formatFixed` and the City `formatDax`) rounds a number above ten million on its decimal digits, and no format prints an exponent. Up to ten million its arithmetic is unchanged, so the drawn numbers are too (compared on 1.68 million values). Limits up to ten million: a number that lies below a half by less than a billionth of its own size is rounded up (`formatFixed(123456.7849, '0.##')` is `123456.79`), and a number that already has the printed decimals can come out one last digit too high from 5 million with two decimals. Above it the digits are the ones JavaScript prints for the number | `formatFixed(123456789, '0.0')` gave `123456789.1`; the ports themselves print numbers up to about 1,300 |

Source observations kept as-is (not deviations): **N1** “HOW TO READ” title `#C96A3A` on `#F5EFE6` = 3.28:1 (computed), below WCAG AA for 9 px text — override `--wop-acc` where AA is required; **N2** the hero always shows the “trending up” glyph; **N3** in the author's screenshot KPI values sit ~2–3 CSS px lower than in Chromium with the same markup (Power BI visual or a different Jost build); not reproduced. **N4** the export and import explanations print “Growth of” and the absolute change even when the value fell (measure lines 121 and 131: `"Growth of " & FORMAT(ABS(…))`): with exports down 5.5 % the card reads “Growth of 5.5% reflects rising demand.” Kept, so that the port matches the source; a caller whose values can fall should know it.

## Evidence (2026-12-09, Chromium 151.0.7922.34 via Playwright, Windows 11)

Command: `python scripts/qa_fidelity_peaches_kpi.py --upstream <checkout at the pin> --evidence` → `docs/evidence/vf-03/` (report: [`report.json`](../../../docs/evidence/vf-03/report.json)). The script evaluates the pinned DAX `RETURN` string with the same synthetic values, renders it and the adaptation at 982 × 210 (DPR 2) and diffs them.

| State | Pixels differing (channel diff > 24) |
|---|---|
| Baseline, each of the 4 active metrics | 0.16 % — only the footer label `FAOSTAT` vs `SYNTH` (D8) |
| Hover: hero / export / balance overlay | 0.00 % / 0.16 % / 0.16 % |
| Surplus and decline branch | 0.16 % |
| No media (no hero image, no flags) | 0.16 % |
| Host page with hostile CSS (`img{width:100%}`, `p{line-height:1.8}`, `*{box-sizing:content-box}` …) | 0.16 % |
| Long leader names | 2.3 % — intended (D6): upstream clips the footer, adaptation truncates |

Demo page at 1440, 1024, 768, 390 and 320 px, each with and without `prefers-reduced-motion`: no horizontal overflow (also with long labels), no element outside its tile, no request outside the local server, no console errors, both vendored fonts loaded, Tab order = metric radios → hero → Export → Import → Balance, focus shows the explanation and a 2 px outline, transition `0s` under reduced motion. Gallery (`gallery/fidelity.html`) at 1440 and 390 px: no errors, no external request until the reader presses “Load author screenshot”; a one-off manual press confirmed the pinned screenshot loads and the crop box matches the KPI row.

**NOT_RUN:** owner/reviewer visual verdict (needed for `SOURCE_FAITHFUL`); Firefox and Safari; NVDA/VoiceOver; Windows High Contrast with a real theme (only the `forced-colors` CSS exists); Power BI Desktop rendering; any project adoption QA.

## Use

```html
<link rel="stylesheet" href="/components/fidelity/fonts/fonts.css">
<link rel="stylesheet" href="/components/fidelity/peaches-kpi-row/peaches-kpi-row.css">
<div id="kpi"></div>
<script type="module">
  import { mountPeachesKpiRow } from '/components/fidelity/peaches-kpi-row/peaches-kpi-row.mjs';
  const view = mountPeachesKpiRow(document.querySelector('#kpi'), {
    subject: 'peach', productionYear: 2024, tradeYear: 2024, activeMetric: 'Production',
    production: { tonnes: 26.48e6, previousTonnes: 25.91e6, producingCountries: 74, leader: { name: 'Calvera', tonnes: 16.9e6 } },
    exports: { usd: 2.64e9, previousUsd: 2.48e9, leader: { name: 'Veloria', usd: 1.02e9, flagUrl: 'https://…' } },
    imports: { usd: 2.91e9, previousUsd: 2.70e9, leader: { name: 'Nordhaven', usd: 4.31e8 } },
    tradeVolume: { exportTonnes: 1.85e6, importTonnes: 1.91e6 },
    sourceLabel: 'Your source', heroImageUrl: '/img/your-own-photo.jpg',
  });
  // view.update(nextInput); view.destroy();
</script>
```

`renderPeachesKpiRow(input)` returns the escaped HTML string (static export, server rendering); `computeKpiRowModel(input)` returns the display values keyed by the source DAX variable names. Missing or non-numeric inputs throw a `TypeError` naming the field — the component never invents a value.

**Do not** use it for metrics that are not “headline value + change vs previous period + leader/share” (the composition depends on that shape); do not hot-link the upstream photo or flags; do not label a deployment `SOURCE_FAITHFUL` or `ADOPTED` without the reviewer verdict and project QA; do not drop the MIT notice when copying the CSS or module.

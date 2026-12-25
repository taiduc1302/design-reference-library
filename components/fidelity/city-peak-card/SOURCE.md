# City Peak Card — source adaptation (VF-04)

**Fidelity status:** `SOURCE_ADAPTATION_PENDING` (awaiting owner review) · **QA status:** `VISUALLY_CHECKED` (isolated Chromium, evidence below) · **Not** `SOURCE_FAITHFUL`, **not** `ADOPTED`.

## Source

| | |
|---|---|
| Work | *City Sustainability Scorecard* by Gus Bavia — page “10 Year Overview”, the five insight cards under the history table |
| Repository / pin | [gusbavia/city-sustainability-scorecard](https://github.com/gusbavia/city-sustainability-scorecard) @ `87020be37c73b8b5e34c91407919987e55e75780` |
| Files | `dax/14-helpers/Page-4---{Livability,Affordability,Transit,Emissions,Green-Space}-Peak-Card.dax` (complete markup and formulas); fragments in `html-components/Page-4---*-Peak-Card.html` |
| Licence | MIT, Copyright (c) 2026 Gus Bavia — [`../city-shared/LICENSE-city-sustainability-scorecard.txt`](../city-shared/LICENSE-city-sustainability-scorecard.txt) |
| Reference size | 184 × 213 CSS px — `src/Report/sections/005_10 Year Overview/visualContainers/1{0..3}000_* Insight Card` and `09000_Green Space Insight Card` (`visualContainer.json`; padding 0, white background, `#F1F1F1` border, radius 9 in `config.json`) |
| External assets | None (inline SVG icons, emoji glyphs ⭐ ▼, system font) |
| Original preview | None: the “10 Year Overview” page is not among the author's screenshots, so no crop comparison was possible (NOT_RUN) |

## What was ported

The five measures were diffed: they share one markup and `<style>` block (classes suffixed `-p4-liv/aff/tra/emi/grn`) and differ only in the icon, label, peak/low captions, `%` unit (Green Space), action copy and tooltip sentence. They are one parameterised component; the per-measure strings are the `DIMENSIONS` table in `city-peak-card.mjs`, copied verbatim.

`computePeakCardModel` mirrors the VARs: `PeakYear`/`LowYear` = `MAXX` of `TOPN(1, VALUES(Year), [measure], DESC|ASC)` (ties → latest year), `Range` (Emissions: worst − best), `CurrentValue` at 2024 (`currentYear` input, default 2024), `IsImproving` (`≥ peak × 0.95`; Emissions `≤ best × 1.05`), `ActionPlan`, the tooltip thresholds (`Range > 3` Livability, `> 5` Affordability and Green Space, `> 10` Emissions, none for Transit) and `FORMAT(…, "0.0")`. `city: null` returns an empty string like the measure's `BLANK()`.

Every declaration of the `<style>` block and every inline style is kept (12 px padding, `#0A1628` card, 8 px radius, 16 px teal icon, 10/8/18/13/8/7 px type scale, `rgba(74,155,155,.12)` action box with 2 px `#4A9B9B` rule, the hover slide `translateY(-100%)` with `0.4s cubic-bezier(0.165, 0.84, 0.44, 1)`, `cursor:pointer`, `Segoe UI, sans-serif`).

## Deviations (reviewer acceptance pending)

| ID | Material | Change | Why |
|---|---|---|---|
| D1 | No | Inline styles and the `<style>` block → `cpk-*` classes in `city-peak-card.css` with the same values; root resets so host CSS cannot leak in | Reusable, CSP-friendly, robust in a host page |
| D2 | No | The card fills its host; `min-height: 213px` (`--cpk-min-height`) keeps the slide-up working when the host has no height | The HTML Content visual always gives the measure a sized box |
| D3 | No | Card is focusable (`tabindex=0`, labelled by its dimension, described by the analysis); the analysis also slides up on keyboard focus and touch tap; Esc dismisses hover, focus and tap; inset 2 px focus outline; transitions off under reduced motion; forced-colors borders | Hover-only disclosure in the source |
| D4 | No | Semantic `article`/`h3`/`p` elements | Accessibility; identical pixels |
| D7 | No | The icon stroke and the Action tint read `--cpk-accent` (default `#4A9B9B`; the tint is `color-mix(in srgb, var(--cpk-accent) 12%, transparent)` after the source literal as a fallback) | The source repeats the literal teal in four places; an override of the accent recoloured only two of them. Default pixels unchanged |
| D5 | No | Below 150 px container width the peak value drops to 15 px and long values wrap | The source has no narrow rule; the report never renders it narrower than 184 px |
| D6 | No | Input is a typed yearly series; empty, duplicate-year or non-numeric series throw. `city: null` is the measure's “no city selected” (nothing is rendered); an input without the `city` member throws | The component never invents years, and an empty host is never an accident |

Source observations kept: **N1** a missing 2024 value is BLANK, which DAX compares as 0, so Livability/Affordability/Transit/Green Space report “Below historical peak” and Emissions reports “Meeting climate goals” (kept; test `missing 2024`). **N2** the current year is hard-coded to 2024 in the measures (`CALCULATE([…], 'City Metrics'[Year] = 2024)`; exposed as `currentYear`, default 2024), and the tooltip title is the literal “10-Year Analysis” whatever the number of years. Both are kept. `computePeakCardModel(input).warnings` names a series that ends in another year while `currentYear` is not given, a year without a row (N1) and a series that is not ten rows; the card is drawn as before. **N3** contrast: `#7D92A8` 8 px captions on `#0A1628` 5.65:1 and `#4A9B9B` 7 px “ACTION” on the action box (`#122636`) 4.76:1 pass AA by ratio, but 7–8 px text is below any comfortable reading size (computed; kept for fidelity). **N4** the HTML Content visual's own document styles are unknown; the reconstruction assumes a margin-free full-size body.

## Evidence (2026-12-09, Chromium via Playwright, Windows 11)

`python scripts/qa_fidelity_city_components.py --upstream <checkout at the pin> --only peak-card --evidence` → [`docs/evidence/vf-04-city/`](../../../docs/evidence/vf-04-city/) (`peak-card--*.png`, `report-*.json`). The DAX `RETURN` (`IF(NOT(ISBLANK(CurrentCity)), HTMLCard, BLANK())`) is evaluated with the model values; both sides rendered at 184 × 213, DPR 2:

| State | Pixels differing |
|---|---|
| Five dimensions, Larkhaven (base) and Marrowdale (declining) | 0.00 % each |
| Tied years, widest values (×2), missing 2024 | 0.00 % |
| Hover (Livability, Emissions) vs source hover | 0.00 % |
| Keyboard focus vs source hover | 3.97 % — only the added inset focus outline (D3) |
| Host page with hostile CSS, rest and hover | 0.00 % |

Demo page at 1440/1024/768/390/320 px × reduced motion on/off: no horizontal overflow, no content outside a card, no external requests or console errors, focus reveals the analysis, Esc dismisses it, nothing animates under reduced motion.

**NOT_RUN:** owner visual verdict; crop comparison with an author screenshot (page not captured upstream); Firefox/Safari; screen readers; macOS/Linux font rendering (Segoe UI falls back to the platform sans); Power BI rendering; adoption QA.

## Use

```html
<link rel="stylesheet" href="/components/fidelity/city-peak-card/city-peak-card.css">
<div id="card" style="width:184px;height:213px"></div>
<script type="module">
  import { mountPeakCard } from '/components/fidelity/city-peak-card/city-peak-card.mjs';
  mountPeakCard(document.querySelector('#card'), {
    dimension: 'emissions', city: 'Larkhaven',
    series: [{ year: 2015, value: 46.8 }, /* … one row per year … */ { year: 2024, value: 37.8 }],
  });
</script>
```

Do not use it for a metric without a ten-year history, or to compare cities (it describes one city's own best and worst years); keep the MIT notice with any copy.

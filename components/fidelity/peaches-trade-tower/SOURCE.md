# Peaches KPI Trade Tower — source adaptation (VF-04)

**Fidelity status:** `SOURCE_ADAPTATION_PENDING` (awaiting owner review) · **QA status:** `VISUALLY_CHECKED` (isolated Chromium, evidence below) · **Not** `SOURCE_FAITHFUL`, **not** `ADOPTED`.

## Source

| | |
|---|---|
| Work | *The World of Peaches* by Gus Bavia — page “Who Trades”, right-hand tower |
| Repository / pin | [gusbavia/the-world-of-peaches](https://github.com/gusbavia/the-world-of-peaches) @ `0692068e53acf75550c0290824f0fc0aa6090a8a` |
| Files | [`dax/Page-3---005---KPI-Trade-Tower.dax`](https://github.com/gusbavia/the-world-of-peaches/blob/0692068e53acf75550c0290824f0fc0aa6090a8a/dax/Page-3---005---KPI-Trade-Tower.dax) (complete markup and formulas), `html-components/Page-3---005---KPI-Trade-Tower.html`, `html-components/css/Page-3---005---KPI-Trade-Tower.css` |
| Licence | MIT, Copyright (c) 2026 Gus Bavia — [`LICENSE-the-world-of-peaches.txt`](./LICENSE-the-world-of-peaches.txt) |
| Reference size | 198 × 551 CSS px, measured in `docs/screenshots/trade.png` (box 4211,555 – 5000,2756 px at 3.994 px per canvas px) |
| External assets | None in the source measure (no fonts, images or CDN). Flags in the source are CSS drawings for ten real countries. |

## What was ported

Three hover rows and a ranking footer exactly as the measure builds them: **Trade penetration** (value, clock icon, delta text), **Untapped** (four largest producers with production share and export rate; rates below 5 % in `#C62828`), **Top exporter / importer** (name, optional flag, value per year) and **Top 3 / Global ranking** (position, name, value, share of the total). Every declaration of the `<style>` block and every inline style is kept (sizes, letter-spacing, 24 px side padding, `flex:1` rows, dividers, 0.5 s staggered fade-in at 0.05/0.15/0.25/0.35 s, 0.3 s tip fade). The formulas follow the DAX: trade-flow switch (import only when it is the sole selection), single-country mode (own penetration “x% / global%”, rank among all traders, rank rows *selected → #1 → #2*), `FORMAT` patterns `0%`, `0.0%`, `0.#`, `0.##`, `$…B/M/K`, the `SUBSTITUTE` name shortening, and the warm tip backgrounds `#F5EFE6` / `#F5F0E6`.

## Deviations (reviewer acceptance pending)

| ID | Material | Change | Why |
|---|---|---|---|
| D1 | No | Source CSS flags for ten named real countries are not ported; a caller may pass `flagUrl` per country (rendered 24 × 15 px, 8 px left margin, 3 px radius — the source flag box) | Data-specific; fictional demo countries have no flag upstream either |
| D2 | No | Font stack `system-ui, 'Segoe UI', sans-serif` instead of the declared `Jost, system-ui, sans-serif` (override with `--wtt-font`) | The measure never loads Jost, so the published report renders in the system font; naming system-ui first keeps that look even when the host page loads Jost |
| D3 | No | Inline styles → `wtt-*` classes, px → `calc(N * var(--u))` with `--u` = 1 px at 198 px width, max 1.6 px; tower keeps its aspect ratio | Reusable and scalable |
| D4 | No | Rows focusable; tips also on keyboard focus and touch tap; Esc closes; focus outline; no pointer cursor; animations and transition removed under reduced motion | Hover-only disclosure |
| D5 | No | Long names: producer and ranking names end with an ellipsis; beside the large top value the flag narrows first (24 to 16 px, as in the source), then the name wraps inside the card | The source overflows the card (see `compare-longLabels.png`) |
| D6 | No | The source `box-shadow` is omitted | It is clipped inside the Power BI visual and invisible in the published report |
| D7 | No | Semantic `section/article/h3/p/ol` elements | Accessibility; identical pixels |
| D8 | No | Input is a typed object (`flow`, global tonnes, producers, exporters, importers, optional `selectedCountry`); fewer than 4 producers or 3 traders throws, unless the option `sparse: true` (added 2026-12-25) asks for the rows there are | The component never invents rows. The measure prints blank rows there (`_G4N`, `_Exp3Raw` are BLANK: an empty name, "$M", "%"); `sparse` leaves them out and prints "–" and "$0/year" when nobody trades |
| D9 | No | Added, off by default: `ranking: 'distinct'` (single-country ranking without a repeated country) and a `warnings` list on the model. Neither changes the default output | N1 and N4: a caller could not see these cases from the outside |

Source observations kept: **N1** in single-country mode the ranking repeats a country when the selection is #1 or #2 (e.g. *2 Ostrel, 1 Veloria, 2 Ostrel*): `_RankRow2` and `_RankRow3` are always `_R1` and `_R2` (measure lines with `_RankRow2Pos = IF(_IsSingleCountry, "1", "2")`). Kept as the default; the model's `warnings` says when it happens and the input option `ranking: 'distinct'` (not in the source) lists the selected country and then the two best of the others; **N2** the “Untapped” export rate always uses export quantities, also in import mode; **N3** contrast below WCAG AA for small text: muted `#98989D` on white 2.87:1, export accent `#C96A3A` 3.75:1, import accent `#D4A86A` 2.19:1 (1.92:1 on its tip background) — override `--wtt-muted` / `--wtt-accent` where AA is required; **N4** a selected country without trade in the current flow is drawn with `$0`, `0K tonnes` and no rank (measure: `_SelVal` 0, `_SelRank` `BLANK()`; the port prints “#–” where `FORMAT(BLANK(), "0")` prints nothing). A misspelt name looks the same, so `computeTowerModel(input).warnings` names a selected country that is in none of the three lists, and the short form of a listed name (`USA`) throws, unless that form is itself listed (FAOSTAT has both "China" and "China, mainland"); what is drawn is unchanged; **N5** the measure's SUBSTITUTE chain gives "China" and "China, mainland" the same short form, so its ranking can print two rows under one name with different values. Kept; `warnings` names both countries as they are in the lists, and an entry in `aliases` tells them apart.

## Evidence (2026-12-09, Chromium 151.0.7922.34 via Playwright, Windows 11)

`python scripts/qa_fidelity_peaches_tower.py --upstream <checkout at the pin> --evidence` → [`docs/evidence/vf-04-tower/`](../../../docs/evidence/vf-04-tower/) ([`report.json`](../../../docs/evidence/vf-04-tower/report.json)). Upstream DAX `RETURN` evaluated with the same values, both rendered at 198 × 551 (DPR 2), 1 s after load:

| State | Pixels differing |
|---|---|
| Export flow, import flow, single country | 0.00 % |
| Hover on each of the three rows | 0.00 % |
| Host page with hostile CSS (`article{background:pink}`, `ol{list-style:decimal}`, `img{width:100%}` …) | 0.00 % |
| Long names | 10.2 % — intended (D5) |

A local side-by-side with the author's screenshot (not committed; it belongs to the upstream repository) shows the same font, hierarchy, spacing and colours; only the data differ. Demo page (`demo.html`) at 1440, 1024, 768, 390, 320 px with and without reduced motion: no horizontal overflow, no external requests, no console errors, focus reveals the tip, animations off under reduced motion.

**NOT_RUN:** owner visual verdict; Firefox/Safari; screen readers; macOS/Linux system-font rendering (the look depends on the system UI font, as in the source); Power BI; adoption QA.

## Use

```html
<link rel="stylesheet" href="/components/fidelity/peaches-trade-tower/peaches-trade-tower.css">
<div id="tower"></div>
<script type="module">
  import { mountTradeTower } from '/components/fidelity/peaches-trade-tower/peaches-trade-tower.mjs';
  mountTradeTower(document.querySelector('#tower'), {
    flow: 'export', globalProductionTonnes: 26.48e6, globalExportTonnes: 1.95e6, globalImportTonnes: 1.96e6,
    producers: [{ name: 'A', productionTonnes: 16.7e6, exportTonnes: 1.7e5 }, /* … at least 4 */],
    exporters: [{ name: 'B', valueUsd: 1.08e9, quantityTonnes: 6.9e5, flagUrl: '/flags/b.svg' }, /* … at least 3 */],
    importers: [/* … at least 3 when flow is 'import' */],
    // selectedCountry: { name: 'B', productionTonnes: 1.38e6 },
  });
</script>
```

Do not use it for a single KPI (use the KPI row) or for more than four producers / three ranks without re-checking the vertical rhythm; keep the MIT notice with any copy.

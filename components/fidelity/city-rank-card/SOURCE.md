# City Rank Card — source adaptation (VF-04)

**Fidelity status:** `SOURCE_ADAPTATION_PENDING` (awaiting owner review) · **QA status:** `VISUALLY_CHECKED` (isolated Chromium, evidence below) · **Not** `SOURCE_FAITHFUL`, **not** `ADOPTED`.

## Source

| | |
|---|---|
| Work | *City Sustainability Scorecard* by Gus Bavia — page “Ranking”, the five rank cards along the bottom |
| Repository / pin | [gusbavia/city-sustainability-scorecard](https://github.com/gusbavia/city-sustainability-scorecard) @ `87020be37c73b8b5e34c91407919987e55e75780` |
| Files | `dax/05-html-cards/Card-Rank---{Livability,Housing,Transit,Emissions,Green-Space}-HTML.dax`; rank measures `dax/09-ranking/Rank---*.dax`; YoY measures `dax/10-temporal-analysis/YoY---*.dax` |
| Licence | MIT, Copyright (c) 2026 Gus Bavia — [`../city-shared/LICENSE-city-sustainability-scorecard.txt`](../city-shared/LICENSE-city-sustainability-scorecard.txt) |
| Reference size | 180 × 184 — `src/Report/sections/003_Ranking/visualContainers/*_* Card Rank` (Livability 180 × 186) |
| External assets | None |
| Original preview | None (Ranking page not among the author's screenshots; NOT_RUN) |

## Inline script review

Each measure ends with a `<script>` (comment “JAVASCRIPT PARA CONTADOR ANIMADO”): an IIFE that finds `.rank-number-<suffix>` with `document.querySelector`, reads `data-target`, and every 20 ms (`setInterval`, 1 200 ms / 60 steps) sets `textContent = min(ceil(target / 60 · step), target)`, clearing the interval at the target. It makes no network request, uses no `eval`/`Function`, reads no other data and writes only that span's text. Risks: it queries the whole document (a second card of the same dimension would never animate) and it needs script execution inside the HTML Content visual. Ported as module code: `countUp()` (same step formula, injectable timer for tests) started by `mountRankCard` on its own card's span; skipped under `prefers-reduced-motion`; cancelled on `update`/`destroy`.

## What was ported

`computeRankCardModel` mirrors the measures: `CurrentRank` and `PreviousYearRank` = `RANKX(ALL(City), value, , DESC|ASC, DENSE)` (ascending for Emissions and Housing, as in `Rank - Emissions` / `Rank - Housing`; BLANK when the city has no value), `RankChange = previous − current`, the pill text `↑n` / `↓n` / `—` / `N/A` and colours (`#E6F3FF`/`#0066CC`, `#FFE6E6`/`#C75B5B`, `#F5F5F5`/`#999999`), and the score change `FORMAT([YoY] / [Avg], "+0.0%;-0.0%;0%")` shown only when both years exist and the average is not 0. Markup and styles are kept (42 px `#0066CC` rank with the `countUp` scale-in keyframes `cubic-bezier(0.34, 1.56, 0.64, 1)`, 11 px caption, `#f0f0f0` rule, 9 px uppercase labels, 13 px last-year rank, 11 px pill, 8 px percentage, blue “Rank Insights” slide-up).

## Deviations (reviewer acceptance pending)

| ID | Material | Change | Why |
|---|---|---|---|
| D1 | No | Inline script → module `countUp()` scoped to the card's own span; no inline script, no eval | Security policy; the source's document-wide query breaks with two cards |
| D2 | No | The static markup (`renderRankCard`) prints the final rank; the count-up starts from 0 only when mounted with motion allowed | Without script the source would show “#0” |
| D3 | No | Card focusable (labelled by caption and rank, described by the insights); insights on focus and touch tap; Esc dismisses; inset outline; reduced motion: no slide, no scale-in, no count-up | Hover-only disclosure |
| D4 | No | Styles to `crk-*` classes, tones by `data-tone`; root resets | No inline styles |
| D5 | No | Typed input: the selected city, year and every city's current/previous values; unknown city throws | Ranks need the whole field |
| D7 | No | Kept: the root is `content-box` with `height: 100%` plus padding, 24 px taller than its host (bottom clipped by the host as in the report) | Fidelity |
| D8 | No | The “#” and the number stay on one line; container rules for a host narrower than 146 px (the insights scroll) and 130 px (smaller rank, the percentage may wrap); `year` is optional; a card without a rank is named “…: no value”; the model's `warnings` name a selected city without a value and a value below zero | The source card has a fixed width of 180 px, where nothing changes |

Source observations kept: **N1** the percentage is the change in the *score* relative to the current score, not the change in rank. **N2** a missing previous rank prints “N/A” twice. **N3** with DENSE ranking, tied cities share a rank and the next rank is not skipped. **N5** a selected city without a value has a BLANK rank: `FORMAT(CurrentRank, "0")` is empty, so the card shows a bare “#” (in the source the counting script then writes “NaN”); a value below zero turns the sign of the percentage, because the measure divides `[YoY]` by the current average. Kept. **N4** contrast (computed): labels `#999999` 2.85:1 at 9 px; up pill 4.94:1, down pill 3.49:1, flat pill 2.61:1.

## Evidence (2026-12-09, Chromium via Playwright, Windows 11)

`python scripts/qa_fidelity_city_components.py --upstream <checkout at the pin> --only rank-card --evidence` → `docs/evidence/vf-04-city/rank-card--*.png`. The DAX `RETURN` is evaluated with the model's values; two explicit substitutions follow (`rank_reconstruct`): the inline script is removed (no upstream code runs) and its end state applied (span text = `data-target`). Screenshots at 180 × 184, DPR 2, after 1.8 s; hover by moving the mouse over the visible part. Results (`report-*.json`):

| State | Pixels differing |
|---|---|
| Five cards for Larkhaven and for Marrowdale, no previous year, tie (↑3), two-digit rank | 0.00 % each |
| Hover vs source hover | 0.00 % |
| Keyboard focus vs source hover | 3.27 % — only the added inset focus outline (D3) |
| Host page with hostile CSS, rest and hover | 0.00 % |

Demo page at 1440/1024/768/390/320 px × reduced motion: no horizontal overflow, no content outside a card, no external requests or errors, focus reveals the insights, Esc dismisses them, no transition or keyframe animation under reduced motion.

**NOT_RUN:** owner verdict; crop comparison; count-up frames compared with the source script (only its formula is tested in Node); Firefox/Safari; screen readers; Power BI.

## Use

```js
import { mountRankCard } from '/components/fidelity/city-rank-card/city-rank-card.mjs';
mountRankCard(host, { dimension: 'emissions', city: 'Larkhaven', year: 2024, cities: [{ name: 'Larkhaven', current: { emissions: 37.8 }, previous: { emissions: 39.4 } }, /* … every city … */] });
```

Give the host a height (184 px in the report) and `overflow: hidden`.

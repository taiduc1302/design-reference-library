# City notification panels — source adaptation (VF-04)

**Fidelity status:** `SOURCE_ADAPTATION_PENDING` (awaiting owner review) · **QA status:** `VISUALLY_CHECKED` (isolated Chromium, evidence below) · **Not** `SOURCE_FAITHFUL`, **not** `ADOPTED`.

One component family for three measures that draw the same 280 × 720 side panel (header with a count badge, up to three dark alert cards, a light summary card pinned to the bottom, staggered slide-in). This folder covers the “10-Year Insights Panel” (requested as `city-insights-panel`) and both notification panels (`city-notifications-panel`): they share every style and differ only in their VAR logic and copy.

## Source

| | |
|---|---|
| Work | *City Sustainability Scorecard* by Gus Bavia — right-hand panels opened from the bell icon |
| Repository / pin | [gusbavia/city-sustainability-scorecard](https://github.com/gusbavia/city-sustainability-scorecard) @ `87020be37c73b8b5e34c91407919987e55e75780` |
| Files | `dax/04-html-panels/Page-4---10-Year-Insights-Panel.dax`, `dax/04-html-panels/Notifications-Panel---Complete.dax`, `dax/04-html-panels/Page-2---Notifications-Panel.dax` (fragments in `html-components/`) |
| Licence | MIT, Copyright (c) 2026 Gus Bavia — [`../city-shared/LICENSE-city-sustainability-scorecard.txt`](../city-shared/LICENSE-city-sustainability-scorecard.txt) |
| Reference size | 280 × 720 — the size the measures hard-code. Containers: “10-Year Insights” 273.8 × 720 (page *Temporal Analysis*) and 278.9 × 720 (*10 Year Overview*); “Complete” 274.7 × 720 (*Executive Summary*); “Page 2” 273.3 × 720 (*Performance*) and 273.8 × 720 (*Ranking*) |
| External assets | None |
| Original preview | None: the panels are closed in the author's screenshots (opened by bookmarks); NOT_RUN |

## What was ported

`renderNotificationsPanel(view)` draws the shell with every declaration of the measures' `<style>` block and inline styles (gradient `#0F1C2E → #1A2942 → #0A1628`, 18/20/14 px header, 19 px title at −0.03 em, 11 px context, pill badge `#0066CC` or `#FF6B6B` with its shadow, 16 × 20 px card list with 10 px gap, cards `rgba(10,22,40,.6)` with 8 px radius, 12 px padding and `backdrop-filter: blur(10px)`, 13 px icons at stroke 2.5, 9/8/12/10 px type, light summary card with `margin-top: auto`, `slideInRight` 0.5 s with 0.1/0.3/0.5/0.7/0.9 s delays, `system-ui, sans-serif`). The three models mirror their VARs:

* **`computeInsightsPanelModel`** (10-Year Insights): 2015 → 2024 change per dimension, `BiggestTransformer` (largest absolute change, `SWITCH` order Livability, Housing, Transit, Green Space, Emissions), `IsGoodChange` (Housing/Emissions good when falling), `BaselineChange` (mean of the five raw values), per-dimension range over all years, `MostVolatile`; alerts at |change| > 5, |baseline| > 2, range > 8; “Progress/Concern”, “Improved/Worsened/Declined”, “rose/fell”, `FORMAT(…, "0.0")` and `"+0.0;-0.0"`.
* **`computeNotificationsModel`** (Complete, page 1, all cities): largest emissions rise, largest affordability fall and best livability across cities, each `TOPN(1, …)` then `MAXX` over ties (the alphabetically last city name wins a tie).
* **`computePage2NotificationsModel`** (page 2/3, one city): biggest year-on-year mover (> 2), baseline change (≠ 0, “to x pts”), strongest dimension (≥ 70) and the weakest dimension in the “Priority” card.

## Deviations (reviewer acceptance pending)

| ID | Material | Change | Why |
|---|---|---|---|
| D1 | No | Inline styles → `cnp-*` classes; the source's document-wide rules (`body,html{…}`, `*{overflow:hidden!important…}`, scrollbar hiding) are scoped to `.cnp`; root resets shield the panel from host CSS | The measure owned its whole document in Power BI; a component must not restyle its host |
| D2 | No | Tone colours by `data-tone` attributes instead of concatenated inline colours | No inline styles; same values |
| D3 | No | Semantic `section`/`header`/`h2`/`ul`/`li`/`h3`/`p`, panel labelled by its title | Accessibility; identical pixels |
| D4 | No | Width `--cnp-width` (280 px) with `max-width: 100%`, height `--cnp-height` (720 px); under 240 px container width the side padding narrows and the badge may wrap | The source is fixed-size |
| D5 | No | Reduced motion: cards appear without the slide-in; forced colours: outlines on panel, cards and badge | Accessibility |
| D6 | No | When nothing passes the thresholds the measures return bare text (“No long-term insights available”, “No notifications available”); here it is a `<p class="cnp-empty">` in the panel font (12 px `#3A4A5A`) | The bare text would render in the host's default font; not pixel-compared |
| D7 | No | Typed inputs. The insights model requires start- and end-year rows for every dimension (throws instead of computing with BLANK = 0); the page-1 model keeps the source's BLANK = 0 for a missing current or previous value | Never invent data where the source's result would be meaningless |

Source observations kept: **N1** every card sets `border-left: 3px solid <tone>` and then `border: 1px solid <tone 15 %>`, so the coloured left rule never shows (kept; visible in the evidence). **N2** the panels are 280 px wide in 273–279 px containers, so 1–6 px of the right edge are clipped in the report. **N3** in these panels a *falling* housing-affordability score counts as good, while the Page-4 peak cards treat a higher score as better. **N4** the baseline averages the raw emissions value (more emissions raise the baseline). **N5** “Complete” computes a transit insight (`InsightTop`, `InsightCity`, `InsightValue`) that is never displayed; a city with no previous-year value reports its whole current value as the change. **N6** contrast (computed over the gradient): card meta text at 40 % white 3.75–3.8:1 (8 px), body text 7.7–8.1:1, tone labels 6.0–10.5:1; white on the red badge 2.78:1, on the blue badge 5.57:1; summary text 8.29:1, its blue 5.07:1.

## Evidence (2026-12-09, Chromium via Playwright, Windows 11)

`python scripts/qa_fidelity_city_components.py --upstream <checkout at the pin> --only insights-panel,notifications-complete,notifications-page2 --evidence` → `docs/evidence/vf-04-city/{insights-panel,notifications-complete,notifications-page2}--*.png`. Each measure's RETURN string is evaluated with the model's VAR values (conditions, names, formatted numbers — listed in `insights_values`, `complete_values`, `page2_values`); the only further reconstruction step is the generic `html,body{margin:0;height:100%;background:#FFF}` page; screenshots at 280 × 720, DPR 2, after 1.8 s (entry animation finished):

| Measure | States | Pixels differing |
|---|---|---|
| 10-Year Insights | 2 trends, 3 trends, “All Cities”, long city name, hostile host CSS | 0.00 % each |
| Complete | 3 alerts, 1 alert, long city names, hostile host CSS | 0.00 % each |
| Page 2 | 2 insights, 1 insight (declining), “All Cities” 2023, hostile host CSS | 0.00 % each |

Demo page (three panels plus long-name and empty states) at 1440/1024/768/390/320 px × reduced motion: no horizontal overflow, no content outside a panel, no external requests or errors, no animation under reduced motion.

**NOT_RUN:** owner verdict; crop comparison (panels closed in the author's screenshots); the mid-animation frames; Firefox/Safari (`backdrop-filter` support); screen readers; Power BI.

## Use

```js
import { mountInsightsPanel, mountNotificationsComplete, mountPage2Notifications, renderNotificationsPanel } from '/components/fidelity/city-notifications-panel/city-notifications-panel.mjs';
mountPage2Notifications(host, { city: 'Larkhaven', year: 2024, current: { livability: 62.7, affordability: 34.6, transit: 69.2, emissions: 37.8, greenSpace: 41.3 }, previous: { /* … 2023 … */ } });
// or your own copy in the same shell:
host.innerHTML = renderNotificationsPanel({ title: 'Notifications', subtitle: 'Larkhaven • 2024', badge: { text: '1 alert', tone: 'red' },
  cards: [{ tone: 'amber', icon: 'warning', label: 'Warning', meta: '2024', title: 'Rents up', body: ['Affordability dropped ', { em: '-1.2 pts', tone: 'amber' }, '.'] }],
  footer: { icon: 'help', label: 'Quick Tips', title: 'Need help exploring?', body: ['…'] } });
```

Do not use it for more than three alerts (the panel has fixed height and clips), or for alerts that need an action button.

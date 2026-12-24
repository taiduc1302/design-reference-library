# Handoff — City Sustainability Scorecard ports (VF-04, branch `vf/04-city-components`)

Agent-to-agent note for the lead agent who owns the shared files. Nothing below has been applied to shared files; every port is committed in its own folder. Source: `gusbavia/city-sustainability-scorecard` @ `87020be37c73b8b5e34c91407919987e55e75780` (MIT, Copyright (c) 2026 Gus Bavia).

## What is in this branch

| Folder (`components/fidelity/…`) | Measures | Reference size | Mount export(s) | Fixture used for the gallery |
|---|---|---|---|---|
| `city-shared/` | helpers (FORMAT, TOPN ties, INT, safe SVG data URI, disclosure wiring), shared fictional data, demo chrome, **MIT licence copy** | — | — | — |
| `city-peak-card/` | `Page-4---*-Peak-Card` (5) | 184 × 213 | `mountPeakCard` | `BASE_PEAK_CARDS[0]` |
| `city-yoy-pill/` | `Page-4---*-YoY-Pill` (5) | 76 × 22 (SVG 90 × 28) | `mountYoyPill` | `PILL_STATES.good` |
| `city-trend-sparkline/` | `Page-4---Overall-Trend-Sparkline` | 76 × 22 (SVG 84 × 28) | `mountSparkline` | `SPARK_STATES.full` |
| `city-notifications-panel/` | `Page-4---10-Year-Insights-Panel`, `Notifications-Panel---Complete`, `Page-2---Notifications-Panel` (one shell; requested as `city-insights-panel` + `city-notifications-panel`) | 280 × 720 | `mountInsightsPanel`, `mountNotificationsComplete`, `mountPage2Notifications` | `INSIGHTS_STATES.three` |
| `city-radar/` | `Page-2---City-Performance-Radar-Elegant-HTML` | 515 × 508 | `mountRadar` | `BASE_RADAR` |
| `city-performance-insight/` | `Page-2---Insight---Performance-Analysis` | 471 × 210 | `mountPerformanceInsight` | `BASE_INSIGHT` |
| `city-dimension-card/` | `Page-2---Card---*-HTML` (5) + `Page-2---Card---Overall-Baseline-HTML` | 222 × 191 | `mountDimensionCard` | `BASE_CARDS[0]` |
| `city-rank-card/` | `Card-Rank---*-HTML` (5; inline count-up script reviewed and ported as module code) | 180 × 184 | `mountRankCard` | `BASE_RANK_CARDS[0]` |

Not ported (remaining from the brief): `Page-2---Overall-Performance-Card-HTML`, `Page-1---Ranking-Display-Gap` / `-Sparkline` / `-YoY-Display`, `Filter-Panel---Complete`.

Tests: `components/tests/fidelity-city-components.test.mjs` (node:test). Browser QA: `scripts/qa_fidelity_city_components.py --upstream <clone at the pin> [--only key,…] [--evidence]` (keys: `peak-card, yoy-pill, trend-sparkline, insights-panel, notifications-complete, notifications-page2, radar, performance-insight, dimension-card, rank-card`). Evidence: `docs/evidence/vf-04-city/` (`<key>--compare-*.png`, `<key>--demo-*.png`, `report-*.json`).

## Exact additions for shared files

### `package.json` → `scripts.test`
Append the test file to the `node --test` list:
```
components/tests/fidelity-city-components.test.mjs
```

### `catalog/visual-fidelity/patterns.json`
Append the eight objects of `catalog/visual-fidelity/fragments/city-components.json` → `entries` to `entries` (same schema as `peaches-trade-tower`; ids `city-peak-card`, `city-yoy-pill`, `city-trend-sparkline`, `city-notifications-panel`, `city-radar`, `city-performance-insight`, `city-dimension-card`, `city-rank-card`; all `SOURCE_ADAPTATION_PENDING` / `VISUALLY_CHECKED` / `PENDING_OWNER_REVIEW`). Differences from the Peaches entries that `scripts/validate_catalog.py` / `gallery/fidelity-model.mjs` may need to accept: `original_preview.kind = "NONE_AVAILABLE"` with `url: null` (no author screenshot shows these components), `evidence.reports` is a list and `evidence.changed_pixel_ratio_by_state` is added; there is no single `upstream_render` / `adaptation_render` pair. If the validator requires those keys, map `upstream_render`/`adaptation_render` to the first `paired_images` entry (each compare image stacks upstream, adaptation and difference).

### `gallery/fidelity.html` → `<head>`
```html
<link rel="stylesheet" href="../components/fidelity/city-peak-card/city-peak-card.css">
<link rel="stylesheet" href="../components/fidelity/city-yoy-pill/city-yoy-pill.css">
<link rel="stylesheet" href="../components/fidelity/city-trend-sparkline/city-trend-sparkline.css">
<link rel="stylesheet" href="../components/fidelity/city-notifications-panel/city-notifications-panel.css">
<link rel="stylesheet" href="../components/fidelity/city-radar/city-radar.css">
<link rel="stylesheet" href="../components/fidelity/city-performance-insight/city-performance-insight.css">
<link rel="stylesheet" href="../components/fidelity/city-dimension-card/city-dimension-card.css">
<link rel="stylesheet" href="../components/fidelity/city-rank-card/city-rank-card.css">
```

### `gallery/fidelity.mjs` → `LIVE`
```js
  async 'city-peak-card'() {
    const [{ mountPeakCard }, { BASE_PEAK_CARDS }] = await Promise.all([
      import('../components/fidelity/city-peak-card/city-peak-card.mjs'), import('../components/fidelity/city-peak-card/fixtures.mjs')]);
    const host = el('div', undefined, 'live-host live-host--narrow');
    host.style.cssText = 'width:184px;height:213px';
    mountPeakCard(host, BASE_PEAK_CARDS[0], { idPrefix: 'gallery-cpk' });
    return host;
  },
  async 'city-yoy-pill'() {
    const [{ mountYoyPill }, { PILL_STATES }] = await Promise.all([
      import('../components/fidelity/city-yoy-pill/city-yoy-pill.mjs'), import('../components/fidelity/city-yoy-pill/fixtures.mjs')]);
    const host = el('div', undefined, 'live-host live-host--narrow');
    for (const key of ['first', 'good', 'neutral', 'bad']) { const cell = el('div'); mountYoyPill(cell, PILL_STATES[key]); host.append(cell); }
    return host;
  },
  async 'city-trend-sparkline'() {
    const [{ mountSparkline }, { SPARK_ROWS }] = await Promise.all([
      import('../components/fidelity/city-trend-sparkline/city-trend-sparkline.mjs'), import('../components/fidelity/city-trend-sparkline/fixtures.mjs')]);
    const host = el('div', undefined, 'live-host live-host--narrow');
    for (const row of SPARK_ROWS) { const cell = el('div'); mountSparkline(cell, row); host.append(cell); }
    return host;
  },
  async 'city-notifications-panel'() {
    const [{ mountInsightsPanel }, { INSIGHTS_STATES }] = await Promise.all([
      import('../components/fidelity/city-notifications-panel/city-notifications-panel.mjs'), import('../components/fidelity/city-notifications-panel/fixtures.mjs')]);
    const host = el('div', undefined, 'live-host live-host--narrow');
    mountInsightsPanel(host, INSIGHTS_STATES.three, { idPrefix: 'gallery-cnp' });
    return host;
  },
  async 'city-radar'() {
    const [{ mountRadar }, { BASE_RADAR }] = await Promise.all([
      import('../components/fidelity/city-radar/city-radar.mjs'), import('../components/fidelity/city-radar/fixtures.mjs')]);
    const host = el('div', undefined, 'live-host');
    host.style.cssText = 'width:min(100%,515px);aspect-ratio:515/508';
    mountRadar(host, BASE_RADAR, { idPrefix: 'gallery-crd' });
    return host;
  },
  async 'city-performance-insight'() {
    const [{ mountPerformanceInsight }, { BASE_INSIGHT }] = await Promise.all([
      import('../components/fidelity/city-performance-insight/city-performance-insight.mjs'), import('../components/fidelity/city-performance-insight/fixtures.mjs')]);
    const host = el('div', undefined, 'live-host');
    mountPerformanceInsight(host, BASE_INSIGHT);
    return host;
  },
  async 'city-dimension-card'() {
    const [{ mountDimensionCard }, { BASE_CARDS }] = await Promise.all([
      import('../components/fidelity/city-dimension-card/city-dimension-card.mjs'), import('../components/fidelity/city-dimension-card/fixtures.mjs')]);
    const host = el('div', undefined, 'live-host live-host--narrow');
    host.style.cssText = 'width:222px;height:191px';
    mountDimensionCard(host, BASE_CARDS[0], { idPrefix: 'gallery-cdc' });
    return host;
  },
  async 'city-rank-card'() {
    const [{ mountRankCard }, { BASE_RANK_CARDS }] = await Promise.all([
      import('../components/fidelity/city-rank-card/city-rank-card.mjs'), import('../components/fidelity/city-rank-card/fixtures.mjs')]);
    const host = el('div', undefined, 'live-host live-host--narrow');
    host.style.cssText = 'width:180px;height:184px;overflow:hidden';
    mountRankCard(host, BASE_RANK_CARDS[0], { idPrefix: 'gallery-crk' });
    return host;
  },
```
(The `style.cssText` lines only size the host; drop them if `fidelity.css` gets matching host classes.) `gallery/fidelity.mjs` → `originalPreview()` must tolerate `original_preview.url === null` (show “No author screenshot of this component; see the paired DAX reconstruction”).

### `THIRD_PARTY_NOTICES.md`
Add under the gusbavia sources:
```
- gusbavia/city-sustainability-scorecard @ 87020be37c73b8b5e34c91407919987e55e75780 — MIT, Copyright (c) 2026 Gus Bavia.
  Adapted (markup, CSS values, SVG, formulas) in components/fidelity/city-*/ ; licence copy:
  components/fidelity/city-shared/LICENSE-city-sustainability-scorecard.txt. No media, fonts or icons from
  third-party icon sets were copied (inline Feather-style icon paths are part of the MIT DAX source).
```

### `docs/COMPONENT_PROVENANCE.md`
One row per folder above: source path(s) at the pin, MIT, “source adaptation, fictional data, SOURCE.md lists deviations D* and observations N*”, evidence `docs/evidence/vf-04-city/`.

### `components/README.md`
Under the fidelity section: the eight folders with their mount export(s), “each has SOURCE.md, demo.html, fixtures.mjs”, and the shared helper module `city-shared/city-shared.mjs`.

### `docs/VISUAL_FIDELITY_ROADMAP.md` — checkpoint text to append
```
## Checkpoint (2026-12-09, City ports) — branch `vf/04-city-components`
- VF-04 City: ported 8 component families (31 measures) from gusbavia/city-sustainability-scorecard @ 87020be:
  peak cards (5), YoY pills (5), overall trend sparkline, notification/insights panels (3 measures, one shell), radar,
  performance insight, dimension cards (6), rank cards (5; inline count-up script reviewed and ported as module code).
  All SOURCE_ADAPTATION_PENDING.
- QA: scripts/qa_fidelity_city_components.py — DAX RETURN reconstruction vs adaptation at the container size: 0.00 % in every
  base, hover and hostile-CSS state; keyboard-focus states differ only by the added inset outline (2.8-4.0 %; peak 3.97, dimension 2.82, rank 3.27).
  Demos pass at 1440/1024/768/390/320 × reduced motion. Node: fidelity-city-components.test.mjs.
- Open owner questions: YoY pill N1 (AllYearsYoY row-context makes every year tie in the published DAX — default
  follows the stated top-3 intent); raw '#' in the pill data URI does not load in Chromium.
- Remaining: Page-2 Overall Performance Card, Page-1 ranking cells (Gap, Sparkline, YoY display), Filter panel.
- NOT_RUN: owner verdict, crop comparisons (components not visible in the author screenshots), Firefox/Safari,
  screen readers, Power BI.
```

### Issue #12 checklist (owner/lead to post)
Same text as the checkpoint.

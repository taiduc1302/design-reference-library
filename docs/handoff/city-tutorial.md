# Handoff — City tutorial walkthrough (VF-04, branch `vf/04-city-tutorial`)

Agent-to-agent note for the lead agent who owns the shared files. Nothing below has been applied to shared files; the port is committed in its own folder. Source: `gusbavia/city-sustainability-scorecard` @ `87020be37c73b8b5e34c91407919987e55e75780` (MIT, Copyright (c) 2026 Gus Bavia). Licence copy already in `components/fidelity/city-shared/LICENSE-city-sustainability-scorecard.txt`.

## What is in this branch

| Path | Content |
|---|---|
| `components/fidelity/city-tutorial/city-tutorial.mjs` | `TUTORIALS`, `MEASURES`, `SOURCE`, `CANVAS`, `computeTutorialStep`, `renderTutorialStep`, `renderTutorialCard`, `arrowPoints`, `mountTutorial` |
| `components/fidelity/city-tutorial/city-tutorial.css` | scoped `ctu-*` styles (cards, dimming, arrow, buttons, bottom sheet, reduced motion, forced colours) |
| `components/fidelity/city-tutorial/{demo.html,demo.css,demo.mjs,fixtures.mjs}` | standalone demo over a neutral 1280 × 720 placeholder page (`?page=<key>&step=<n>&open=1`) |
| `components/fidelity/city-tutorial/SOURCE.md` | provenance, report reconstruction, deviations D1–D9, observations N1–N10, evidence, NOT_RUN |
| `components/tests/fidelity-city-tutorial.test.mjs` | Node tests (`node --test components/tests/fidelity-city-tutorial.test.mjs`) |
| `scripts/qa_fidelity_city_tutorial.py` | browser QA (`python scripts/qa_fidelity_city_tutorial.py --upstream <clone at the pin> [--evidence] [--only page-step,…]`) |
| `docs/evidence/vf-04-city-tutorial/` | quantized PNGs + `report.json` |
| `catalog/visual-fidelity/fragments/city-tutorial.json` | catalog entry (patterns.json schema) |

API:

```js
TUTORIALS[page] // page: 'executive-summary' | 'performance' | 'ranking' | 'temporal-analysis' | 'ten-year-overview'
  // { key, page, section, reachable, count, trigger: {x,y,w,h} | null, dim: {color, transparency, radius},
  //   steps: [{ n, group, measure, source, measureName, kicker, title, body, progress,
  //             visual: {x,y,w,h,z}, arrow: {x,y,w,h,angle,z} | null, buttons: [{kind, text, label, action, x,y,w,h,z}],
  //             target: {key, label, x,y,w,h} | null }] }
computeTutorialStep({ page, step })            // 1-based; adds the Back button (D4) on steps 2..7; throws on bad input
renderTutorialStep({ page, step }, { idPrefix, layout: 'canvas' | 'sheet' })  // static markup
mountTutorial(target, { page, step?, onClose?, onStep?, targetsFor?, trigger?, layout?: 'auto'|'canvas'|'sheet', idPrefix?, focus? })
  // -> { next(), prev(), goTo(n), close(reason?), destroy(), step, isOpen, element }
```

## Exact additions for shared files

### `package.json` → `scripts.test`
Append to the `node --test` list:
```
components/tests/fidelity-city-tutorial.test.mjs
```

### `catalog/visual-fidelity/patterns.json`
Append the single object of `catalog/visual-fidelity/fragments/city-tutorial.json` → `entries` to `entries` (id `city-tutorial`, `SOURCE_ADAPTATION_PENDING` / `VISUALLY_CHECKED` / `PENDING_OWNER_REVIEW`). Same shape as the `city-*` entries from `fragments/city-components.json` (list-valued `evidence.reports`, `evidence.changed_pixel_ratio_by_state`), plus `original_preview.kind = "AUTHOR_SCREENSHOT"` with the pinned GitHub URL of `docs/screenshots/temporal-analysis.png` (loaded only on click by the gallery, as for VF-05) and `evidence.crop_comparison`. If the validator requires `upstream_render` / `adaptation_render`, map them to `docs/evidence/vf-04-city-tutorial/compare-card-temporal-analysis-3.png` (the sheet stacks upstream, adaptation, difference).

### `gallery/fidelity.html` → `<head>`
```html
<link rel="stylesheet" href="../components/fidelity/city-tutorial/city-tutorial.css">
```

### `gallery/fidelity.mjs` → `LIVE`
A 1280 × 720 stand-in page scaled into the card, the tutorial attached over it (opens on the Temporal page at step 3, the step in the author screenshot; the gallery's own button reopens it):
```js
  async 'city-tutorial'() {
    const [{ mountTutorial }, { placeholderRegions }] = await Promise.all([
      import('../components/fidelity/city-tutorial/city-tutorial.mjs'), import('../components/fidelity/city-tutorial/fixtures.mjs')]);
    const wrap = el('div', undefined, 'live-host');
    wrap.style.cssText = 'position:relative;width:100%;aspect-ratio:16/9;overflow:hidden;border-radius:12px;background:#F3F5F8';
    const page = el('div');
    page.style.cssText = 'position:absolute;left:0;top:0;width:1280px;height:720px;transform-origin:0 0';
    for (const r of placeholderRegions('temporal-analysis')) {
      const box = el('div', r.label);
      box.style.cssText = `position:absolute;left:${r.x}px;top:${r.y}px;width:${r.w}px;height:${r.h}px;box-sizing:border-box;border:1px dashed #B8C3CF;border-radius:10px;background:#E9EDF2;font:500 13px/1.3 system-ui,sans-serif;color:#4D5D6E;padding:8px`;
      page.append(box);
    }
    const host = el('div');
    host.style.cssText = 'position:absolute;inset:0;pointer-events:none';
    wrap.append(page, host);
    const button = el('button', 'Open tutorial', 'live-button');
    button.type = 'button';
    let handle = null;
    const open = (step = 1, focus = true) => { handle?.destroy(); handle = mountTutorial(host, { page: 'temporal-analysis', step, trigger: button, layout: 'auto', focus }); };
    button.addEventListener('click', () => open());
    new ResizeObserver(() => { page.style.transform = `scale(${wrap.clientWidth / 1280})`; }).observe(wrap);
    queueMicrotask(() => open(3, false)); // shown at step 3 (the author screenshot's step) without taking focus
    const outer = el('div');
    outer.append(button, wrap);
    return outer;
  },
```
The initial open uses `focus: false` so the gallery page does not jump; the button reopens it with focus moved into the dialog. `live-button` stands for whatever button class the gallery uses. In cards narrower than 1000 px the tutorial uses the bottom sheet (fixed to the viewport, D6) — acceptable for the gallery, or pass `layout: 'canvas'` to keep it inside the card.

### `THIRD_PARTY_NOTICES.md`
No new source: the existing gusbavia/city-sustainability-scorecard line covers `components/fidelity/city-*/`. Append to its "Adapted" list: `components/fidelity/city-tutorial/ (dax/02-tutorial-walkthrough/*.dax and the report's tutorial groups/bookmarks; button images are the report's own SVG data URIs)`.

### `docs/COMPONENT_PROVENANCE.md`
One row: `components/fidelity/city-tutorial/` — `dax/02-tutorial-walkthrough/Tutorial-Page-{1..4}---*.dax` (23) + `src/Report/sections/00{1..5}_*/visualContainers` tutorial groups + `src/Report/bookmarks/*Tutorial*` at the pin; MIT; "source adaptation, no data, SOURCE.md lists deviations D1–D9 and observations N1–N10"; evidence `docs/evidence/vf-04-city-tutorial/`.

### `components/README.md`
Under the fidelity section: `city-tutorial/` — `mountTutorial` (dialog over a 1280 × 720 page shell; bottom sheet below 1000 px), `renderTutorialStep`, `TUTORIALS`; has SOURCE.md, demo.html, fixtures.mjs.

### `README.md`
Nothing required; if the fidelity list names City ports, add "tutorial walkthrough (23 steps, 5 pages)".

### `tests/fidelity.test.mjs`
Nothing required unless it enumerates `patterns.json` ids with expected evidence files; then add `city-tutorial` → `docs/evidence/vf-04-city-tutorial/report.json`.

### `docs/VISUAL_FIDELITY_ROADMAP.md` — checkpoint text to append
```
## Checkpoint (2026-12-09, City tutorial) — branch `vf/04-city-tutorial`
- VF-04 City: tutorial walkthrough ported (components/fidelity/city-tutorial): all 23 dax/02-tutorial-walkthrough measures
  plus the report behaviour of the five pages with tutorial groups (Background Filter dimming, card positions, triangleRight
  arrows, CLOSE/NEXT/Start/Finish image buttons from their sourceUrl SVGs, bookmark sequence). Dialog semantics, focus
  move/trap/return, Esc, arrow keys, added Back (keyboard-revealed), reduced motion, forced colours; bottom sheet below 1000 px
  (D6, material). SOURCE_ADAPTATION_PENDING.
- QA: scripts/qa_fidelity_city_tutorial.py — 35 page steps: DAX reconstruction vs adaptation 0.00 % each (cards); with buttons,
  arrow and dimming 0.00 % each (compositions); crop vs temporal-analysis.png: geometry within 3 px (arrow drawn ~1 px off by
  Power BI), masked text-AA diff ~10 %; behaviour, hostile CSS, widths 1440-320 x motion, shell attachment: 0 failures.
- NOT_RUN: owner verdict, Firefox/Safari, screen readers, real touch devices, Power BI rendering of other steps.
```

## Attaching to the City page shell

The shell (`components/fidelity/city-dashboard/`, not modified here) renders the 1280 × 720 page inside `.cty__stage` and re-renders its target with `replaceChildren`, and its `.cty` root has `container-type: inline-size` (layout containment: a `position: fixed` descendant would be fixed to `.cty`, not the viewport). So the tutorial host must live **next to** the dashboard target, not inside it:

```html
<div class="shell" style="position:relative;width:min(100%,1920px)">   <!-- 1920 px: the shell caps its scale at 1.5 -->
  <div id="dash"></div>
  <div id="tutorial-host" style="position:absolute;left:0;top:0;width:100%;aspect-ratio:16/9;pointer-events:none"></div>
</div>
```
```js
import { mountExecutiveSummary } from '.../city-dashboard/city-dashboard.mjs';
import { mountTutorial } from '.../city-tutorial/city-tutorial.mjs';
const SHELL_TARGETS = { 'filter-icon': 'filter', 'kpi-cards': 'livability', 'metric-tiles': 'tiles', 'view-toggle': 'toggle', 'page-navigator': 'nav' };
let tutorial = null;
mountExecutiveSummary(dash, input, {
  onAction(action) {                       // the shell's Tutorial button emits onAction('tutorial', null)
    if (action !== 'tutorial' || tutorial?.isOpen) return;
    tutorial = mountTutorial(host, {
      page: 'executive-summary',            // the page key of the shell page being shown
      trigger: dash.querySelector("[data-action='tutorial']"),
      targetsFor: (step) => (step.target ? dash.querySelector(`[data-visual='${SHELL_TARGETS[step.target.key]}']`) : null),
    });
  },
});
```
At ≥ 1000 px the host is exactly the scaled canvas, so every card, arrow and button lands at its report position over the shell; below 1000 px the shell stacks and the tutorial opens as a bottom sheet. This exact wiring is exercised by the QA (section 5: arrow next to the shell's filter icon at 1280 px, sheet at 768 px, Esc returns focus to the shell's Tutorial button). When other City pages get shells, map their `data-visual` keys to the `target.key`s listed in `TUTORIALS[page].steps[*].target`.

## Open questions for the owner

1. D6 (material): bottom sheet below 1000 px instead of the scaled canvas — accept?
2. N1/N2: keep the source's inconsistent step labels ("Step 5 of 6") and progress widths verbatim (current), or correct them?
3. N4: the 10 Year Overview groups are unreachable upstream; keep `ten-year-overview` in `TUTORIALS` (current, `reachable: false`) or drop it?
4. D4: the Back control is invisible in the canvas for pointer users (keyboard-revealed) — acceptable, or show it always (changes the source look)?

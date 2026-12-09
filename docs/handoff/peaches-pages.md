# VF-05 handoff: shared-file additions for the Peaches report pages

Branch `vf/05-peaches-pages` (local, not pushed). VF-05 Peaches did **not** edit shared files. Apply the additions below when merging (owner or integrating agent). Provenance, deviations and evidence: [`components/fidelity/peaches-dashboard/SOURCE.md`](../../components/fidelity/peaches-dashboard/SOURCE.md); machine-readable entry: [`catalog/visual-fidelity/fragments/peaches-pages.json`](../../catalog/visual-fidelity/fragments/peaches-pages.json).

Files added by this branch: `components/fidelity/peaches-dashboard/**`, `components/tests/fidelity-peaches-dashboard.test.mjs`, `scripts/qa_fidelity_peaches_pages.py`, `scripts/qa_peaches_pages_registry.py`, `docs/evidence/vf-05-peaches/**`, `catalog/visual-fidelity/fragments/peaches-pages.json`, this file. Changed (additively, existing behaviour kept): `scripts/dax_eval.py` (opt-in `scoped=True`, prefix `NOT`, exponent literals, `#`/`,` FORMAT digits, generated tables, a few scalar functions; the eager `^` evaluation that could overflow is now lazy — same results).

## 1. `package.json` - add the test file to `scripts.test`

Append to the `node --test …` list:

```
components/tests/fidelity-peaches-dashboard.test.mjs
```

## 2. `catalog/visual-fidelity/patterns.json` - merge one entry

Copy the object in `entries[]` of `catalog/visual-fidelity/fragments/peaches-pages.json` (`peaches-report-pages`, `"kind": "page"`, `SOURCE_ADAPTATION_PENDING` / `VISUALLY_CHECKED` / `PENDING_OWNER_REVIEW`) into `patterns.json` `entries[]`. Its evidence report (`docs/evidence/vf-05-peaches/report.json`) has `upstream.commit` = the pin and `upstream.path` = `src/Report/sections`, which is one of `source.paths`.

`tests/fidelity.test.mjs`: the entry is a page like `city-executive-summary`; if a test still requires every source path to be an `html_components`/`css_files` path of the inventory or a port in `template-catalog.json`, apply the same `kind === 'page'` exception the City page uses.

## 3. `gallery/*` - LIVE mount in the fidelity gallery

The page needs four stylesheets and one module (no network):

```html
<link rel="stylesheet" href="../components/fidelity/fonts/fonts.css">
<link rel="stylesheet" href="../components/fidelity/peaches-kpi-row/peaches-kpi-row.css">
<link rel="stylesheet" href="../components/fidelity/peaches-trade-tower/peaches-trade-tower.css">
<link rel="stylesheet" href="../components/fidelity/peaches-dashboard/peaches-dashboard.css">
```

```js
import { mountPeachesDashboard } from '../components/fidelity/peaches-dashboard/peaches-dashboard.mjs';
import { REPLICA } from '../components/fidelity/peaches-dashboard/fixtures.mjs';
// LIVE: the four report pages share one mount; the sidebar switches pages.
const handle = mountPeachesDashboard(container, { ...REPLICA, page: 'Overview' }, { onAction: (a, p) => {} });
// handle.update({ page: 'Trade' }); handle.destroy();
```

Original previews: `docs/screenshots/overview.png`, `trade.png`, `production.png` at the pinned raw URL (`https://raw.githubusercontent.com/gusbavia/the-world-of-peaches/0692068e53acf75550c0290824f0fc0aa6090a8a/docs/screenshots/<name>.png`), loaded only when the reader asks (hero photography); not vendored.

## 4. `README.md` - row for the source-first table

```
| [The World of Peaches — report pages](components/fidelity/peaches-dashboard/SOURCE.md) | gusbavia/the-world-of-peaches @ `0692068` (MIT) | `SOURCE_ADAPTATION_PENDING` | `VISUALLY_CHECKED` (Chromium; [evidence](docs/evidence/vf-05-peaches/)) |
```

and in the commands paragraph: `Peaches pages QA: python scripts/qa_fidelity_peaches_pages.py --upstream <clone> [--evidence] [--only <measure keys>,page,behaviour]`.

## 5. `docs/VISUAL_FIDELITY_ROADMAP.md` - checkpoint text

```
## Checkpoint (2026-12-09) — branch `vf/05-peaches-pages` (local, not pushed)
- **VF-05 Peaches done (pending owner review):** `components/fidelity/peaches-dashboard/` — Overview, Trade, Production, Tabular View and Welcome as page templates at their report geometry (abs boxes + z from report-layouts/peaches.json), page frame redrawn from the background rasters, sidebar navigator, Year and Continent/Country dropdown slicers, metric / trade-flow / production / view slicers, every HTML measure on those pages ported from DAX (KPI row and tower reused), fictional 79-country dataset with a REPLICA state matching the author screenshots. Shape maps replaced by a tile-map placeholder (world-countries*.json has no licence/provenance).
- **Tests run:** `node --test components/tests/fidelity-peaches-dashboard.test.mjs` (8 pass); `npm test` (97 pass) and the three validators; `python scripts/qa_fidelity_peaches_pages.py --upstream <clone> --evidence` → 0 failures: 63/72 measure pairs 0.00 % (rest: KPI source label, long-label wrapping — documented), pages vs author screenshots 2.46 / 2.02 / 2.78 % (Overview / Trade / Production, masked), frames vs page backgrounds ≤ 0.23 %, 17 behaviour checks, hostile CSS 0.0 %, 40 viewport checks. Evidence `docs/evidence/vf-05-peaches/`.
- **NOT_RUN:** owner verdict; Firefox/Safari; screen readers; Power BI rendering; tutorial overlays; Tabular View / Welcome vs screenshot (none published); City QA rerun after the additive dax_eval.py changes (unchanged path by inspection).
- **Material deviations awaiting decision:** D1 (media → original art), D2 (shape maps → tile map), D4 (stacked layout < 1000 px), D13 (Welcome cover branding/media replaced).
- **Next action:** merge the shared-file additions in `docs/handoff/peaches-pages.md`; owner review of the four material deviations.
```

## 6. `THIRD_PARTY_NOTICES.md` - row for the adapted-code table

```
| `components/fidelity/peaches-dashboard/*` | gusbavia/the-world-of-peaches @ `0692068e53acf75550c0290824f0fc0aa6090a8a`: `dax/Page-{0,1,2,3,4}---*.dax`, `src/Report/sections/*/visualContainers/*/config.json`, `src/Model/tables/*.tmdl`, `src/StaticResources/RegisteredResources/Peach.Theme*.json`, `Page_*.png` (geometry and colours measured only) | MIT, Copyright (c) 2026 Gus Bavia — `components/fidelity/peaches-dashboard/LICENSE-the-world-of-peaches.txt` | Measure markup/styles ported to JS templates with escaping; chart scripts ported; page backgrounds redrawn; photos, videos, flags, event emblem and `world-countries*.json` not copied (original art / tile-map placeholder) |
```

## 7. `docs/COMPONENT_PROVENANCE.md` and `components/README.md`

Add `components/fidelity/peaches-dashboard/` to the fidelity-port list with: source as above; status `SOURCE_ADAPTATION_PENDING` / `VISUALLY_CHECKED`; entry points `renderPeachesPage`, `mountPeachesDashboard`, `renderVisual`, `computePage`; it reuses `peaches-kpi-row` and `peaches-trade-tower` unchanged.

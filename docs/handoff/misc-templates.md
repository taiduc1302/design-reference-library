# Handoff — misc template ports (VF-04, branch `vf/04-peaches-tutorial-ranking-cells`)

Agent-to-agent note for the lead who owns the shared files. Nothing below has been applied to shared files; every port is committed in its own folder. Sources: `gusbavia/the-world-of-peaches` @ `0692068e53acf75550c0290824f0fc0aa6090a8a` and `gusbavia/city-sustainability-scorecard` @ `87020be37c73b8b5e34c91407919987e55e75780` (both MIT, Copyright (c) 2026 Gus Bavia; HEAD and clean tree verified before every QA run).

## What is in this branch

| Folder / file | Measures | Reference size | Mount / render exports | Gallery fixture |
|---|---|---|---|---|
| `components/fidelity/peaches-tutorial/` | `dax/Page-{1..4}---Tutorial-Guide.dax` (+ theme “How to Read” / “Close Icon” art, press measures 003.1 / 004.1, bookmarks Tutorial/Close 1–4) | 1011.72 × 598.52, 1010 × 598, 1011 × 598, 978.82 × 550 | `mountTutorialGuide(host, key|guide, {trigger|triggerHost})`, `renderTutorialGuide`, `renderHowToReadButton`, `computeTutorialModel` | `'overview'` (+ `'tabular'`) |
| `components/fidelity/city-ranking-cells/` | `Page-1---Ranking-Display-Gap`, `-Display-Sparkline`, `-YoY-Display` | 77 × 22 (SVG 240 × 75 / 84 × 22) | `mountRankingCell(td, 'gap'|'yoy'|'sparkline', input)`, `render*CellImage`, `render*Cell` (data URI), `*CellSvg`, `compute*Model` | `RANKING_ROWS` |
| `components/fidelity/peaches-test-donut/` | `_Test-Donut-SVG` (author's test; P3) | 400 × 400 | `mountTestDonut`, `renderTestDonut`, `donutSvg`, `computeDonutModel` | `DONUT_BASE` |
| `components/fidelity/city-shared/metric-image.mjs` (new file; `city-shared.mjs` untouched) | `Field-Parameter---Icon-URL` (selection logic only) | — | `selectMetricImage(order, images?)`, `metricForParameterOrder`, `METRIC_PLACEHOLDERS` | — |

Each folder has `SOURCE.md` (helper: `city-shared/SOURCE-metric-image.md`) and an MIT licence copy. Fidelity status of all four: `SOURCE_ADAPTATION_PENDING`.

Tests: `node --test components/tests/fidelity-misc-templates.test.mjs` (25 tests). Browser QA: `python scripts/qa_fidelity_misc_templates.py --peaches <clone> --city <clone> [--only tutorial,ranking,donut] [--evidence]`. Evidence: `docs/evidence/vf-04-misc/` (`<key>--compare-*.png`, `<key>--demo-*.png`, `ranking--metric-placeholders.png`, `report.json` with `upstream.*.commit`). Catalog fragment: `catalog/visual-fidelity/fragments/misc-templates.json`.

`scripts/dax_eval.py` is **not** modified: the QA script subclasses `DaxEval` locally for column-0-only `VAR`/`RETURN` (measures with nested `VAR … RETURN` inside `ADDCOLUMNS`), `INT`, and operator-by-operator arithmetic. If the integrated `dax_eval.py` already provides these, the subclass can be dropped later; it is compatible either way.

## Results (Chromium 151, Windows 11; details in each `SOURCE.md`)

Full run: `python scripts/qa_fidelity_misc_templates.py --peaches <clone> --city <clone> --evidence` → **0 failures** (report `docs/evidence/vf-04-misc/report.json`).

| Component | DAX reconstruction pairs | Result | Other checks |
|---|---|---|---|
| `peaches-tutorial` | 19 (4 guides, 4 scrolled, 3 item hovers, 2 close hovers, 1 keyboard focus, 2 hostile CSS, 1 declared fonts, 2 trigger states) | 0.00 % each; focus 0.03 % (added outline only) | demo 5 widths × reduced motion: open/focus/Tab cycle/Esc/return focus/inert/forced colours PASS; container 16 px vs 11pt sensitivity 1.91 % / 2.35 % (observation) |
| `city-ranking-cells` | 59 (8 rows × 3 cells, 11 edge states × 3 − 1, 4 intrinsic/still, 1 hostile) + 1 BLANK | 0.00 % each; decoded SVG text identical to the measures in all cases | raw `#` URI naturalWidth 0 vs 240 encoded; demo PASS |
| `peaches-test-donut` | 6 (source numbers with/without fonts, 3 other inputs, hostile) | 0.00 % each | demo PASS |
| `city-shared/metric-image.mjs` | — | SWITCH order parsed from the DAX = `METRIC_PARAMETER_ORDER` | placeholders rendered once (evidence) |

Node: `node --test components/tests/fidelity-misc-templates.test.mjs` → 25/25 pass; `npm test` (existing list) 157/157; `validate_catalog.py`, `validate_components.py` OK.

## Exact additions for shared files

### `package.json` → `scripts.test`
Append to the `node --test` list:
```
components/tests/fidelity-misc-templates.test.mjs
```

### `catalog/visual-fidelity/patterns.json`
Append the four objects of `catalog/visual-fidelity/fragments/misc-templates.json` → `entries` to `entries` (ids `peaches-tutorial`, `city-ranking-cells`, `peaches-test-donut`, `city-metric-image`; all `"kind": "component"`, `SOURCE_ADAPTATION_PENDING`, `PENDING_OWNER_REVIEW`). Same shape as the City component entries (`original_preview.kind = "NONE_AVAILABLE"`, `evidence.reports` list, `evidence.changed_pixel_ratio_by_state`). Differences the validator/gallery may need to accept: `peaches-tutorial.upstream_reconstruction.size_css_px` is an object per guide; `peaches-tutorial.source.related_paths`; `city-ranking-cells.evidence.svg_text_equal_all`; `city-metric-image` has `qa_status: "NOT_VISUALLY_CHECKED"`, no `paired_images`, `upstream_reconstruction.size_css_px: null`, one material deviation (placeholder art instead of hot-linked photographs).

### `catalog/visual-fidelity/template-catalog.json` (or `scripts/catalog_templates.py` port map)
Set `port` for:
```
Page-1---Tutorial-Guide, Page-2---Tutorial-Guide, Page-3---Tutorial-Guide, Page-4---Tutorial-Guide -> components/fidelity/peaches-tutorial/
Page-1---Ranking-Display-Gap, Page-1---Ranking-Display-Sparkline, Page-1---Ranking-YoY-Display -> components/fidelity/city-ranking-cells/
_Test-Donut-SVG -> components/fidelity/peaches-test-donut/
Field-Parameter---Icon-URL -> components/fidelity/city-shared/metric-image.mjs (selection logic only; media not ported)
```
(9 templates; `summary.ported` +9.)

### `gallery/fidelity.html` → `<head>`
```html
<link rel="stylesheet" href="../components/fidelity/peaches-tutorial/peaches-tutorial.css">
<link rel="stylesheet" href="../components/fidelity/city-ranking-cells/city-ranking-cells.css">
<link rel="stylesheet" href="../components/fidelity/peaches-test-donut/peaches-test-donut.css">
```
(`components/fidelity/fonts/fonts.css` is needed for the page-4 guide title and the donut's declared faces; the gallery already loads it for the Peaches entries.)

### `gallery/fidelity.mjs` → `LIVE`
```js
  async 'peaches-tutorial'() {
    const { mountTutorialGuide } = await import('../components/fidelity/peaches-tutorial/peaches-tutorial.mjs');
    const host = el('div', undefined, 'live-host live-host--wide');
    host.style.cssText = 'position:relative;height:600px;background:#F5F5F4;overflow:hidden';
    const slot = el('div');
    const wrap = el('div');
    wrap.append(slot, host);
    mountTutorialGuide(host, 'overview', { triggerHost: slot, idPrefix: 'gallery-wpt', open: false });
    return wrap;
  },
  async 'city-ranking-cells'() {
    const [{ mountRankingCell }, { RANKING_ROWS }] = await Promise.all([
      import('../components/fidelity/city-ranking-cells/city-ranking-cells.mjs'), import('../components/fidelity/city-ranking-cells/fixtures.mjs')]);
    const host = el('div', undefined, 'live-host live-host--narrow');
    for (const row of RANKING_ROWS.slice(0, 4)) {
      const line = el('div'); line.style.cssText = 'display:flex;gap:8px;align-items:center';
      for (const kind of ['sparkline', 'yoy', 'gap']) { const cell = el('div'); mountRankingCell(cell, kind, row); line.append(cell); }
      host.append(line);
    }
    return host;
  },
  async 'peaches-test-donut'() {
    const [{ mountTestDonut }, { DONUT_BASE }] = await Promise.all([
      import('../components/fidelity/peaches-test-donut/peaches-test-donut.mjs'), import('../components/fidelity/peaches-test-donut/fixtures.mjs')]);
    const host = el('div', undefined, 'live-host live-host--narrow');
    mountTestDonut(host, DONUT_BASE, { idPrefix: 'gallery-wtd' });
    return host;
  },
```

### `THIRD_PARTY_NOTICES.md` → table rows
```
| `components/fidelity/peaches-tutorial/*.{mjs,css}` | gusbavia/the-world-of-peaches @ 0692068e53acf75550c0290824f0fc0aa6090a8a: `dax/Page-{1..4}---Tutorial-Guide.dax`, theme image presets “How to Read” / “Close Icon” (`src/StaticResources/RegisteredResources/Peach.Themee8249776197099797.json`), `dax/Page-0---0031---How-to-Read-Hover.dax`, `dax/Page-0---0041---Close-Icon-Hover-SVG.dax` | MIT, Copyright (c) 2026 Gus Bavia — `components/fidelity/peaches-tutorial/LICENSE-the-world-of-peaches.txt` | Copy/markup/styles kept; scoped classes; dialog semantics; Google Fonts → vendored OFL files. Full list: `components/fidelity/peaches-tutorial/SOURCE.md` |
| `components/fidelity/city-ranking-cells/*.{mjs,css}` | gusbavia/city-sustainability-scorecard @ 87020be37c73b8b5e34c91407919987e55e75780: `dax/09-ranking/Page-1---Ranking-Display-Gap.dax`, `dax/06-html-visuals/Page-1---Ranking-Display-Sparkline.dax`, `dax/09-ranking/Page-1---Ranking-YoY-Display.dax` | MIT, Copyright (c) 2026 Gus Bavia — `components/fidelity/city-ranking-cells/LICENSE-city-sustainability-scorecard.txt` | Model logic in JS, encoded data URIs, alt text, reduced-motion end state. Full list: `components/fidelity/city-ranking-cells/SOURCE.md` |
| `components/fidelity/peaches-test-donut/*.{mjs,css}` | gusbavia/the-world-of-peaches @ 0692068…: `dax/_Test-Donut-SVG.dax` (author's test) | MIT, Copyright (c) 2026 Gus Bavia — `components/fidelity/peaches-test-donut/LICENSE-the-world-of-peaches.txt` | Parameterised dash arrays, text alternative. Full list: `components/fidelity/peaches-test-donut/SOURCE.md` |
| `components/fidelity/city-shared/metric-image.mjs` | gusbavia/city-sustainability-scorecard @ 87020be…: `dax/03-field-parameters/Field-Parameter---Icon-URL.dax` (selection logic only) | MIT, Copyright (c) 2026 Gus Bavia — `components/fidelity/city-shared/LICENSE-city-sustainability-scorecard.txt` | Hot-linked photographs not copied or requested; original placeholder glyphs. See `components/fidelity/city-shared/SOURCE-metric-image.md` |
```

### `docs/COMPONENT_PROVENANCE.md` and `components/README.md`
One line each, same pattern as the City components:
```
- `components/fidelity/peaches-tutorial/` — VF-04 source adaptation of the four Peaches “How to read” guides (dialog, trigger, close icon). SOURCE_ADAPTATION_PENDING. Provenance: SOURCE.md.
- `components/fidelity/city-ranking-cells/` — VF-04 source adaptation of the City Page-1 ranking cells (gap, sparkline, YoY). SOURCE_ADAPTATION_PENDING. Provenance: SOURCE.md.
- `components/fidelity/peaches-test-donut/` — VF-04 port of the author's `_Test Donut SVG` draft (P3). SOURCE_ADAPTATION_PENDING. Provenance: SOURCE.md.
- `components/fidelity/city-shared/metric-image.mjs` — selection logic of `Field Parameter - Icon URL`; caller images, placeholder art. Provenance: SOURCE-metric-image.md.
```

### `docs/VISUAL_FIDELITY_ROADMAP.md` → checkpoint
```
## Checkpoint (2026-12-10) — branch `vf/04-peaches-tutorial-ranking-cells` (not merged)
- VF-04 misc templates: `peaches-tutorial` (4 guides, one dialog component), `city-ranking-cells` (3 Page-1 table cells), `peaches-test-donut` (P3 test draft), `city-shared/metric-image.mjs` (Icon-URL selection). QA `python scripts/qa_fidelity_misc_templates.py --peaches <clone> --city <clone> --evidence` → docs/evidence/vf-04-misc/: all DAX reconstruction diffs 0.00 % (focus state differs only by the added outline), ranking SVG text identical to the measures, demos at 5 widths × reduced motion pass. Node: components/tests/fidelity-misc-templates.test.mjs.
- Open questions: HTML Content container font size (16 px measured vs 11pt code default); bookmarks Tutorial 2–4 / Close 3 target single visuals (guides 2–4 may not open in Power BI); “region''s” copy kept verbatim.
```

## Open questions for the owner

1. **Container font size** of the HTML Content visual: 16 px (measured on the City report, used here) vs `11pt` (the visual's code default). Affects only the guide header line boxes (1.9–2.4 % of pixels).
2. **Tutorial bookmarks 2–4** are “selected visuals” bookmarks; in Power BI the guides of pages 2–4 probably do not open. The port implements page 1's working behaviour for all four — accept?
3. **Fonts on pages 1–3**: the port reproduces the fallback faces the report renders (Georgia / Arial); the declared Jost / Cormorant are opt-in. Accept, or prefer the declared faces by default?
4. **“region''s”** on page 3 is kept verbatim (DAX does not escape `'`). Correct it?
5. **Metric image placeholders** (material deviation D1 of `city-metric-image`): original glyph tiles instead of the hot-linked photographs.

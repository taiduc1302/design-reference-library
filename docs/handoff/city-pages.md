# Handoff — City Sustainability Scorecard report pages (VF-05, branch `vf/05-city-pages`)

Agent-to-agent note for the lead agent who owns the shared files. Nothing below has been applied to shared files. Source: `gusbavia/city-sustainability-scorecard` @ `87020be37c73b8b5e34c91407919987e55e75780` (MIT, Copyright (c) 2026 Gus Bavia). Provenance, deviations and evidence: `components/fidelity/city-dashboard/SOURCE.md` (section "Report pages").

## What is in this branch

| File (`components/fidelity/city-dashboard/…`) | Content |
|---|---|
| `city-report.mjs` | `renderCityReport`, `mountCityReport` (page switching, filter pane, notification panels, focus/Esc/Tab trap), `REPORT_LAYOUT`, `PANEL_LAYOUT`, `pageFrameSvg`, one renderer per page |
| `city-report-data.mjs` | measure semantics of the new pages (temporal titles/subtitles/colours/trend/years above/best-worst/period change, overall card, ranking subtitles/bars/colours, component inputs) |
| `city-report-html.mjs` | HTML measures ported from DAX: `Page-2---Overall-Performance-Card-HTML`, `Icon---*` (5), `Filter-Panel---Complete`, Welcome cover (`Video_HTML_MP4_Intro_Final_V6`, no media) |
| `city-report-native.mjs` | native visuals: 5 temporal line charts, 5 clustered bar charts, Historical Performance Data tableEx, image buttons (10-Year Overview, neutral link), back and close buttons |
| `city-report.css` | styles (imports the VF-04 component CSS files) |
| `report-fixtures.mjs`, `report-demo.html`, `report-demo.mjs` | synthetic states incl. `TEMPORAL_REPLICA`; demo |

Executive Summary exports (`city-dashboard.mjs`) are unchanged; one CSS fix in `city-dashboard.css` (navigator rows 26 px apart, first row 1 px lower — MEASURED on both author screenshots). Its QA was re-run with `--evidence`: 0 failures, page diff 1.87 % → 1.76 %; `docs/evidence/vf-05-city-exec/` refreshed (the `city-executive-summary` catalog entry needs no change). `scripts/dax_eval.py`: arithmetic made lazy (an eager dict raised on `0 * -1`).

Tests: `components/tests/fidelity-city-pages.test.mjs`. Browser QA: `python scripts/qa_fidelity_city_pages.py --upstream <clone at the pin> [--evidence]` → `docs/evidence/vf-05-city-pages/`.

## Exact additions for shared files

### `package.json` → `scripts.test`
Insert after `components/tests/fidelity-city-dashboard.test.mjs`:
```
components/tests/fidelity-city-pages.test.mjs
```

### `catalog/visual-fidelity/patterns.json`
Append the object of `catalog/visual-fidelity/fragments/city-pages.json` → `entries` (id `city-report-pages`, `kind: "page"`, `SOURCE_ADAPTATION_PENDING` / `VISUALLY_CHECKED` / `PENDING_OWNER_REVIEW`). Its `evidence.report` has `upstream.commit` = the pin and `upstream.path` = `src/Report/sections/004_Temporal Analysis` (in `source.paths`). In the existing `city-dashboard` entry, `not_run` item "Other City pages (…)" can become "Other City pages: see city-report-pages", and deviation D9 can say the panels are wired in `city-report-pages`.

### `catalog/visual-fidelity/template-catalog.json`
`tests/fidelity.test.mjs` requires every non-legacy catalog id to be the `port.id` of at least one template. Set
`"port": { "id": "city-report-pages", "fidelity_status": "SOURCE_ADAPTATION_PENDING" }` on these 12 templates (currently `port: null`):
`Page-2---Header---Title-and-Context`, `Page-3---Header---Title-and-Context`, `Page-4---Header---Temporal-Analysis`, `Page-4---Header---10-Year-Overview`,
`Filter-Panel---Complete`, `Page-2---Overall-Performance-Card-HTML`, `Video_HTML_MP4_Intro_Final_V6`, `Icon---Livability`, `Icon---Housing`, `Icon---Transit`, `Icon---Emissions`, `Icon---Green-Space`.
Still unported afterwards: the 23 `Tutorial-Page-*` measures, `Page-1---Ranking-Display-{Gap,Sparkline}`, `Page-1---Ranking-YoY-Display`, `Field-Parameter---Icon-URL`.

### `gallery/fidelity.html` → `<head>` (after the city-dashboard CSS)
```html
<link rel="stylesheet" href="../components/fidelity/city-dashboard/city-report.css">
```

### `gallery/fidelity.mjs` → `LIVE`
```js
  async 'city-report-pages'() {
    const [{ mountCityReport }, { REPORT_STATES }] = await Promise.all([
      import('../components/fidelity/city-dashboard/city-report.mjs'),
      import('../components/fidelity/city-dashboard/report-fixtures.mjs'),
    ]);
    const host = el('div', undefined, 'live-host live-host--wide');
    mountCityReport(host, REPORT_STATES.temporal);
    return host;
  },
```

### `README.md`, `components/README.md`, `docs/COMPONENT_PROVENANCE.md`
One row each, same wording style as the Executive Summary row: "City Sustainability Scorecard — report pages (Welcome, Performance, Ranking, Temporal Analysis, 10 Year Overview, filter pane, notifications) · `components/fidelity/city-dashboard/city-report.mjs` · gusbavia/city-sustainability-scorecard @ 87020be (MIT) · SOURCE_ADAPTATION_PENDING · evidence `docs/evidence/vf-05-city-pages/`".

### `THIRD_PARTY_NOTICES.md`
No new upstream; the existing City entry covers these files (licence copy already in `components/fidelity/city-dashboard/`).

### `docs/VISUAL_FIDELITY_ROADMAP.md`
VF-05 checkpoint: all six City pages assembled; remaining: tutorial overlays (`Tutorial-*` measures), owner review, decision on YoY pill highlight (VF-04 N1).

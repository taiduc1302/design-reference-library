# Reusable UI components (v0.2)

> **Fidelity status: `LEGACY_GENERIC`.** These are functional references, not visual ports. For source-faithful adaptations see [`fidelity/`](fidelity/) (first: [Peaches KPI Row](fidelity/peaches-kpi-row/SOURCE.md); whole-page briefing: [Assisted Report](fidelity/assisted-report/SOURCE.md); full pages: [Peaches report](fidelity/peaches-dashboard/SOURCE.md) (`renderPeachesPage`, `mountPeachesDashboard`), [City Executive Summary](fidelity/city-dashboard/SOURCE.md) and the whole City report (`fidelity/city-dashboard/city-report.mjs`); City components `fidelity/city-*/` (each with SOURCE.md, demo.html, fixtures.mjs; helpers in `fidelity/city-shared/city-shared.mjs`; `fidelity/city-tutorial/` — `mountTutorial`, a dialog over a 1280 × 720 page shell, bottom sheet below 1000 px); tokens: [design systems](fidelity/design-systems/SOURCE.md)) and the [source-first gallery](../gallery/fidelity.html). Original concepts (not ports) live in `concepts/`: [with / without comparison toggle](concepts/with-without-toggle/NOTES.md).

Five small **original implementations**, informed by patterns studied in the four MIT-licensed Gus Bavia repositories. These are **not** copies of Power BI DAX or existing web code. See [provenance](../docs/COMPONENT_PROVENANCE.md) and [third-party notices](../THIRD_PARTY_NOTICES.md).

## Preview

From the repository root:

```sh
python -m http.server 8765
```

Open `http://localhost:8765/components/demo/` (Chrome, Edge, Firefox or Safari with modern ES module support). No build, NPM install, login or external service required. All numbers, dates, and opportunities in the demo are fictional.

## Component APIs

| Export | Inputs | Returns | Notes |
|---|---|---|---|
| `createStatusBadge(status, label?)` | `verified`, `review`, `blocked`, `pending`, `draft` | `HTMLSpanElement` | Unknown state falls back to `draft` |
| `createSparkline(values, label)` | numeric array + accessible label | `SVGElement` or fallback span | Invalid series displays “Trend unavailable” |
| `createKpiCard({...})` | `label`, `value`, `context`, `benchmark`, `deltaText`, `deltaMeaning`, `trend`, `trendLabel` | `HTMLElement` | `deltaMeaning` is semantic (`positive`, `negative`, `neutral`), not arrow direction |
| `createDecisionCallout({...})` | `eyebrow`, `title`, `description`, `tone`, optional actions `{label,onClick}` | `HTMLElement` | Buttons only rendered for real callbacks; never approves anything automatically |
| `createDataTable({...})` | `caption`, `columns`, `rows`, `searchPlaceholder`, `emptyMessage` | `{element,setRows,setLoading,setError,clearError,getVisibleCount}` | Search, stable sort (text/number/date), explicit empty/loading/error states |

`createDataTable` columns have `{key,label,sortable?,searchable?,type?,align?}`. Types: `text` (default), `number`, `date`, `status`. Default sorting direction is ascending, then descending. `status` cells use the allowlisted badge.

## Using in a webpage

```html
<link rel="stylesheet" href="/tokens/design-tokens.css">
<link rel="stylesheet" href="/components/components.css">
<div id="dashboard"></div>
<script type="module">
  import { createKpiCard, createDataTable } from '/components/src/components.mjs';
  const root = document.querySelector('#dashboard');
  root.append(createKpiCard({label: 'Verified records', value: '92%', benchmark: 'Target ≥95%'}));
  const table = createDataTable({
    caption: 'Example records',
    columns: [{key: 'name', label: 'Record', sortable: true}],
    rows: [{name: 'Example A'}]
  });
  root.append(table.element);
</script>
```

Paths above are **root-relative examples**. Adjust imports when copying into a subdirectory, bundler, or application. In a React/Vue project, port the simple logic rather than mixing this DOM renderer into a virtual DOM component tree. CSS selectors use `dr-` prefix to avoid collisions; tokens can be overridden per product.

## Contract, security, and accessibility

- User-supplied text is inserted using **`textContent`**, never parsed as HTML. Dynamic content is not treated as trusted markup.
- No external scripts, remote fonts, cookies, telemetry, local storage, API requests or secrets.
- Color is never the only status signal; table uses semantic headers and `aria-sort`, filter has a visible label, live result feedback is announced.
- Table horizontal scrolling is intentional at narrow widths; the document itself must not overflow.
- Loading and errors are explicit and never silently represented as successful verification.
- Data helpers are immutable, with stable typed sorting; the browser demo is not a security boundary for production datasets.
- Caller owns data fetching, authorization, dates/time zones, business rules, and approval permissions. These primitives **do not perform bid submission or approval**.

## Checks

```sh
npm test
python scripts/validate_catalog.py
python scripts/validate_components.py
python scripts/qa_components.py  # optional: Chromium + Python Playwright available locally
```

The Node suite is dependency-free; NPM only runs Node and does not install anything. Browser QA requires an installed Chromium and Python Playwright; it is separate from the mandatory tests. No GitHub Actions are required.

## Promotion rule

Passing isolated Chromium visual/interaction checks supports **visual review**, not production readiness. `catalog/components.json` marks these components `VISUALLY_CHECKED`; move to `ADOPTED` only when project-specific acceptance tests, packaged browser checks and safety review pass. See [curation rules](../docs/CURATION_RULES.md).

More source adaptations (VF-04, 2026-12-10):

- `fidelity/peaches-tutorial/` — VF-04 source adaptation of the four Peaches “How to read” guides (dialog, trigger, close icon). SOURCE_ADAPTATION_PENDING. Provenance: SOURCE.md.
- `fidelity/city-ranking-cells/` — VF-04 source adaptation of the City Page-1 ranking cells (gap, sparkline, YoY). SOURCE_ADAPTATION_PENDING. Provenance: SOURCE.md.
- `fidelity/peaches-test-donut/` — VF-04 port of the author's `_Test Donut SVG` draft (P3). SOURCE_ADAPTATION_PENDING. Provenance: SOURCE.md.
- `fidelity/city-shared/metric-image.mjs` — selection logic of `Field Parameter - Icon URL`; caller images, placeholder art. Provenance: SOURCE-metric-image.md.

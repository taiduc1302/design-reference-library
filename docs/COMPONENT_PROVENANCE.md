# Component provenance — 2026-11-12

> **2026-12-09:** the v0.2 components below are labelled `LEGACY_GENERIC` in [`catalog/visual-fidelity/patterns.json`](../catalog/visual-fidelity/patterns.json): functional references, not visual ports. Source adaptations live under `components/fidelity/`, each with its own `SOURCE.md` (first: [Peaches KPI Row](../components/fidelity/peaches-kpi-row/SOURCE.md)). Full pages: [The World of Peaches report pages](../components/fidelity/peaches-dashboard/SOURCE.md) (Overview, Trade, Production, Tabular View, Welcome; reuses the KPI row and tower), [City Executive Summary](../components/fidelity/city-dashboard/SOURCE.md) and the other five City report pages with filter pane and notifications (`city-dashboard/city-report.mjs`, evidence `docs/evidence/vf-05-city-pages/`). City components (fictional data, deviations D* and observations N* in each SOURCE.md, evidence `docs/evidence/vf-04-city/`): `city-peak-card`, `city-yoy-pill`, `city-trend-sparkline`, `city-notifications-panel`, `city-radar`, `city-performance-insight`, `city-dimension-card`, `city-rank-card`, `city-tutorial` (23 tutorial step measures + the report's tutorial groups and bookmarks; evidence `docs/evidence/vf-04-city-tutorial/`) (shared helpers `city-shared/`). Design tokens derived from the same upstreams: [design systems](../components/fidelity/design-systems/SOURCE.md) (`city.css`, `peaches.css`, `pbi-theme.css`, specimen).

The v0.2 reusable HTML/CSS/JS components are **original implementations authored for this repository**. They borrow *design ideas* from the MIT-licensed upstream sources, but do not include source snippets, images, audio, DAX, fonts or third-party scripts from them. The repo's own MIT license applies to this original component code.

| Component(s) | Concept studied | Upstream file / pin | What changed |
|---|---|---|---|
| Contextual KPI Card and Sparkline | KPI cards with context and trends | `gusbavia/the-world-of-peaches` at `0692068e53acf75550c0290824f0fc0aa6090a8a`, `html-components/css/Page-1---001---KPI-Row.css` | Created new responsive, text-first CSS and accessible SVG geometry; no Power BI dependencies |
| Status Badge and Decision Callout | Explicit visual hierarchy and interpretation of KPIs | `gusbavia/city-sustainability-scorecard` at `87020be37c73b8b5e34c91407919987e55e75780`, `html-components/Page-1---Card---Livability-HTML.html` | Replaced hover-dependent explainers with visible status labels and actual button callbacks |
| Searchable Data Table | Dashboard filtering and table structure | `gusbavia/city-sustainability-scorecard` at `87020be37c73b8b5e34c91407919987e55e75780`, `html-components/Page-1---Header---Title-and-Context.html` | Added standalone immutable search/sort helpers, typed comparisons and explicit states |
| Shared design tokens | Semantic palette and theme separation | `gusbavia/pbi-theme` at `3f3d2ac7fc4761defffbc7f09a9c0c6c096d074e`, `README.md` | Used independent CSS custom properties, not Power BI theme JSON |
| Narrative and decision-first reading order | Sections present recommendations with the context needed to act | `gusbavia/assisted-report` at `93d90e32f713d51234150fd0a1725f9531967625`, `index.html` | Kept sections static and keyboard-usable; no autoplay audio, shader, CDN or scroll hijacking |

**License evidence:** all four upstream repositories contain `LICENSE` with `MIT License`, `Copyright (c) 2026 Gus Bavia` as checked in the connected GitHub repository files. The upstream commits above were retrieved from their `main` branches on 2026-11-12. Verify the license of any new upstream material at the exact revision before copying substantial code.

## Design decisions

1. Prefer readable metrics, references and follow-up actions over decoration.
2. Keep verification statuses explicit and non-approving by default.
3. Avoid hover-only disclosures seen in some report examples because touch and keyboard users also need the context.
4. Keep charts supplementary: every sparkline has a text alternative, and tables remain readable without charts.
5. Keep source forks separate from this original code so credit and update history are not confused.

## What remains out of scope

- Forks themselves have **not** been created by GitHub connector writes. See `docs/FORKS.md` and `catalog/upstreams.json`.
- External images, fonts, CSS, DAX templates, licensed media and commercial narration systems are **not** imported.
- Functional/browser QA on synthetic data is not the same as accessibility audit or production field validation.

**Assisted Report (VF-06)** — `components/fidelity/assisted-report/`: source adaptation of gusbavia/assisted-report @ `93d90e3` (MIT). Whole voice-guided scrollytelling briefing: hero with the author's WebGL2 ShaderLab glow, KPI strip with sparklines, revenue area, margin line, segment bars, region donut, cash waterfall, five-year table, receivables heatmap, closing orbit; orb with progress arc, cinema captions + CC, briefing menu (full briefing or one section in detail), chapter glide-and-hold, attention pause (pointer or keyboard focus on a data panel, manual scroll), pause button, Esc. Fidelity `SOURCE_ADAPTATION_PENDING`; QA per `docs/evidence/vf-06/report.json`. Deviations D1–D18 in its `SOURCE.md`; material: D1 (no audio; silent clock), D2 (Paper Shaders replaced), D3 (native scroll instead of Lenis smoothing), D5 (SVG instead of ECharts).

**With / without comparison toggle (WEB-01)** — `components/concepts/with-without-toggle/`: `ORIGINAL_CONCEPT`, MIT (this repository). Interaction idea observed at https://fraserlight.com/ on 2026-12-09 (no licence; nothing copied; record `fraserlight-with-without-switch` in `catalog/web-interaction-references.json`). Own markup, CSS, copy, palette and figures. QA per `docs/evidence/concepts/with-without-toggle/report.json`.

**Remaining VF-04 templates (2026-12-10):**

- `components/fidelity/peaches-tutorial/` — VF-04 source adaptation of the four Peaches “How to read” guides (dialog, trigger, close icon). SOURCE_ADAPTATION_PENDING. Provenance: SOURCE.md.
- `components/fidelity/city-ranking-cells/` — VF-04 source adaptation of the City Page-1 ranking cells (gap, sparkline, YoY). SOURCE_ADAPTATION_PENDING. Provenance: SOURCE.md.
- `components/fidelity/peaches-test-donut/` — VF-04 port of the author's `_Test Donut SVG` draft (P3). SOURCE_ADAPTATION_PENDING. Provenance: SOURCE.md.
- `components/fidelity/city-shared/metric-image.mjs` — selection logic of `Field Parameter - Icon URL`; caller images, placeholder art. Provenance: SOURCE-metric-image.md.

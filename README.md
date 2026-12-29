# Design Reference Library

A curated, implementation-ready reference library for websites, web applications, dashboards, presentation systems, and future design work. This is a **living design knowledge base**, not a dumping ground of random screenshots and third-party code.

**Maintainer:** [taiduc1302](https://github.com/taiduc1302)  
**Stage:** v0.3 in progress — visual fidelity redesign ([roadmap](docs/VISUAL_FIDELITY_ROADMAP.md), [issue #12](https://github.com/taiduc1302/design-reference-library/issues/12)). Source-based ports of four MIT reports, 16 kits for your own data, eleven whole pages to start from, and a [guide to using them in another project](docs/USING_THIS_LIBRARY.md). No item has the owner's visual verdict yet. The v0.2 components and demos are labelled `LEGACY_GENERIC`.  
**Privacy:** only synthetic, public, or explicitly approved content.

## Start here

| You want | Start with |
|---|---|
| a whole page today | [`recipes/`](recipes/README.md): dashboard from a CSV file, calendar of documents that are due or missing, queue of items to check, project page, public site, article, comparison, calculator, slides, printed report, pictures for posts. `python scripts/start_page.py --recipe dashboard --out ../my-page` copies one with everything it needs; then change its `data.json` |
| one part for a page you have: a chart, a table, a schedule, a map, a diagram, a form, a menu | [`components/kit/`](components/kit/README.md), and one command that copies it with its licences: `python scripts/export_component.py --id kit-charts --out ../my-page` |
| to look before you choose | `python -m http.server 8765`, then the workbench at `http://localhost:8765/gallery/workbench.html`: put your own data in and copy the code |
| an AI agent to build it for you | [`skill/design-reference-library/SKILL.md`](skill/design-reference-library/SKILL.md), or the block in [`docs/AGENTS_SNIPPET.md`](docs/AGENTS_SNIPPET.md) for the agent's own repository |
| the look of a published report, close to its source | [`docs/USING_THIS_LIBRARY.md`](docs/USING_THIS_LIBRARY.md), and the [ports](#source-first-visual-library-visual-fidelity-redesign) below |

![The eleven recipes: dashboard, project page, public site, article, comparison, calculator, talk, report, pictures and, larger, the review queue and the document calendar](docs/evidence/recipes/overview.png)

No build step and no package to install for the pages themselves; Python 3 and Node.js 18 run the commands.

## What belongs here

- **Source references**: original upstream repositories, author attribution, license, useful components, and intended use.
- **Curated patterns**: clean-room implementations or properly attributed adaptations, with reproducible previews and acceptance checks.
- **Design foundations**: shared semantic color tokens, spacing, typography, accessibility guidance, and responsive conventions.
- **Presentation patterns**: reusable layouts for business proposals, technical briefings, and product demos.
- **Agent operating rules**: one entry point that future assistants and developers can apply when designing an interface.

## Preview

From the repository root:

```bash
python -m http.server 8765
```

Open `http://localhost:8765/gallery/`. It leads to:

- the kits: [a whole dashboard](components/kit/dashboard/examples/ferry-dashboard.html), [every dashboard part](components/kit/dashboard/examples/items.html) and [every chart](components/kit/charts/examples/gallery.html);
- the workbench, where every item can be opened, and every one that draws takes your own data and gives you its code: [`gallery/workbench.html`](gallery/workbench.html);
- whole pages to start from: [`recipes/`](recipes/README.md), copied into your project by `python scripts/start_page.py`;
- the source-based ports next to their originals: [`gallery/fidelity.html`](gallery/fidelity.html);
- the old starter demos and [v0.2 components](components/README.md), kept as `LEGACY_GENERIC`.

All data is fictional; there are **no API keys or third-party runtime dependencies**. Everything is framework-neutral HTML/CSS/JS.

## Source-first visual library (visual fidelity redesign)

Open `http://localhost:8765/gallery/fidelity.html`: each pattern shows the author's published preview (loaded from GitHub only on request), the upstream markup rendered with synthetic data, and the live adaptation, with deviations, evidence and `NOT_RUN` checks.

| Pattern | Source | Fidelity | QA |
|---|---|---|---|
| [Peaches KPI Row](components/fidelity/peaches-kpi-row/SOURCE.md) | gusbavia/the-world-of-peaches @ `0692068`, `dax/Page-1---001---KPI-Row.dax` (MIT) | `SOURCE_ADAPTATION_PENDING` | `VISUALLY_CHECKED` (Chromium; [evidence](docs/evidence/vf-03/)) |
| [Peaches KPI Trade Tower](components/fidelity/peaches-trade-tower/SOURCE.md) | same pin, `dax/Page-3---005---KPI-Trade-Tower.dax` (MIT) | `SOURCE_ADAPTATION_PENDING` | `VISUALLY_CHECKED` (Chromium; [evidence](docs/evidence/vf-04-tower/)) |
| [The World of Peaches — report pages](components/fidelity/peaches-dashboard/SOURCE.md) | gusbavia/the-world-of-peaches @ `0692068` (MIT) | `SOURCE_ADAPTATION_PENDING` | `VISUALLY_CHECKED` (Chromium; [evidence](docs/evidence/vf-05-peaches/)) |
| [Peaches tutorial guides](components/fidelity/peaches-tutorial/SOURCE.md), [test donut](components/fidelity/peaches-test-donut/SOURCE.md) | the-world-of-peaches @ `0692068`, 5 measures (MIT) | `SOURCE_ADAPTATION_PENDING` | `VISUALLY_CHECKED` (Chromium; [evidence](docs/evidence/vf-04-misc/)) |
| [City Scorecard — Executive Summary page](components/fidelity/city-dashboard/SOURCE.md) | gusbavia/city-sustainability-scorecard @ `87020be`, report layout + 8 HTML measures (MIT) | `SOURCE_ADAPTATION_PENDING` | `VISUALLY_CHECKED` (Chromium; [evidence](docs/evidence/vf-05-city-exec/)) |
| [City Scorecard — report pages](components/fidelity/city-dashboard/SOURCE.md) (Welcome, Performance, Ranking, Temporal Analysis, 10 Year Overview, filter pane, notifications; `city-report.mjs`) | city-sustainability-scorecard @ `87020be` (MIT) | `SOURCE_ADAPTATION_PENDING` | `VISUALLY_CHECKED` (Chromium; [evidence](docs/evidence/vf-05-city-pages/)) |
| City Scorecard components: [peak card](components/fidelity/city-peak-card/SOURCE.md), [YoY pill](components/fidelity/city-yoy-pill/SOURCE.md), [trend sparkline](components/fidelity/city-trend-sparkline/SOURCE.md), [insights/notifications panels](components/fidelity/city-notifications-panel/SOURCE.md), [radar](components/fidelity/city-radar/SOURCE.md), [performance insight](components/fidelity/city-performance-insight/SOURCE.md), [dimension card](components/fidelity/city-dimension-card/SOURCE.md), [rank card](components/fidelity/city-rank-card/SOURCE.md), [tutorial walkthrough](components/fidelity/city-tutorial/SOURCE.md) (23 steps), [ranking cells](components/fidelity/city-ranking-cells/SOURCE.md), [metric image helper](components/fidelity/city-shared/SOURCE-metric-image.md) | city-sustainability-scorecard @ `87020be`, 58 measures (MIT) | `SOURCE_ADAPTATION_PENDING` | `VISUALLY_CHECKED` (Chromium; [evidence](docs/evidence/vf-04-city/)) |
| [Assisted Report — voice-guided scrollytelling briefing](components/fidelity/assisted-report/SOURCE.md) | gusbavia/assisted-report @ `93d90e3`, whole page (MIT) | `SOURCE_ADAPTATION_PENDING` | `VISUALLY_CHECKED` (Chromium; [evidence](docs/evidence/vf-06/)) |
| [Design systems: PBI Theme, Peaches, City](components/fidelity/design-systems/SOURCE.md) | gusbavia/pbi-theme @ `3f3d2ac`, the-world-of-peaches @ `0692068`, city-sustainability-scorecard @ `87020be` (MIT) | `SOURCE_ADAPTATION_PENDING` | `VISUALLY_CHECKED` (Chromium; [evidence](docs/evidence/vf-07/)) |
| [With / without comparison toggle](components/concepts/with-without-toggle/NOTES.md) | idea observed at https://fraserlight.com/ (no licence; nothing copied) | `ORIGINAL_CONCEPT` | `VISUALLY_CHECKED` (Chromium; [evidence](docs/evidence/concepts/with-without-toggle/)) |

Records: [`catalog/visual-fidelity/patterns.json`](catalog/visual-fidelity/patterns.json) (fidelity states), [`catalog/visual-fidelity/upstream-inventory.json`](catalog/visual-fidelity/upstream-inventory.json) [VF-01 inventory notes](docs/VISUAL_FIDELITY_INVENTORY.md) and the VF-04 classification of all 91 templates in [`template-catalog.json`](catalog/visual-fidelity/template-catalog.json). Report page geometry: [`report-layouts/`](catalog/visual-fidelity/report-layouts/) (`python -I scripts/extract_pbi_layout.py --upstream <clone> --name city --out …`). Browser QA: `python scripts/qa_fidelity_peaches_kpi.py --upstream <clone at the pin>`, `python scripts/qa_fidelity_city_dashboard.py --upstream <city clone>`, `python scripts/qa_fidelity_city_components.py --upstream <city clone> [--only …]`, Peaches pages `python scripts/qa_fidelity_peaches_pages.py --upstream <peaches clone> [--evidence]`, gallery smoke test `python scripts/qa_gallery.py`; design tokens `python -I scripts/build_design_systems.py --pbi-theme <clone> --peaches <clone> --city <clone> [--check]`, specimen QA `python scripts/qa_fidelity_design_systems.py [--evidence] [--city-upstream <clone>]`.

## Use it in another project

Start with [`docs/USING_THIS_LIBRARY.md`](docs/USING_THIS_LIBRARY.md): a table from need to item, then one command that copies an item with everything it loads and the licences to keep.

- [`components/kit/`](components/kit/README.md): 16 kits for your own data and wording. The dashboard and chart kits can draw the same pixels as the source-based ports; the others are original and take the colours of your page.
- [`catalog/library-index.json`](catalog/library-index.json): the same list for tools and agents.
- [`skill/design-reference-library/SKILL.md`](skill/design-reference-library/SKILL.md): the skill for an AI agent that builds in another repository (pick, read, export, mount, verify), with a PASS/FAIL report it must fill in and two scripts that check the page and the report. Every export carries it.
- [`docs/AGENTS_SNIPPET.md`](docs/AGENTS_SNIPPET.md): the block to paste into the `AGENTS.md` or `CLAUDE.md` of a repository that uses the library.
- [`docs/RENDERING_FIGURES.md`](docs/RENDERING_FIGURES.md): JSON to PNG, HTML or SVG from the command line.

## Start with an appropriate reference

| Need | Reference | Stage |
|---|---|---|
| KPI cards, filters, dashboard hierarchy | [The World of Peaches](https://github.com/gusbavia/the-world-of-peaches) | Source reviewed |
| Rich HTML visual panels, design token use | [City Sustainability Scorecard](https://github.com/gusbavia/city-sustainability-scorecard) | Source reviewed |
| Guided scrollytelling and executive briefings | [Assisted Report](https://github.com/gusbavia/assisted-report) | Source reviewed |
| Semantic palettes and Power BI themes | [PBI Theme](https://github.com/gusbavia/pbi-theme) | Source reviewed |
| KPI row from The World of Peaches (hero + three KPI cards) | [`components/fidelity/peaches-kpi-row/`](components/fidelity/peaches-kpi-row/) | Source adaptation; owner review pending |
| Dashboard, product page or presentation for your own data | [`recipes/`](recipes/README.md) | Original; checked in Chromium, Firefox and WebKit, owner review pending |
| Modern dashboard shell with states | [`patterns/dashboard/`](patterns/dashboard/) | Old starter demo (`LEGACY_GENERIC`); the recipe `dashboard` replaces it |
| Professional product landing page | [`patterns/website/`](patterns/website/) | Old starter demo (`LEGACY_GENERIC`); the recipe `public-site` replaces it |
| Keyboard-controlled HTML presentation | [`patterns/presentations/`](patterns/presentations/) | Old starter demo (`LEGACY_GENERIC`); the recipe `talk` replaces it |
| KPI, status, callout, table, sparkline primitives | [`components/`](components/) | `LEGACY_GENERIC`; isolated Chromium checked; production/browser/CSP QA pending |
| Apple-inspired web navigation, controls and tokens | [iOS 27 / iOS 26 review](docs/APPLE_DESIGN_SYSTEM_RESEARCH_2026-11-30.md) | Source reviewed; not installed or tested |
| Apple HIG catalog and fintech/chart inspirations | [License-restricted source review](docs/APPLE_DESIGN_SYSTEM_RESEARCH_2026-11-30.md) | Reference only; no code reuse approved |

Structured metadata: [`catalog/references.json`](catalog/references.json), [`catalog/components.json`](catalog/components.json), and pinned upstream commits in [`catalog/upstreams.json`](catalog/upstreams.json).

## Engineering Reference Library

Start with the [Knowledge Explorer](gallery/knowledge.html) (local HTTP), [reuse workflow](engineering/REUSE_WORKFLOW.md) and [agent acceptance contract](engineering/AGENT_ACCEPTANCE_CONTRACT.md). Research leads and independently tested utilities remain distinct.

For technical architecture, AI agents, evaluation, retrieval, civil geometry, local QA and operational software, start with the [Engineering Reference Library](engineering/README.md), its [machine-readable catalog](engineering/catalog.json) and [pilot roadmap](engineering/ROADMAP.md). These are research leads, not approved integrations. Existing design and external research catalogs remain canonical.

## External opportunity research (not integrated)


- [Website interaction references («приколюхи»)](docs/WEB_INTERACTION_REFERENCES.md) and [machine-readable list](catalog/web-interaction-references.json): interaction tricks seen on websites (`RESEARCH_LEAD`, ideas only, nothing copied) and in this library's MIT ports. Check: `node --test tests/web-interaction-references.test.mjs`.
- **[dchantlos complete source audit — all 14 repositories](docs/DCHANTLOS_FULL_SOURCE_AUDIT_2026-11-20.md)** and [cross-project, machine-readable opportunity matrix](catalog/dchantlos-opportunity-matrix.json): 13 research-only patterns (DCH-01–DCH-13), pinned upstream commits, reliability/licensing cautions, and explicit unrun QA gates. Includes a 2026-11-22 source follow-up on oriented site photography, locally generated AI annotations and image-identity risks. Extends the initial construction 4D/5D note. Not adopted or installed.
- [dchantlos construction digital twin / ArcGIS 4D–5D research (2026-11-20)](docs/DCHANTLOS_CONSTRUCTION_VISUALIZATION_RESEARCH_2026-11-20.md) — source-pinned research on model-linked plan/sections/3D, timelapse, cost/QA overlays, reality capture and reuse/licensing risks. Research-only, not integrated.


- [ChanMeng666 complete research matrix — 82 public repositories](docs/CHANMENG666_OPPORTUNITY_RESEARCH_2026-11-16.md) with application opportunities, limits and priority labels.
- [Machine-readable opportunity inventory](catalog/chanmeng666-opportunity-matrix.json) covering generic target capabilities (no private repository names).
- Offline integrity check: `python scripts/validate_chanmeng666_research.py`.

These are **research leads**, not checked reusable components. No code, media, extensions, agent skills, or third-party dependencies have been copied, installed, integrated or security-audited. For tested design patterns, continue using `catalog/references.json` and the curation process below.

Browse research-only candidates locally: run `python -m http.server 8765` from the repository root and open [`gallery/opportunities.html`](gallery/opportunities.html). This is a searchable index of **unverified research leads**, not vetted components. [Pilot acceptance specifications](docs/CHANMENG666_PILOT_ACCEPTANCE_2026-11-17.md) document the next three experiments.

Run offline research checks with `npm test` and `python scripts/validate_chanmeng666_research.py`. Optional five-mode real-browser QA: `python scripts/qa_opportunities.py` after installing Playwright + Chromium locally. `python scripts/qa_after_mount.py` checks in the same way what a picture does not show: focus, keys, reduced motion and `destroy()` of every port, and the gallery with a broken catalogue entry. `python scripts/visual_regression.py <commit>` draws every item, recipe and main page of that commit and of the working tree at two widths, light and dark, and writes one local page with what looks different; `python scripts/qa_touch.py` uses the kits, the recipes and these gallery pages as a phone and a tablet would (emulated). Do not claim browser QA passed if the browser cannot launch or local HTTP is blocked.

**QA status (PR #1, merged 2026-11-18):** Focused Node tests (23/23), catalog validation, and isolated Chromium checks passed. **Full `npm run check` from a complete checkout, real HTTP/ESM browser testing, and final manual accessibility review were NOT performed.** They are not required to keep the research catalog published; the remaining checks are tracked in [issue #9](https://github.com/taiduc1302/design-reference-library/issues/9). If the gallery is later used as production UI, run these checks first. Evidence and limitations: [opportunity browser QA report](docs/QA_OPPORTUNITIES_2026-11-18.md).

**Since then (27 December 2026):** `npm run check` on a complete checkout and the pages over real HTTP passed, in Chromium, Firefox and WebKit: [record with faults, repairs and limits](docs/QA_HTTP_2026-12-27.md). The accessibility review by a person, a screen reader and a real telephone are still open.

## How to use this library for a new project

1. Read [`AGENTS.md`](AGENTS.md), [`docs/USING_THIS_LIBRARY.md`](docs/USING_THIS_LIBRARY.md) and [`docs/PROJECT_HANDOFF.md`](docs/PROJECT_HANDOFF.md).
2. Pick **one** primary reference and, optionally, one secondary pattern. Do not mash together whole themes from unrelated projects.
3. Trace the source, license, UI pattern, and intent in `catalog/references.json`.
4. Build a small design slice (tokens + 2-3 components) against fictional data, then test keyboard access, responsiveness, and loading/empty/error states.
5. Promote a component to the reusable library only after code review and visual verification; preserve upstream notices for any copied code.

## GitHub forks and updates

The central repo is live at [`taiduc1302/design-reference-library`](https://github.com/taiduc1302/design-reference-library). **The four Gus Bavia forks are not yet created** because the connected GitHub actions do not support fork creation. Their parents, last observed commit SHAs and intended fork destinations are pinned in [`catalog/upstreams.json`](catalog/upstreams.json).

On your Windows machine, after `gh auth login`:

```powershell
.\scripts\fork-gusbavia.ps1          # read-only check
.\scripts\fork-gusbavia.ps1 -Apply   # creates and verifies missing forks
```

See [`docs/FORKS.md`](docs/FORKS.md) for the four one-click Fork links or manual commands; never describe a simple code copy as a fork.

## Important boundaries

- A **fork** preserves history and provenance; keep upstream forks mostly intact and update them intentionally.
- This central library is the **selection and reuse layer**, not an attempt to rebrand third-party projects.
- Public source availability does not always mean every asset has a reusable license; check fonts, photos, datasets, audio, third-party packages and brand marks independently.
- Some examples are specific to Power BI and DAX. Their visual ideas may be relevant to web apps, but Power BI implementation code is **not drop-in React code**.
- No automatic GitHub Actions required. Validation scripts and manual checks are enough for this starter.

## Next milestones

1. Create and verify the four real upstream forks (blocked on GitHub Fork permission/UI or CLI).
2. Try the pages under a strict content security policy, in Safari itself and on a real telephone. Real HTTP and three browsers are done: [`docs/QA_HTTP_2026-12-27.md`](docs/QA_HTTP_2026-12-27.md).
3. Review the [Tender Finder PR #110](https://github.com/taiduc1302/canada-tender-finder/pull/110) and [AI Model Advisor PR #23](https://github.com/taiduc1302/ai-model-advisor/pull/23) UX pilots, then use the patterns in other projects only after their individual safety/visual acceptance gates.
4. Add more website, presentation and report components only after evaluating reuse demand and license provenance.
5. Add accessibility audits as an opt-in local workflow, without GitHub Actions. Screenshot comparisons exist: `scripts/visual_regression.py`.

## License

Original scaffold and example code: MIT, see [`LICENSE`](LICENSE). Third-party source references remain under their own licenses: see [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md).

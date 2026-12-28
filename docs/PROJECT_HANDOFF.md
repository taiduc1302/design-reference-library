# Using the library in real projects

## Find and copy an item

- [Using this library in another project](USING_THIS_LIBRARY.md): from need to item, then one command that copies it with its dependencies and licences.
- [Library index](../catalog/library-index.json): the same list for tools and agents.
- [Kits](../components/kit/README.md): dashboard parts and charts for your own data and wording.

No item has the owner's visual verdict yet, so none is `SOURCE_FAITHFUL`.

## One minute design brief

- **Audience / core job:** who and what decision/action?
- **Primary screen:** what must be visible before scrolling?
- **Critical trust signal:** what is confirmed, unverified, pending or failed?
- **Constraints:** screen sizes, keyboard navigation, load speed, data density, offline needs, export/print.
- **Selected reference:** ID from `catalog/library-index.json` (or `catalog/references.json` for an idea only) and why it beats alternatives.
- **Design tokens and chosen components:** copy only what is needed.
- **Test evidence:** functional tests, screenshots, source tracking, and remaining risk.

## Recommended starting points

| Project | Primary visual problem | Candidate pattern |
|---|---|---|
| Canada Tender Finder | Find relevant opportunities and next bid actions fast | Dashboard priority queue + filters + evidence state: start from the recipe [`review-queue`](../recipes/review-queue/) |
| AI Model Advisor | Compare price, latency, accuracy and reliability on equal footing | Normalized KPI cards + decision matrix + confidence labels |
| Statement Calendar | Show due, expected, uploaded and processed document states | Compact status table + calendar timeline: recipe [`document-calendar`](../recipes/document-calendar/) |
| Civil Takeoff QA | Surface scale checks, quantity mismatches and review hold points | Verification queue + evidence/detail side panel: the recipe [`review-queue`](../recipes/review-queue/) |
| Client proposals / presentations | Tell one evidence-backed story with clear next action | Technical briefing slides / guided narrative |

## Suggested agent instruction

> Use `taiduc1302/design-reference-library` for design references. Read its AGENTS.md and docs/USING_THIS_LIBRARY.md, pick an item from catalog/library-index.json, and follow the licensing rules. Do not transplant the full upstream repo. Explain the visual hierarchy and implement a minimal slice, then test it on narrow and desktop screens. Use only synthetic data in public examples, and log license/provenance for copied code.

## Visual fidelity redesign (active, issue #12)

- [Roadmap and checkpoints](VISUAL_FIDELITY_ROADMAP.md) — resume the first unfinished VF item.
- [Source-first gallery](../gallery/fidelity.html) and [fidelity catalog](../catalog/visual-fidelity/patterns.json).
- [VF-01 inventory](VISUAL_FIDELITY_INVENTORY.md) and its JSON record.
- Ports of four MIT reports in [`components/fidelity/`](../components/fidelity/), each with a `SOURCE.md` (all pending owner review).

## Existing reusable components (v0.2, now LEGACY_GENERIC)

- [Component API and demo](../components/README.md) — original, dependency-free UI code for KPI, status, sparkline, decision callout and table.
- [Provenance](COMPONENT_PROVENANCE.md) — precise source commits and concept notes.
- [Component manifest](../catalog/components.json) — states and test scope.
- [Component QA](QA_COMPONENTS_2026-11-12.md) — tested logic and remaining browser limitations.
- [QA over real HTTP](QA_HTTP_2026-12-27.md) — the pages in Chromium, Firefox and WebKit, a finger, larger text; faults, repairs and what no script can answer.

## Versioning

- Treat tokens as a separate compatibility contract; changing them can affect every app.
- Extract a component only when at least two projects need it, or it clearly reduces duplication.
- Do not claim a production UI is verified just because a design-gallery demo renders.

## Cross-project research to consult before planning new features

- [dchantlos technical audit (14 repositories)](DCHANTLOS_FULL_SOURCE_AUDIT_2026-11-20.md) with the [12-pattern opportunity matrix](../catalog/dchantlos-opportunity-matrix.json). Reusable candidates include linked 2D/3D object identity, earthworks and GIS display, planned vs actual 4D, fail-closed unknown states, scorecard ranking, IFC/BCF data and reusable accessibility QA. **Research only:** do not copy unlicensed code, install vendor/agent skills or replace verified quantity calculations. Select a DCH-xx ID and follow the consuming repository's own AGENTS.md and roadmap.

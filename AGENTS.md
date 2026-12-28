# AGENTS.md - Design Reference Library

**Mission:** help agents and developers reuse demonstrably good design patterns while preserving provenance, licensing, accessibility, and usability.

## Visual fidelity redesign — active owner priority

Before creating or adapting any visual pattern, read [the visual fidelity roadmap](docs/VISUAL_FIDELITY_ROADMAP.md) and [issue #12](https://github.com/taiduc1302/design-reference-library/issues/12). The owner rejected generic starter templates as substitutes for upstream designs. Preserve source visual identity, use eligible source HTML/CSS where appropriate, and require paired original/adaptation visual evidence before calling any port faithful. Existing demos remain legacy functional examples. Preserve engineering research and licensing safeguards. Resume the first unfinished roadmap item and record a checkpoint before stopping.

## First read

1. `README.md`
2. [`docs/USING_THIS_LIBRARY.md`](docs/USING_THIS_LIBRARY.md): which item fits which need, and the command that copies it into another project. The same list for tools: `catalog/library-index.json`. A whole look in one file: `components/fidelity/design-systems/DESIGN-*.md`. Kits for your own data: `components/kit/README.md`. No item has the owner's visual verdict yet.
3. To build a page from this library, here or in another project: the skill [`skill/design-reference-library/SKILL.md`](skill/design-reference-library/SKILL.md), from picking an item to the checked report
4. `catalog/references.json`, `catalog/upstreams.json`
5. `docs/CURATION_RULES.md` and `THIRD_PARTY_NOTICES.md`
6. `docs/PROJECT_HANDOFF.md`
7. Only for the old v0.2 components (`LEGACY_GENERIC`): `catalog/components.json`, `components/README.md`, `docs/COMPONENT_PROVENANCE.md`

## Engineering references

Read [reuse workflow](engineering/REUSE_WORKFLOW.md), [agent acceptance contract](engineering/AGENT_ACCEPTANCE_CONTRACT.md) and [priorities](engineering/PRIORITIES.md). Existing target implementations take precedence over new shared code. Use the Knowledge Explorer for discovery, not authorization.

For non-UI architecture and cross-project technical research, first consult [engineering/README.md](engineering/README.md), [engineering/catalog.json](engineering/catalog.json) and [engineering/ROADMAP.md](engineering/ROADMAP.md). Identify existing target implementations before selecting an ENG pattern. Follow its source-review, acceptance and stop conditions; keep private project identifiers out of the public catalog. Research status does not authorize implementation or dependency installation.

## Unvetted external opportunities

The research inventory in `catalog/chanmeng666-opportunity-matrix.json` and its [pilot specifications](docs/CHANMENG666_PILOT_ACCEPTANCE_2026-11-17.md) are **not** in the promoted design catalog. `RESEARCH_LEAD` never means `SOURCE_REVIEWED`, `VISUALLY_CHECKED`, or `ADOPTED`.

- Read the research note and inspect exact upstream source/files/licenses before proposing any integration.
- Do not install third-party agent skills or packages, run arbitrary hooks, copy artwork/media, or share private data while exploring an opportunity.
- Test the gallery with `npm test` and `python scripts/validate_chanmeng666_research.py`; browser screenshot testing is optional and must be identified as `NOT_RUN` when unavailable.
- After a change of a kit, a port or a recipe: `python scripts/visual_regression.py <commit before it>` shows every page that looks different (a few minutes, nothing is kept in Git), `python scripts/qa_touch.py` asks for taps, swipes and sizes on an emulated phone and tablet.
- Pilot a single isolated feature with synthetic evidence, clear rollback conditions and project-specific QA. Follow target repository coordination rules before editing it.

### dchantlos source research (not a reusable component)

For GIS, IFC, 4D/5D, geometry-linked timelines and photo review, consult [the full 14-repository source audit](docs/DCHANTLOS_FULL_SOURCE_AUDIT_2026-11-20.md) and [machine-readable DCH-01–DCH-13 candidate matrix](catalog/dchantlos-opportunity-matrix.json) **before** the initial [4D/5D overview](docs/DCHANTLOS_CONSTRUCTION_VISUALIZATION_RESEARCH_2026-11-20.md). The audit contains a dated 2026-11-22 upstream photo-analysis delta. These are **RESEARCH_LEAD** only. Do not copy from repositories lacking verified reuse rights; real photos, model weights and Esri media require separate authorization. Do not infer engineered quantities, actual installed progress, paid amounts, per-object IDS failures, BCF object IDs, or safe work from rendered views or precomputed AI labels. No active priority or permission to install SDKs is created by this reference.

### Apple-inspired design references (source review, not adoption)

Consult [the Apple design system source review](docs/APPLE_DESIGN_SYSTEM_RESEARCH_2026-11-30.md) and the six pinned entries in `catalog/references.json`. Use iOS 27 as the primary web reference, iOS 26 as a comparison and dark-mode regression lesson. Prefer the existing original component kit and semantic tokens. Apple Catalog and Smart Coder have unresolved license evidence and are reference-only; do not copy their code or prose, install their tooling or bundle Apple-owned assets. No source review grants permission to install third-party dependencies or override project approval gates.

### High-star source sweep (research leads, nothing copied)

[`docs/HIGH_STAR_SOURCE_SWEEP_2026-12-25.md`](docs/HIGH_STAR_SOURCE_SWEEP_2026-12-25.md) and [`catalog/high-star-opportunity-matrix.json`](catalog/high-star-opportunity-matrix.json) list 320 public repositories with 10,000 stars or more (pinned commit, licence as far as checked, what to take and what not) and a ranked list of twenty additions the library lacks. Every record is a `RESEARCH_LEAD`. `copy_rule` `IDEAS_ONLY` means write original code; `VERIFY_THEN_ADAPT` still needs the licence and notice files read at the pinned commit before anything is copied. Check: `python scripts/validate_high_star_sweep.py`.

## Operating contract

- Start with the user's audience, tasks, success criteria, available data, and required output medium.
- Recommend patterns based on **task fit**, not how flashy the upstream demo looks.
- For prototypes, use fictional data and no live credentials or business-sensitive content.
- Never claim that a fork, URL, screenshot, workflow, or component was tested unless there is direct evidence.
- Inspect the exact upstream license and dependencies before copying anything. Record source repository, file path, upstream commit SHA, license, copyright, changes made, and implementation test evidence.
- When adapting source, retain required notices and link back to the original author; do not imply endorsement.
- Keep a useful separation between the original source fork, curated patterns, and project-specific code.
- Design mobile-first: focus order, contrast, reduced motion, keyboard interactions, visible focus, empty/error/loading states, legible charts.
- Avoid copying private customer data, real tender documents, family information, API keys, or project secrets into this public repository.
- Do not quietly add build systems, cloud services, network dependencies, automated GitHub Actions, or paid products.
- Prefer small reviewed components rather than wholesale imports from Power BI or specialized frameworks. For web apps start with a kit (`components/kit/`) for your own data, or a port (`components/fidelity/`) when your data has the same meaning, and copy it with `python scripts/export_component.py`. `components/src/components.mjs` is `LEGACY_GENERIC`. Port rather than mixing direct DOM manipulation into React/Vue managed trees.
- A Node suite confirms logic but is not a substitute for browser QA. VISUALLY_CHECKED means isolated Chromium visual/interaction checks have evidence; ADOPTED requires project-specific tests and real delivery QA.
- For code modifications, locally run the available validator and test on narrow and desktop screens. Document limitations.

## Definition of Done for a promoted reusable pattern

- Meaningful source record with permission/license and attribution.
- Named use case, clear input contract, documented output, and an interactive or static local demo.
- Tests for typical content and problematic states (long labels, empty/loading/error, keyboard, narrow width).
- No unnecessary dependencies and no secrets.
- Screenshot or visual review notes when verified by a human/tool.
- Docs explain how to adapt the component and how **not** to use it.

## Useful prompt to follow

> Build a UI for [project] using `design-reference-library` as a design evidence source. Read `AGENTS.md` and `docs/USING_THIS_LIBRARY.md`, choose the most suitable item from `catalog/library-index.json`, establish semantic tokens, and implement the smallest useful set of components. Preserve licensing and source provenance. Show mobile and desktop states and identify what remains unverified.

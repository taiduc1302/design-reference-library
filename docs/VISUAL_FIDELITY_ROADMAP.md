# Visual fidelity redesign — owner-approved 2026-12-09

**Canonical task tracker:** [Issue #12](https://github.com/taiduc1302/design-reference-library/issues/12). Keep its checklist updated. This roadmap supersedes the prior generic-demo approach for source-derived visual patterns, not the engineering research or licensing safeguards.

## Why
The existing four demos are original generic implementations, not visually faithful adaptations. See COMPONENT_PROVENANCE.md. The owner rejected that approach. Do not confuse functional QA with visual fidelity.

## Source starting points (previously recorded pins; re-verify before import)
| Source | Commit | Starting evidence |
|---|---|---|
| gusbavia/the-world-of-peaches | 0692068e53acf75550c0290824f0fc0aa6090a8a | docs/screenshots/overview.png; html-components/css/Page-1---001---KPI-Row.css; matching HTML |
| gusbavia/city-sustainability-scorecard | 87020be37c73b8b5e34c91407919987e55e75780 | docs/screenshots/home.png; docs/screenshots/executive-summary.png; html-components/ |
| gusbavia/assisted-report | 93d90e32f713d51234150fd0a1725f9531967625 | index.html; assets/data.js; assets/tour.js |
| gusbavia/pbi-theme | 3f3d2ac7fc4761defffbc7f09a9c0c6c096d074e | README.md; SKILL.md (inspect as source; do not install or execute) |

README claims 17 Peaches and 74 City templates, 37 theme colors, 21 shape presets and 9 button presets; inventory and verify actual source. MIT code rights do not automatically cover third-party media/fonts or dependencies.

## Execution order
1. VF-01: Pin and inventory source files, original previews, layouts, licenses and asset rights.
2. VF-02: Source-first gallery with paired original/adapted previews and independent fidelity/QA status. Label current demos LEGACY_GENERIC without deleting them.
3. VF-03: Port one actual Peaches KPI row/tower with eligible source HTML/CSS, preserving geometry, composition, typography and visual density. Replace DAX with synthetic inputs. Compare with source.
4. VF-04: Catalog 91 reported templates; select and port coherent reusable KPI, rank, radar, filter, insights and sparkline patterns.
5. VF-05: Assemble faithful dashboard/scorecard templates.
6. VF-06: Actual assisted scrollytelling briefing, chart focus, user-controlled pause, captions, reduced motion, accessible fallback.
7. VF-07: Source-derived semantic design systems, light/dark, chart palette and presets.
8. VF-08: Matched screenshots, functional and accessibility QA at 1440/1024/768/390/320 px, regression tests, no overflow. Coordinate with issue #9.
9. VF-09: Reproducible gallery preview; project integrations separately after acceptance.

## Visual acceptance contract
Every candidate needs source URL + commit + exact paths + license/notices; original preview and actual rendered adaptation at comparable dimensions; comparison of typography, composition, hierarchy, spacing, palette, data density, chart style, interaction and motion; documented deviations with explicit reviewer acceptance for material changes; keyboard/focus/contrast, responsive, reduced-motion and state tests. Unrun checks = NOT_RUN. No fake screenshots, no generic substitute called faithful.

Fidelity states: LEGACY_GENERIC, ORIGINAL_CONCEPT, SOURCE_ADAPTATION_PENDING, SOURCE_FAITHFUL (requires review). Keep separate from existing SOURCE_REVIEWED, PROTOTYPED, VISUALLY_CHECKED and ADOPTED statuses.

## Checkpoint (2026-12-09)
- Diagnosed mismatch by reading current demos, tokens, provenance and four upstream READMEs.
- Issue #12 created. No source port, original screenshot verification, browser execution, or redesign QA completed yet.
- Next action: VF-01, then VF-02 and VF-03 in a focused PR. Check current HEAD and open PRs first. Preserve all existing engineering catalogs, legacy demos and private-data safeguards.
- Each agent must update issue #12 and append checkpoint with branch, commit/PR, completed items, actual tests, blockers and next action before stopping. Do not close issue prematurely.

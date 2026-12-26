# VF-07 handoff: shared-file additions for the design systems

Branch `vf/07-design-systems`. VF-07 did **not** edit shared files. Apply the additions below when merging (owner or integrating agent). Provenance and notes: [`components/fidelity/design-systems/SOURCE.md`](../../components/fidelity/design-systems/SOURCE.md).

## 1. `package.json` - add the test file to `scripts.test`

Append to the `node --test …` list:

```
components/tests/fidelity-design-systems.test.mjs
```

## 2. `catalog/visual-fidelity/patterns.json` - merge three entries

Copy the three objects of `entries[]` in [`catalog/visual-fidelity/fragments/design-systems.json`](../../catalog/visual-fidelity/fragments/design-systems.json) (`design-system-pbi-theme`, `design-system-peaches`, `design-system-city`) into `patterns.json` `entries[]`. All are `SOURCE_ADAPTATION_PENDING` / `VISUALLY_CHECKED` / `PENDING_OWNER_REVIEW`; `entryProblems()` returns no problems for them (checked with `gallery/fidelity-model.mjs`). They carry a new field `"kind": "design-system"`.

`tests/fidelity.test.mjs` assumes every source-based entry is a single-template port. After merging, three assertions need a filter `e.kind !== 'design-system'` (or the alternative shown):

| Test | Assumption that does not hold for design systems | Suggested change |
|---|---|---|
| "source pins in fidelity entries match …" | every `source.paths` item is an `html_components`/`css_files` path in the inventory | skip the path check for `kind === 'design-system'` (the pin check still applies); their paths are theme/DAX/SVG/config files |
| "every source-based entry has a QA report without failures" | `report.upstream.commit` / `report.upstream.path` | for design systems check `report.failures` is empty and `report.upstreams` contains `{repository, commit}` of the entry |
| "template catalog covers all 91 templates and links ports" | every non-legacy entry is a port in `template-catalog.json` | exclude `kind === 'design-system'` from `sourceIds` |

The "files referenced by source-based entries exist" test passes as is (no `upstream_render` / `adaptation_render` keys; other paths exist).

## 3. `gallery/*` (fidelity gallery)

Optional: a "Design systems" group linking `components/fidelity/design-systems/specimen.html` per entry. If the gallery renders `evidence.upstream_render` / `adaptation_render`, guard for their absence (design systems have no single original rendering; paired evidence is `compare-tokens.png`).

## 4. `README.md` - row for the source-first table and the stage line

```
| [Design systems: PBI Theme, Peaches, City](components/fidelity/design-systems/SOURCE.md) | gusbavia/pbi-theme @ `3f3d2ac`, the-world-of-peaches @ `0692068`, city-sustainability-scorecard @ `87020be` (MIT) | `SOURCE_ADAPTATION_PENDING` | `VISUALLY_CHECKED` (Chromium; [evidence](docs/evidence/vf-07/)) |
```

and in the commands paragraph: `Design tokens: python -I scripts/build_design_systems.py --pbi-theme <clone> --peaches <clone> --city <clone> [--check]; browser QA: python scripts/qa_fidelity_design_systems.py [--evidence] [--city-upstream <clone>]`.

## 5. `docs/VISUAL_FIDELITY_ROADMAP.md` - checkpoint text

```
## Checkpoint (2026-12-09) — branch `vf/07-design-systems` (local, not pushed)
- **VF-07 done (pending owner review):** `scripts/build_design_systems.py` → `catalog/visual-fidelity/design-systems.json`; `components/fidelity/design-systems/` with `city.css` (--city-, stable names), `peaches.css` (--peach-), `pbi-theme.css` (--pbi-, engine output light+dark, moods, border styles, 21 shape + 9 button presets), `pbi-theme-engine.mjs`, `specimen.html`, `SOURCE.md`.
- **Tests run:** `node --test components/tests/fidelity-design-systems.test.mjs` (18 pass); build `--check`; `python scripts/qa_fidelity_design_systems.py --evidence --city-upstream <clone>` → 0 failures (token render 0.00 % diff; specimen 5 widths × light/dark/forced-colors/reduced-motion). Evidence `docs/evidence/vf-07/`.
- **NOT_RUN:** owner verdict; skill-generated theme comparison (skill not run by policy); Power BI import; Firefox/Safari; screen readers; real high-contrast theme; colour-vision simulation.
- **Material deviations awaiting decision:** D4 (8 unspecified pbi presets chosen from the Peaches theme), D6 (City sidebar photo → author panel navy).
- **Next action:** merge shared-file additions from `docs/handoff/design-systems.md`; VF-04 City ports can import `city.css`.
```

## 6. `THIRD_PARTY_NOTICES.md` - rows for the adapted-code table

```
| `components/fidelity/design-systems/pbi-theme.css`, `pbi-theme-engine.mjs` | gusbavia/pbi-theme @ `3f3d2ac7fc4761defffbc7f09a9c0c6c096d074e`: `references/color-engine.md`, `references/layout-templates.md`, `references/visual-types.md`, `references/accessibility.md`, `SKILL.md` | MIT, Copyright (c) 2026 Gus Bavia — `components/fidelity/design-systems/LICENSE-pbi-theme.txt` | Documented algorithm and tables implemented in JS/CSS; ambiguous rules resolved as listed in SOURCE.md (N-pbi-*); skill not installed or run |
| `components/fidelity/design-systems/peaches.css` | gusbavia/the-world-of-peaches @ `0692068e53acf75550c0290824f0fc0aa6090a8a`: `src/StaticResources/RegisteredResources/Peach.Themee8249776197099797.json`, `dax/*.dax` | MIT, Copyright (c) 2026 Gus Bavia — `components/fidelity/design-systems/LICENSE-the-world-of-peaches.txt` | Author colour/font/radius values as semantic custom properties; opt-in AA variant |
| `components/fidelity/design-systems/city.css` | gusbavia/city-sustainability-scorecard @ `87020be37c73b8b5e34c91407919987e55e75780`: `dax/**`, `src/Report/sections/*/visualContainers/*/config.json`, `src/StaticResources/RegisteredResources/Page_*.svg` (colour values only) | MIT, Copyright (c) 2026 Gus Bavia — `components/fidelity/design-systems/LICENSE-city-sustainability-scorecard.txt` | Literal author values with editorial role names; opt-in AA variant; no artwork copied |
```

Also change the pbi-theme row in the upstream table (line 12) from "Link and future optional fork" to "Link; documented algorithm adapted in `components/fidelity/design-systems/`".

## 7. `docs/COMPONENT_PROVENANCE.md` and `components/README.md`

One line each, after the Peaches KPI Row mention:

```
Design tokens derived from the same upstreams: [design systems](../components/fidelity/design-systems/SOURCE.md) (`city.css`, `peaches.css`, `pbi-theme.css`, specimen).
```

(in `components/README.md` the link is `fidelity/design-systems/SOURCE.md`).

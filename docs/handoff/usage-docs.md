# Usage docs (VF-09) — handoff

Branch `vf/09-usage-docs`. In progress; this file is completed at the end of the session.

## Library defects found

Raw notes, to be ordered by severity at the end. Nothing below was fixed (report only).

- KPI-1 `components/fidelity/peaches-kpi-row/peaches-kpi-row.mjs:228,233,261` (`renderPeachesKpiRow`): `idPrefix` is written into `id`, `aria-labelledby`, `aria-describedby` without escaping. Input: `renderPeachesKpiRow(input, { idPrefix: 'x" onfocus="alert(1)' })`. Expected: escaped or rejected (the module header says every caller-supplied value is escaped). Actual: `<article class="wop-hero" tabindex="0" … aria-labelledby="x" onfocus="alert(1)-hero-label" …>`. Same pattern: tower (`peaches-trade-tower.mjs:140`), peak card, dimension card, rank card, notifications panel.
- KPI-2 `peaches-kpi-row.mjs:274,282`: card explanations print "Growth of <abs %>" when the value fell. Input: `STRESS_INPUTS.surplusAndDecline` (exports -5.5 %). Actual: "Veloria leads global peach exports at $1.0B. Growth of 5.5% reflects rising demand." Expected: wording that follows the sign (may be source behaviour; then a recorded observation in SOURCE.md).
- KPI-3 `peaches-kpi-row.mjs:104-112` (`safeImageUrl`): `//cdn.example/x.png` (protocol-relative, another host) passes the "relative path" rule; a bare relative path `img/flag.png` is rejected. The header comment says "https:, relative paths or data:image". Expected: reject `//…`; accept or document bare relative paths.
- KPI-4 `peaches-kpi-row.mjs:171` `labels: { hero: null }` prints the word "null" (`undefined` prints "undefined"); `aliases: { Veloria: { a: 1 } }` prints "[object Object] Leads". No type check on label/alias values.
- KPI-5 `peaches-kpi-row.mjs:225` `renderPeachesKpiRow(input, null)` throws "Cannot destructure property 'idPrefix' of … as it is null" instead of treating null as no options.
- KPI-6 no range validation: negative tonnes/usd, fractional or zero years are accepted and printed ("-338%" share, "vs -1").
- TWR-1 `components/fidelity/peaches-trade-tower/peaches-trade-tower.mjs` (`renderTradeTower`): `idPrefix` unescaped in `id`/`aria-*` (same as KPI-1). Input `{ idPrefix: 'x" y="' }` → `<article class="wtt-row" tabindex="0" aria-labelledby="x" y="-l1" …>`.
- TWR-2 `computeTowerModel`: `producers: 'Maren Isles'` (not an array) throws the raw `TypeError: (input.producers ?? []).map is not a function`; a missing `producers` is reported as `RangeError: producers must contain at least 4 countries with production > 0` while `exporters`/`importers` report `TypeError: … must be an array`. Expected: one consistent "producers must be an array".
- TWR-3 `computeTowerModel` rankRows in single-country mode: the selected country is always followed by ranks 1 and 2, so `selectedCountry: { name: <the leader> }` prints the leader twice ("1 Tidewater Union", "1 Tidewater Union", "2 Brightwater"). Expected: no duplicate (may be source behaviour; then an observation in SOURCE.md).
- TWR-4 `computeTowerModel`: `globalImportTonnes` is validated in the export flow (where it is unused) but `globalExportTonnes` is not validated in the import flow; both `exporters` and `importers` must be arrays in either flow. The JSDoc marks all of them as plainly required.
- TWR-5 `computeTowerModel`: an unknown `selectedCountry.name` (typo, or a name given in its alias form) is not an error: the tile shows "$0/year", "0K tonnes", "#– of N" and an empty rank cell. The JSDoc says the name "must be in the flow list or have zero trade".

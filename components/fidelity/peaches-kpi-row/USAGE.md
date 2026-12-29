# Peaches KPI row — how to use it

A row of four tiles: a dark hero tile (headline total, change, leader, source line) and three white cards (value, change against the previous year, a two-line footer). Each tile carries a short explanation that appears on hover, keyboard focus or tap. It is a port of one Power BI HTML measure; provenance, deviations and pixel evidence are in [SOURCE.md](./SOURCE.md). This file is for people who want to put their own numbers in it.

## When to use it, when not

Use it for a commodity-style summary with exactly this shape: one produced quantity in **tonnes**, export and import values in **US dollars**, a derived trade balance, and a named leader for production, exports and imports.

Do not use it when
- your metrics are not production / exports / imports / balance: the explanation sentences, the `$`, `B`, `M`, `t` and `tons` units and the word "countries" are fixed (see [Hard-wired copy](#hard-wired-copy)). For other domains use the domain-neutral kit in `components/kit/` (built separately; not part of this folder), not this port;
- your totals are small: production below 50 000 t prints `0.0M`, values below 50 million dollars print `$0.0B` (no automatic unit scaling);
- you need more or fewer than four tiles, or a tile that reacts to a click: the row only displays `activeMetric`, it never changes it and emits no events.

## Files to load

| File | Why |
|---|---|
| `components/fidelity/fonts/fonts.css` (+ the `woff2` files beside it) | Jost 300–600 for all text, Cormorant Garamond 700 for the hero value. Without it the row falls back to `system-ui` / `Georgia` and the hero value is visibly different. |
| `components/fidelity/peaches-kpi-row/peaches-kpi-row.css` | All layout and colour; scoped under `.wop-kpi`. Load after `fonts.css` (order only matters for readability; the two do not overlap). |
| `components/fidelity/peaches-kpi-row/peaches-kpi-row.mjs` | ES module; it imports `rounding.mjs` beside it and nothing else. |

The page below works as soon as `components/fidelity/peaches-kpi-row/` and `components/fidelity/fonts/` are served from the same site (any static server; ES modules do not load from `file://`). It is the file [`usage-example.html`](./usage-example.html), embedded by `scripts/build_usage_docs.py` and opened in Chromium by `scripts/qa_usage_examples.py`.

<!-- usage:begin example usage-example.html -->
```html
<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Peaches KPI row - usage example (fictional data)</title>
<link rel="stylesheet" href="../fonts/fonts.css">
<link rel="stylesheet" href="./peaches-kpi-row.css">
<style>body { margin: 16px; background: #F5F5F4; } /* the cards are white and borderless: give the page a tint */</style>
</head>
<body>
<div id="kpi"></div>
<script type="module">
import { mountPeachesKpiRow } from './peaches-kpi-row.mjs';

// Fictional: kelp carried by the Harbourline Ferry Network between invented island states.
const input = {
  subject: 'kelp',
  productionYear: 2025,
  tradeYear: 2025,
  activeMetric: 'Export Value',
  production: { tonnes: 8_420_000, previousTonnes: 8_610_000, producingCountries: 9, leader: { name: 'Maren Isles', tonnes: 3_150_000 } },
  exports: {
    usd: 1_380_000_000,
    previousUsd: 1_240_000_000,
    leader: { name: 'Skerry Republic', usd: 512_000_000, flagUrl: "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 11'%3E%3Crect width='16' height='11' fill='%23134e5e'/%3E%3Cpath d='M0 7h16v4H0z' fill='%23e8c468'/%3E%3C/svg%3E" },
  },
  imports: { usd: 1_120_000_000, previousUsd: 1_190_000_000, leader: { name: 'Tidewater Union', usd: 298_000_000 } },
  tradeVolume: { exportTonnes: 2_260_000, importTonnes: 2_140_000 },
  sourceLabel: 'Harbourline freight ledger',
  heroImageUrl: "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 96 42' preserveAspectRatio='none'%3E%3Crect width='96' height='42' fill='%23123a4a'/%3E%3Cpath d='M0 28q12-8 24 0t24 0 24 0 24 0v14H0z' fill='%231f6f7a'/%3E%3C/svg%3E",
  labels: { regionLabel: 'Kelp trade indicators' },
  aliases: { 'Skerry Republic': 'Skerry' },
};

const view = mountPeachesKpiRow(document.querySelector('#kpi'), input);
// view.update(nextInput) re-renders; view.destroy() removes the listeners and the markup.
</script>
</body>
</html>
```
<!-- usage:end example -->

<!-- usage:begin renders input.schema.json -->
Text the second example prints (asserted by the test): `8.4M`, `-2.2% vs 2024`, `#1 Maren Isles · 3.2M t · 37% share`, `9 countries · Harbourline freight ledger 2025`, `$1.4B`, `+11.3%`, `Skerry Leads`, `$0.5B`, `37.1% share`, `$1.1B`, `-5.9%`, `$298M`, `26.6% share`, `$0.3B`, `+420.0%`, `4.4M tons`, `27%`.
<!-- usage:end renders -->

The same input is `examples[1]` of [`input.schema.json`](./input.schema.json); `examples[0]` is the demo fixture `BASE_INPUT` from [`fixtures.mjs`](./fixtures.mjs) (a peach trade deficit with flags and hero art).

## API

<!-- usage:begin api -->
| Export | Signature | `length` | Source comment |
|---|---|---|---|
| `roundHalfAway` | `roundHalfAway(…)` | 1 | Re-export. |
| `SOURCE` | constant (object) | – |  |
| `METRICS` | constant (array) | – |  |
| `DEFAULT_ALIASES` | constant (object) | – | Same country-name shortening as the source SUBSTITUTE() chain. |
| `formatFixed` | `formatFixed(value, pattern)` | 2 | FORMAT(x, "0.0") / "0" / "0.#" / "0.##" / "#,##0" equivalents. |
| `formatPercent` | `formatPercent(ratio, decimals)` | 2 | FORMAT(x, "0.0%") / "0%" equivalents. |
| `divide` | `divide(numerator, denominator)` | 2 | DIVIDE(a, b, 0) |
| `safeImageUrl` | `safeImageUrl(url)` | 1 |  |
| `idStem` | `idStem(idPrefix, fallback)` | 2 | Stem of the ids and `aria-*` references a component writes. |
| `computeKpiRowModel` | `computeKpiRowModel(input)` | 1 | Derive every display value the source DAX computes. |
| `escapeHtml` | `escapeHtml(value)` | 1 |  |
| `renderPeachesKpiRow` | `renderPeachesKpiRow(input, options)` | 2 | Render the KPI row as an HTML string (all dynamic values escaped). |
| `toggleExplanation` | `toggleExplanation(tiles, tile, attribute = 'data-explain')` | 2 | A tap on a tile that explains itself: opens it, or closes it when it is open. |
| `wireDismissReset` | `wireDismissReset(target, selector)` | 2 | Takes `data-dismissed` back when a mouse moves over a tile or the focus leaves it. |
| `mountPeachesKpiRow` | `mountPeachesKpiRow(target, input, options = {})` | 2 | Mount into a DOM element. |
<!-- usage:end api -->

- **`renderPeachesKpiRow(input, { idPrefix })`** returns the markup as a string: one `<section class="wop-kpi">`. `idPrefix` (optional string) is the stem of the element ids that link each tile to its label and explanation; the default is `wop-kpi-<n>` with a counter that increases on every call in the module instance. Pass your own when you render on a server, render the same row twice, or need stable ids. It must start with a letter and hold only letters, digits, `-` and `_` (at most 64 characters); anything else throws `TypeError`. Passing `null` as the second argument throws.
- **`mountPeachesKpiRow(target, input, options)`** renders into `target` (replacing its children) and returns a handle:
  - `update(nextInput)` re-renders from a complete new input (no partial updates). Keyboard focus inside the row and a tapped-open explanation are lost.
  - `destroy()` removes the two listeners and empties `target`.
  - `options` is passed to `renderPeachesKpiRow` (`idPrefix`).
  - Throws `TypeError: target must be a DOM element` when `target` has no `replaceChildren`.
- **`computeKpiRowModel(input)`** returns the formatted display values keyed by the source DAX variable names (`_ProdFmt`, `_EDF`, `_BalFmt`, …) plus the unformatted ratios. Use it to test your data or to build another view; the keys are not a stable public contract.
- There are no events or callbacks. To make tiles selectable, listen for clicks on `[data-metric]` yourself and call `update({ ...input, activeMetric })`.
- `formatFixed`, `formatPercent`, `divide`, `escapeHtml`, `safeImageUrl` are helpers the other ports import; `SOURCE`, `METRICS`, `DEFAULT_ALIASES` are frozen constants.

## Input

Schema: [`input.schema.json`](./input.schema.json) (JSON Schema 2020-12). The table is generated from it.

<!-- usage:begin input input.schema.json -->
| Field | Type | Required | Default | Meaning, units, formatting, behaviour when missing |
|---|---|---|---|---|
| `subject` | string \| null | no | `"peach"` | Singular noun placed in the four explanation sentences ("Global kelp production reached …"). Missing or null: "peach". An empty or blank string throws. Limits: not blank. |
| `productionYear` | integer | yes | – | Year of the production figures. Printed rounded to a whole number in the hero footer and explanation; the hero change reads "vs &lt;productionYear - 1&gt;". A fraction, 0 or a negative year throws. Limits: ≥ 1. |
| `tradeYear` | integer | yes | – | Year of the trade figures. Only &lt;tradeYear - 1&gt; is printed ("vs 2024" on the three cards). A fraction, 0 or a negative year throws. Limits: ≥ 1. |
| `activeMetric` | "Production" \| "Export Value" \| "Import Value" \| "Trade Balance" \| null | no | `"Production"` | Tile marked as selected (data-active="true", aria-current="true"). A selected card gets the warm background and a border; the hero tile gets the attributes but no visual change. Missing or null: "Production". |
| `production` | object | yes | – | Hero tile figures. |
| `production.tonnes` | number | yes | – | Total production in tonnes. Printed in millions with one decimal (26 480 000 → "26.5M"); anything below 50 000 prints "0.0M". Also the denominator of the leader share and of the EXPORTED ratio. A negative number throws. Limits: ≥ 0. |
| `production.previousTonnes` | number | yes | – | Previous-year production in tonnes. Change = (tonnes - previousTonnes) / previousTonnes, printed with a sign and at most one decimal ("+2.2%", "-7%"); 0 here prints "+0%". A negative number throws. Limits: ≥ 0. |
| `production.producingCountries` | integer | yes | – | Count printed as "&lt;n&gt; countries" in the hero footer and explanation. A fraction or a negative number throws. Limits: ≥ 0. |
| `production.leader` | object | yes | – | Largest producer. |
| `production.leader.name` | string | yes | – | Printed as "#1 &lt;name&gt;" and twice in the explanation. Not shortened by aliases and not truncated: a long name wraps inside the hero. Limits: not blank. |
| `production.leader.tonnes` | number | yes | – | Leader production in tonnes. Printed in millions with at most one decimal ("16.9M t") and as a whole-percent share of production.tonnes ("64% share"). A negative number throws; a leader larger than the total is not checked (the share goes above 100 %). Limits: ≥ 0. |
| `exports` | object | yes | – | EXPORT VALUE card. |
| `exports.usd` | number | yes | – | Export value in US dollars. Printed in billions with one decimal ("$2.6B"); below 50 million prints "$0.0B". The dollar sign and the B suffix are fixed. A negative number throws. Limits: ≥ 0. |
| `exports.previousUsd` | number | yes | – | Previous-year export value. Change printed with sign and one decimal ("+6.5%"); 0 here prints "+0.0%". A negative number throws. Limits: ≥ 0. |
| `exports.leader` | object | yes | – | Largest exporter. |
| `exports.leader.name` | string | yes | – | Looked up in aliases, then printed as "&lt;NAME&gt; LEADS" (upper-cased by CSS, one line, ellipsis when too long) and in the explanation. Limits: not blank. |
| `exports.leader.usd` | number | yes | – | Leader export value in US dollars, printed in billions with one decimal ("$1.0B") and as a share of exports.usd with one decimal ("38.6% share"). A negative number throws. Limits: ≥ 0. |
| `exports.leader.flagUrl` | string \| null | no | – | 16 × 11 px image after the leader name. Accepted: https: URLs, relative paths (img/flag.png, ./flag.png, ../flag.png, /flag.png) and data:image/(png\|jpeg\|webp\|svg+xml) URIs. Anything else (http:, //host paths, a path with a backslash, tab or line break, a path with a colon, other data types, non-strings) is dropped without an error. Missing or null: no image. |
| `imports` | object | yes | – | IMPORT VALUE card. |
| `imports.usd` | number | yes | – | Import value in US dollars, printed in billions with one decimal ("$2.9B"). A negative number throws. Limits: ≥ 0. |
| `imports.previousUsd` | number | yes | – | Previous-year import value; change printed with sign and one decimal ("+7.8%"). A negative number throws. Limits: ≥ 0. |
| `imports.leader` | object | yes | – | Largest importer. |
| `imports.leader.name` | string | yes | – | Looked up in aliases, then printed as "&lt;NAME&gt; LEADS" and in the explanation. Limits: not blank. |
| `imports.leader.usd` | number | yes | – | Leader import value in US dollars. Unlike the export leader it is printed in whole millions with thousands separators ("$431M", "$1,235M"), plus the share of imports.usd with one decimal. A negative number throws. Limits: ≥ 0. |
| `imports.leader.flagUrl` | string \| null | no | – | Same rules as exports.leader.flagUrl. |
| `tradeVolume` | object | yes | – | Bottom lines of the TRADE BALANCE card. The balance itself is derived: exports.usd - imports.usd, printed as "$0.3B" (green, surplus) or "-$0.3B" (red, deficit); its change is (balance - previous balance) / \|previous balance\|. |
| `tradeVolume.exportTonnes` | number | yes | – | Exported quantity in tonnes. VOLUME = (exportTonnes + importTonnes) in millions with one decimal ("3.8M tons"); EXPORTED = exportTonnes / production.tonnes as a whole percent ("7%"). A negative number throws. Limits: ≥ 0. |
| `tradeVolume.importTonnes` | number | yes | – | Imported quantity in tonnes; only used in VOLUME. A negative number throws. Limits: ≥ 0. |
| `sourceLabel` | string | yes | – | Data source named in the hero footer ("9 countries · &lt;sourceLabel&gt; 2025"). Required so that a deployment never cites a source by default. Limits: not blank. |
| `heroImageUrl` | string \| null | no | – | Background image of the hero tile (cover, anchored 80 % from the left, under a dark gradient). Same URL rules as flagUrl. Missing, null or rejected: the tile keeps its dark background (--wop-hero-bg). |
| `labels` | object \| null | no | – | Overrides for the ten fixed labels; unlisted keys keep their default. A null or undefined entry keeps the default text; any other value that is not a string throws (labels.hero must be a string). An empty string prints no text. |
| `labels.hero` | string | no | `"GLOBAL PRODUCTION"` | Hero tile heading. |
| `labels.heroUnit` | string | no | `"TONNES"` | Unit after the hero heading, printed as "· TONNES". |
| `labels.exports` | string | no | `"EXPORT VALUE"` | Heading of the first card. |
| `labels.imports` | string | no | `"IMPORT VALUE"` | Heading of the second card. |
| `labels.balance` | string | no | `"TRADE BALANCE"` | Heading of the third card. |
| `labels.volume` | string | no | `"VOLUME"` | First bottom-line caption of the third card. |
| `labels.exported` | string | no | `"EXPORTED"` | Second bottom-line caption of the third card. |
| `labels.whyThisMatters` | string | no | `"WHY THIS MATTERS"` | Pill above the hero explanation. |
| `labels.howToRead` | string | no | `"HOW TO READ"` | Title of the three card explanations. |
| `labels.regionLabel` | string | no | `"Key indicators"` | aria-label of the &lt;section&gt; landmark. |
| `aliases` | object \| null | no | – | Full name → short name for the export and import leaders, merged over the built-in map (United States of America → USA, Russian Federation → Russia, Iran (Islamic Republic of) → Iran). Not applied to production.leader.name. |
| `aliases.<key>` | string | no | – | Short name printed instead of the key. |
<!-- usage:end input -->

### What throws

Validation runs before anything is rendered; the first failing field is reported. `mount…` and `update` throw the same errors and leave the previous markup in place.

<!-- usage:begin throws input.schema.json -->
| Input | Why | Error | Message |
|---|---|---|---|
| `the input` = `null` | input is not an object | `TypeError` | `input must be an object` |
| `productionYear` missing | missing or not a finite number | `TypeError` | `productionYear must be a finite number` |
| `tradeYear` missing | missing or not a finite number | `TypeError` | `tradeYear must be a finite number` |
| `production` missing | missing group: the first member checked is reported | `TypeError` | `production.tonnes must be a finite number` |
| `production.tonnes` missing | missing or not a finite number | `TypeError` | `production.tonnes must be a finite number` |
| `production.tonnes` = `"8420000"` | numeric string instead of a number | `TypeError` | `production.tonnes must be a finite number` |
| `production.previousTonnes` missing | missing or not a finite number | `TypeError` | `production.previousTonnes must be a finite number` |
| `production.producingCountries` missing | missing or not a finite number | `TypeError` | `production.producingCountries must be a finite number` |
| `production.leader` missing | missing group | `TypeError` | `production.leader.name must be a non-empty string` |
| `production.leader.name` missing | missing, not a string, or blank | `TypeError` | `production.leader.name must be a non-empty string` |
| `production.leader.tonnes` missing | missing or not a finite number | `TypeError` | `production.leader.tonnes must be a finite number` |
| `exports` missing | missing group | `TypeError` | `exports.usd must be a finite number` |
| `exports.usd` missing | missing or not a finite number | `TypeError` | `exports.usd must be a finite number` |
| `exports.previousUsd` missing | missing or not a finite number | `TypeError` | `exports.previousUsd must be a finite number` |
| `exports.leader` missing | missing group | `TypeError` | `exports.leader.name must be a non-empty string` |
| `exports.leader.name` missing | missing, not a string, or blank | `TypeError` | `exports.leader.name must be a non-empty string` |
| `exports.leader.usd` missing | missing or not a finite number | `TypeError` | `exports.leader.usd must be a finite number` |
| `imports` missing | missing group | `TypeError` | `imports.usd must be a finite number` |
| `imports.usd` missing | missing or not a finite number | `TypeError` | `imports.usd must be a finite number` |
| `imports.previousUsd` missing | missing or not a finite number | `TypeError` | `imports.previousUsd must be a finite number` |
| `imports.leader` missing | missing group | `TypeError` | `imports.leader.name must be a non-empty string` |
| `imports.leader.name` missing | missing, not a string, or blank | `TypeError` | `imports.leader.name must be a non-empty string` |
| `imports.leader.usd` missing | missing or not a finite number | `TypeError` | `imports.leader.usd must be a finite number` |
| `tradeVolume` missing | missing group | `TypeError` | `tradeVolume.exportTonnes must be a finite number` |
| `tradeVolume.exportTonnes` missing | missing or not a finite number | `TypeError` | `tradeVolume.exportTonnes must be a finite number` |
| `tradeVolume.importTonnes` missing | missing or not a finite number | `TypeError` | `tradeVolume.importTonnes must be a finite number` |
| `sourceLabel` missing | missing, not a string, or blank | `TypeError` | `sourceLabel must be a non-empty string` |
| `sourceLabel` = `"   "` | blank string | `TypeError` | `sourceLabel must be a non-empty string` |
| `subject` = `""` | empty string (null and missing are accepted) | `TypeError` | `subject must be a non-empty string` |
| `activeMetric` = `"Sales"` | not one of the four metric names (case-sensitive) | `RangeError` | `activeMetric must be one of Production, Export Value, Import Value, Trade Balance` |
| `productionYear` = `2025.5` | not an integer | `TypeError` | `productionYear must be an integer year` |
| `productionYear` = `0` | 0 or a negative year (the row would print "vs -1") | `RangeError` | `productionYear must be 1 or later` |
| `tradeYear` = `2025.5` | not an integer | `TypeError` | `tradeYear must be an integer year` |
| `tradeYear` = `-2025` | 0 or a negative year | `RangeError` | `tradeYear must be 1 or later` |
| `production.tonnes` = `-8420000` | negative tonnes (the same check on every tonnes and usd member) | `RangeError` | `production.tonnes must not be negative` |
| `production.producingCountries` = `8.5` | a count that is not a whole number | `TypeError` | `production.producingCountries must be a whole number` |
| `exports.usd` = `-1380000000` | negative dollars | `RangeError` | `exports.usd must not be negative` |
| `imports.leader.usd` = `-298000000` | negative dollars | `RangeError` | `imports.leader.usd must not be negative` |
| `tradeVolume.importTonnes` = `-1` | negative tonnes | `RangeError` | `tradeVolume.importTonnes must not be negative` |
<!-- usage:end throws -->

### What is accepted silently

<!-- usage:begin fallbacks input.schema.json -->
| Input | Result (no error) |
|---|---|
| `subject` missing | The copy says "peach". |
| `activeMetric` missing | The hero tile is the selected one. |
| `heroImageUrl` missing | No &lt;img&gt;; the hero keeps its dark background. |
| `heroImageUrl` = `"img/hero.jpg"` | A bare relative path is used as it is. |
| `heroImageUrl` = `"/\\evil.example/hero.jpg"` | A path with a backslash is dropped without an error (a browser would read it as another host): no &lt;img&gt;. |
| `exports.leader.flagUrl` = `"http://example.invalid/flag.png"` | http: is rejected without an error: no flag image. |
| `labels` missing | Default labels; the landmark is named "Key indicators". |
| `aliases` missing | Leader names are printed in full (built-in aliases still apply). |
| `production.previousTonnes` = `0` | Division by zero is treated as no change. |
| `production.tonnes` = `48200` | No automatic unit scaling: a small total prints as zero millions. |
<!-- usage:end fallbacks -->

Not validated: a leader larger than its total (the share goes above 100 %), a leader that is not in fact the largest, a `tradeYear` far from `productionYear`. Since 2026-12-25 negative tonnes or dollars, a fractional count and a year that is not an integer from 1 up throw (KPI-6); the source measure has no such check.

## Hard-wired copy

These strings come from the source report and cannot be changed through the input (`labels` covers only the ten headings listed above). Angle brackets mark the inserted values.

<!-- usage:begin hard-wired -->
- `Global <subject> production reached <value> tonnes in <year>, driven primarily by <leader>. With <share> of world output (<value> t), <leader> dominates while <n> countries contribute to the supply chain.`
- `<leader> leads global <subject> exports at <value>. Growth of <pct> reflects rising demand.`
- `<leader> leads global <subject> imports at <value>. Growth of <pct> signals expanding demand.`
- `Global <subject> trade runs a deficit|surplus of <value>. Volume reached <value> with <pct> of production exported.`
- `vs <year>`
- `#1 <leader> · <value> t · <pct> share`
- `<n> countries · <sourceLabel> <year>`
- `<leader> Leads`
- `<pct> share`
- `$ … B, $ … M, … M, … M tons (currency symbol and unit suffixes)`
- `, up / , down / , deficit / , surplus (screen-reader-only words after each change)`
<!-- usage:end hard-wired -->

Two consequences: the card explanations say "Growth of …" with the absolute change even when the value fell, and the hero sentence says the leader "dominates" whatever its share. If that wording does not fit, this is the wrong component — use the kit.

## Theming

The stylesheet reads these custom properties. Most are **declared on `.wop-kpi` itself**, so setting them on `:root` or on a wrapper has no effect (measured: `:root { --wop-acc: … }` leaves the title colour unchanged). Override them with a rule that targets `.wop-kpi` and comes later or is more specific, e.g. `.my-page .wop-kpi { --wop-acc: #8a4b20; }`.

<!-- usage:begin css-vars -->
| Property | Default | Declared on | Effect |
|---|---|---|---|
| `--wop-ink` | `#3D2F28` | `.wop-kpi` | KPI values and the bold figures in the card footers. |
| `--wop-sub` | `#6B5D52` | `.wop-kpi` | Card labels, "vs &lt;year&gt;", leader and share text, explanation text, balance icon. |
| `--wop-acc` | `#C96A3A` | `.wop-kpi` | Export arrow icon, "HOW TO READ" title, focus outline. On the warm overlay it reaches 3.28:1 only; darken it where AA is required. |
| `--wop-grn` | `#4A7A3B` | `.wop-kpi` | Rising change (text and icon) and a surplus balance value. |
| `--wop-red` | `#C44B3F` | `.wop-kpi` | Falling change (text and icon) and a deficit balance value. |
| `--wop-div` | `#F0EBE4` | `.wop-kpi` | Rule above the footer of an unselected card. |
| `--wop-imp-acc` | `#D4A86A` | `.wop-kpi` | Import arrow icon (read by the markup's inline SVG, not by the stylesheet). |
| `--wop-warm` | `#F5EFE6` | `.wop-kpi` | Background of the selected card and of every card's explanation overlay. |
| `--wop-border` | `#D5CEC7` | `.wop-kpi` | 1 px border of the selected card. |
| `--wop-active-rule` | `#E8E0D6` | `.wop-kpi` | Rule above the footer of the selected card. |
| `--wop-hero-bg` | `#2C1F17` | `.wop-kpi` | Hero tile colour behind (or instead of) the image. |
| `--u` | `min(calc(100cqw / 982), 1.6px)` | `.wop-kpi .wop-row`; also `1px` on `.wop-kpi .wop-row`, `1.15px` on `.wop-kpi .wop-row` | Internal unit on .wop-row: every length is a multiple of it. 1 px at a 982 px container, proportional up to 1.6 px, fixed 1 px at ≤ 900 px and 1.15 px at ≤ 560 px. Override only to pin the scale. |
<!-- usage:end css-vars -->

Other colours (the hero gradient and its white text, the card white, the hero explanation overlay) are literals in the stylesheet. The matching token file is [`design-systems/peaches.css`](../design-systems/peaches.css); the row does not read `--peach-*` itself, map them where needed: `.wop-kpi { --wop-ink: var(--peach-text-primary); --wop-sub: var(--peach-text-secondary); --wop-acc: var(--peach-accent); --wop-grn: var(--peach-positive); --wop-div: var(--peach-divider); --wop-imp-acc: var(--peach-accent-import); --wop-warm: var(--peach-surface-warm-strong); --wop-border: var(--peach-border-strong); }`. `--peach-negative` (`#C62828`) is not the row's red (`#C44B3F`).

## Sizing and responsive behaviour

- The row is `width: 100%` of its parent and sets its own height. `.wop-kpi` is a size container (`container-type: inline-size`), so it must not sit in a parent whose width depends on its content (an unsized inline-block, a `width: max-content` box, a shrink-to-fit flex item): give the host a definite width.
- Reference size 982 × 210 px. Above 900 px the whole composition scales with the container (`--u` = container width / 982), up to 1.6× (336 px high from a 1571 px container).
- 900 px and narrower (container, not viewport): the hero spans the full width (at least 210 px high) and the three cards sit in one row beneath it (at least 196 px high) at 1× scale.
- 560 px and narrower: one column at 1.15× scale; the two footer lines of a card flow side by side and wrap when they do not fit.
- Measured in Chromium: a 2000 px container stays at 336 px high; in an `inline-block` host the row collapses to 0 px wide. No horizontal overflow at 1440 and 390 px viewports (`docs/evidence/usage-docs/report.json`).
- The three cards are white with no border (only the selected one has a border): on a white page they disappear. The source page is `#F5F5F4`.
- Long leader names: one line with an ellipsis in the card footers; the hero's `#1 <name> …` line wraps.

## Interaction and accessibility

What you can rely on:
- Each tile is an `<article tabindex="0">` named by its heading (`aria-labelledby`) and described by its explanation (`aria-describedby`); the row is a `<section>` landmark named by `labels.regionLabel`. The selected tile has `aria-current="true"`.
- The explanation shows on hover, on `:focus-visible` (2 px outline in `--wop-acc`) and, after `mount…`, on touch or pen tap (tap again or tap another tile to close; Esc closes a tapped tile).
- Screen-reader-only words follow the change on the three cards: "up", "down", "surplus", "deficit" (the hero has none).
- `prefers-reduced-motion: reduce` removes the 0.35 s fade. `forced-colors: active` gives tiles a `CanvasText` border and opaque system-colour overlays.

Known gaps:
- Tap and Esc handling exist only after `mountPeachesKpiRow`; markup from `renderPeachesKpiRow` alone has hover and focus (pure CSS) but no touch toggle.
- Esc does not dismiss an explanation opened by hover or keyboard focus (WCAG 1.4.13), and the explanation covers the figures while shown.
- The tiles are focusable but not operable (no role, no action); screen readers announce them as articles.
- "HOW TO READ" is 3.28:1 on the warm overlay (below AA for small text) unless `--wop-acc` is darkened. Decorative flags and the hero image have empty `alt`.
- Not run: screen readers, Firefox, Safari, a real Windows contrast theme.

## Server-side and string rendering

`renderPeachesKpiRow` and `computeKpiRowModel` need no DOM (the Node test calls them directly). Pass `idPrefix` so ids are stable between server and client. To hydrate, call `mountPeachesKpiRow` on the same container: it re-renders (it does not attach to existing markup). All input values are HTML-escaped; an unsafe `idPrefix` is refused.

## Limits and deviations worth knowing

- Fixed units and scales (millions of tonnes, billions of dollars; the import leader alone in millions) and US-style number formatting (`1,235`, `.` decimal); no locale option.
- The hero "trend" icon is always the rising glyph, even when production fell (kept from the source).
- `productionYear` and `tradeYear` are independent; the cards print `tradeYear - 1`, the hero `productionYear - 1`.
- Image URLs: `https:`, `/…`, `./…`, `../…` and `data:image/(png|jpeg|webp|svg+xml)` only; everything else is dropped silently. That includes `//host/path`, which names another host.
- Material deviations from the source (full list in SOURCE.md): the photo and flags are not shipped (bring your own), and the two narrow layouts do not exist upstream.
- Defects found while writing this file are listed in [`docs/handoff/usage-docs.md`](../../../docs/handoff/usage-docs.md).

## Links

[SOURCE.md](./SOURCE.md) (provenance, deviations, evidence) · [demo.html](./demo.html) · [fixtures.mjs](./fixtures.mjs) · [input.schema.json](./input.schema.json) · [usage-example.html](./usage-example.html) · evidence: [`docs/evidence/vf-03/`](../../../docs/evidence/vf-03/), [`docs/evidence/usage-docs/report.json`](../../../docs/evidence/usage-docs/report.json) · tests: [`components/tests/usage-docs.test.mjs`](../../tests/usage-docs.test.mjs)

# Peaches trade tower — how to use it

A narrow white column (198 × 551 px at source size) with three stacked tiles and a ranking: trade penetration (traded quantity as a share of production), the four largest producers with their export rate, the leading exporter or importer, and a top-three list. Each tile shows an explanation on hover, focus or tap. It ports one Power BI HTML measure; provenance and pixel evidence are in [SOURCE.md](./SOURCE.md).

## When to use it, when not

Use it beside a map or chart when you have, for one commodity: world production, world exports or imports in tonnes (both if the reader can switch the flow), a list of producers, and per-country trade values in US dollars for at least three countries.

Do not use it when
- the subject is not production and trade between countries: every heading and sentence is fixed English copy with no label option (see [Hard-wired copy](#hard-wired-copy)). For other domains use the domain-neutral kit in `components/kit/` (built separately; not part of this folder);
- you have fewer than four producers or fewer than three trading countries: the component throws rather than render a shorter list;
- you need a wide or responsive block: the tower only scales in proportion to its width and stops at 316.8 px.

## Files to load

| File | Why |
|---|---|
| `components/fidelity/peaches-trade-tower/peaches-trade-tower.css` | All layout and colour; scoped under `.wtt`. No font file: the tower uses the system UI font. |
| `components/fidelity/peaches-trade-tower/peaches-trade-tower.mjs` | ES module. It imports `../peaches-kpi-row/peaches-kpi-row.mjs` (number formats, escaping), so serve that folder too. |

The page below is [`usage-example.html`](./usage-example.html): import flow with one country selected. It works when `components/fidelity/peaches-trade-tower/` and `components/fidelity/peaches-kpi-row/` are served from the same site.

<!-- usage:begin example usage-example.html -->
```html
<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Peaches trade tower - usage example (fictional data)</title>
<link rel="stylesheet" href="./peaches-trade-tower.css">
<style>
  body { margin: 16px; background: #F5F5F4; }
  #tower { width: 198px; } /* the tower is as wide as its host, up to 316.8 px; 198 px is the source size */
</style>
</head>
<body>
<div id="tower"></div>
<script type="module">
import { mountTradeTower } from './peaches-trade-tower.mjs';

// Fictional: kelp carried by the Harbourline Ferry Network between invented island states.
const input = {
  flow: 'import',
  globalProductionTonnes: 8_420_000,
  globalExportTonnes: 2_260_000,
  globalImportTonnes: 2_140_000,
  producers: [
    { name: 'Maren Isles', productionTonnes: 3_150_000, exportTonnes: 610_000 },
    { name: 'Skerry Republic', productionTonnes: 1_920_000, exportTonnes: 905_000 },
    { name: 'Tidewater Union', productionTonnes: 1_240_000, exportTonnes: 48_000 },
    { name: 'Ansel Quay Free Port', productionTonnes: 870_000, exportTonnes: 402_000 },
    { name: 'Gullhaven', productionTonnes: 560_000, exportTonnes: 121_000 },
  ],
  exporters: [
    { name: 'Skerry Republic', valueUsd: 512_000_000, quantityTonnes: 905_000 },
    { name: 'Maren Isles', valueUsd: 371_000_000, quantityTonnes: 610_000 },
    { name: 'Ansel Quay Free Port', valueUsd: 236_000_000, quantityTonnes: 402_000 },
    { name: 'Gullhaven', valueUsd: 88_500_000, quantityTonnes: 121_000 },
  ],
  importers: [
    { name: 'Tidewater Union', valueUsd: 298_000_000, quantityTonnes: 566_000 },
    { name: 'Brightwater', valueUsd: 214_000_000, quantityTonnes: 431_000 },
    { name: 'Lantern Rock', valueUsd: 187_500_000, quantityTonnes: 352_000, flagUrl: "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 15'%3E%3Crect width='24' height='15' fill='%23134e5e'/%3E%3Ccircle cx='12' cy='7.5' r='4' fill='%23e8c468'/%3E%3C/svg%3E" },
    { name: 'Cormorant Sound', valueUsd: 96_000_000, quantityTonnes: 204_000 },
  ],
  selectedCountry: { name: 'Lantern Rock', productionTonnes: 310_000 },
  aliases: { 'Ansel Quay Free Port': 'Ansel Quay' },
};

const view = mountTradeTower(document.querySelector('#tower'), input);
// view.update(nextInput) re-renders; view.destroy() removes the listeners and the markup.
</script>
</body>
</html>
```
<!-- usage:end example -->

<!-- usage:begin renders input.schema.json -->
Text the second example prints (asserted by the test): `114% / 25%`, `Lantern Rock imports vs production`, `Lantern Rock imports 113.5% of its production. Global avg: 25%.`, `Ansel Quay`, `$187.5M/year`, `Lantern Rock: $187.5M (352K tonnes), #3 of 4.`, `GLOBAL RANKING`, `(23.6%)`.
<!-- usage:end renders -->

The same input is `examples[1]` of [`input.schema.json`](./input.schema.json); `examples[0]` is the demo fixture `BASE_TOWER` from [`fixtures.mjs`](./fixtures.mjs) (export flow, no country selected).

## API

<!-- usage:begin api -->
| Export | Signature | `length` | Source comment |
|---|---|---|---|
| `SOURCE` | constant (object) | – |  |
| `TOWER_ALIASES` | constant (object) | – | Source substitution chain for ranking names (_R1.._R3, _SelCountry). |
| `computeTowerModel` | `computeTowerModel(input)` | 1 |  |
| `renderTradeTower` | `renderTradeTower(input, options = {})` | 1 |  |
| `mountTradeTower` | `mountTradeTower(target, input, options = {})` | 2 |  |
<!-- usage:end api -->

- **`renderTradeTower(input, { idPrefix })`** returns one `<section class="wtt" data-flow="export|import">` as a string. `idPrefix` (optional) is the stem of the ids linking tiles to their headings and explanations; default `wtt-<n>` from a counter that grows with every call. It must start with a letter and hold only letters, digits, `-` and `_` (at most 64 characters); anything else throws `TypeError`.
- **`mountTradeTower(target, input, options)`** renders into `target` (replacing its children) and returns `{ update(nextInput), destroy() }`. `update` needs a complete input and re-renders everything (focus inside the tower and a tapped-open explanation are lost; the fade-in animation runs again). `destroy` removes the two listeners and empties `target`. Throws `TypeError: target must be a DOM element` when `target` has no `replaceChildren`.
- **`computeTowerModel(input)`** returns the display strings (`k1Value`, `k1Delta`, `gap[]`, `topLabel`, `rankRows[]`, …) and `warnings`, a list of sentences about input that is drawn as the source draws it but is probably not what you meant (today: a selected country that is in none of the lists, a ranking that names one country twice or two countries with the same short form, and with `sparse: true` a table with fewer rows than the source shows). The list is empty for ordinary input and is never printed on the tower: read it in a test or log it. Useful for tests and for building another view.
- No events or callbacks. The flow and the selected country are inputs: change them with `update`.
- `SOURCE` and `TOWER_ALIASES` are frozen constants.

## Input

Schema: [`input.schema.json`](./input.schema.json) (JSON Schema 2020-12). The table is generated from it.

<!-- usage:begin input input.schema.json -->
| Field | Type | Required | Default | Meaning, units, formatting, behaviour when missing |
|---|---|---|---|---|
| `flow` | "export" \| "import" \| null | no | `"export"` | Which trade flow the tower describes. It selects the ranked list (exporters or importers), the traded quantity (globalExportTonnes or globalImportTonnes), the words EXPORTER / IMPORTER and exports / imports, and the accent colour (data-flow on the root). Missing or null: "export". |
| `globalProductionTonnes` | number | yes | – | World production in tonnes. Printed in millions with one decimal ("8.4M tonnes"); denominator of TRADE PENETRATION and of each producer's share. 0 prints "0%" everywhere it divides. |
| `globalExportTonnes` | number \| null | in the export flow | – | World exported quantity in tonnes. Numerator of TRADE PENETRATION in the export flow; printed in millions with one decimal from 1 000 000 ("2.3M tonnes"), otherwise in whole thousands ("950K tonnes"). Not read in the import flow, where it may be left out or null; a value that is given must still be a number. |
| `globalImportTonnes` | number \| null | in the import flow | – | World imported quantity in tonnes. Numerator of TRADE PENETRATION in the import flow. Not read in the export flow, where it may be left out or null; a value that is given must still be a number. |
| `producers` | array of object | yes | – | Producing countries, any order. Rows with productionTonnes ≤ 0 are dropped; the four largest fill the UNTAPPED table. At least four rows must remain, unless sparse is true. |
| `producers[].name` | string | yes | – | Country name; one line with an ellipsis when too long. Shortened by aliases and by a built-in map (United States of America → USA, Russian Federation → Russia, Türkiye → Turkey). Limits: not blank. |
| `producers[].productionTonnes` | number | yes | – | Production in tonnes; printed as a whole-percent share of globalProductionTonnes ("37%"). |
| `producers[].exportTonnes` | number | yes | – | Exported quantity in tonnes; exportTonnes / productionTonnes is the EXP% column (whole percent), red when below 5 %. |
| `exporters` | array of object \| null | in the export flow | – | Exporting countries with their trade, any order; sorted by valueUsd, rows with valueUsd ≤ 0 dropped. The export flow needs at least three remaining rows, unless sparse is true. The import flow does not read the list: it may be left out or null, but a list that is given is checked row by row. |
| `exporters[].name` | string | yes | – | Country name; shortened by aliases; one line with an ellipsis in the ranking, wraps in the large tile. Limits: not blank. |
| `exporters[].valueUsd` | number | yes | – | Trade value in US dollars per year. Printed as "$1.08B" from one billion (up to two decimals), otherwise "$187.5M" (up to one decimal); the selected country also uses "$…K" and plain dollars. The percentage in the ranking is the share of the sum of the whole list. |
| `exporters[].quantityTonnes` | number | yes | – | Traded quantity in tonnes, printed in the explanation as "352K tonnes" or "1.2M tonnes". For the selected country it is also the numerator of its penetration. |
| `exporters[].flagUrl` | string \| null | no | – | 24 × 15 px image after the country in the third tile; only the flag of the displayed country (leader or selected) is used. Accepted: https: URLs, paths starting with /, ./ or ../, data:image/(png\|jpeg\|webp\|svg+xml). Anything else is dropped without an error. |
| `importers` | array of object \| null | in the import flow | – | Importing countries, same shape and rules as exporters. The import flow needs at least three remaining rows, unless sparse is true; the export flow does not read the list. |
| `importers[].name` | string | yes | – | Country name; shortened by aliases; one line with an ellipsis in the ranking, wraps in the large tile. Limits: not blank. |
| `importers[].valueUsd` | number | yes | – | Trade value in US dollars per year. Printed as "$1.08B" from one billion (up to two decimals), otherwise "$187.5M" (up to one decimal); the selected country also uses "$…K" and plain dollars. The percentage in the ranking is the share of the sum of the whole list. |
| `importers[].quantityTonnes` | number | yes | – | Traded quantity in tonnes, printed in the explanation as "352K tonnes" or "1.2M tonnes". For the selected country it is also the numerator of its penetration. |
| `importers[].flagUrl` | string \| null | no | – | 24 × 15 px image after the country in the third tile; only the flag of the displayed country (leader or selected) is used. Accepted: https: URLs, paths starting with /, ./ or ../, data:image/(png\|jpeg\|webp\|svg+xml). Anything else is dropped without an error. |
| `selectedCountry` | object \| null | no | – | Single-country mode. The first tile shows "&lt;country %&gt; / &lt;global %&gt;", the third tile shows this country instead of the leader, and the ranking becomes GLOBAL RANKING: this country first, then ranks 1 and 2, as in the source (a selected leader or runner-up therefore appears twice; computeTowerModel(input).warnings says so, and ranking: "distinct" avoids it). Missing or null: the leader view (TOP EXPORTER / TOP 3 RANKING). |
| `selectedCountry.name` | string | yes | – | The full name as it is written in the lists (exact match, before aliases). A country that is not in the list of the current flow has no trade there: value $0, "0K tonnes", rank "–", empty rank cell, as in the source. A name that is in none of the three lists is drawn the same way and reported in computeTowerModel(input).warnings (it may be misspelt). The short form of a listed name ("USA" for "United States of America", or one of your aliases) throws. Limits: not blank. |
| `selectedCountry.productionTonnes` | number | yes | – | The country's production in tonnes; denominator of its own penetration. 0 or less: the country percentage is left out and the explanation prints "–". |
| `selectedCountry.flagUrl` | string \| null | no | – | Used only when the matching list row has no flagUrl. Same URL rules as the list rows. |
| `ranking` | "source" \| "distinct" \| null | no | `"source"` | Rows of GLOBAL RANKING in single-country mode; ignored without selectedCountry. "source": the selected country, then ranks 1 and 2, exactly as the source measure prints them. "distinct": the selected country, then the two best of the other countries with their own ranks ("1 A, 2 B, 3 C" for a selected leader, "2 B, 1 A, 3 C" for a selected runner-up); for a country ranked third or lower both give the same rows. Missing or null: "source". |
| `sparse` | boolean \| null | no | `false` | true: draw what there is when fewer than four producers or three trading countries have a value, instead of throwing. Missing rows are left out, an empty ranking shows "–" and "$0/year", and computeTowerModel(input).warnings says how many rows are missing. Missing, null or false: such input throws. |
| `aliases` | object \| null | no | – | Full name → short name, merged over the built-in map (USA, Russia, Iran, Turkey, China). When two listed countries get the same short form ("China" and "China, mainland") the ranking prints both under it, as the source does, and computeTowerModel(input).warnings names them; an entry here tells them apart. |
| `aliases.<key>` | string | no | – | Short name printed instead of the key. |
<!-- usage:end input -->

### What throws

<!-- usage:begin throws input.schema.json -->
| Input | Why | Error | Message |
|---|---|---|---|
| `the input` = `null` | input is not an object | `TypeError` | `input must be an object` |
| `flow` = `"both"` | not "export" or "import" | `RangeError` | `flow must be "export" or "import"` |
| `globalProductionTonnes` missing | missing or not a finite number | `TypeError` | `globalProductionTonnes must be a finite number` |
| `globalImportTonnes` missing | import flow: missing, null or not a finite number | `TypeError` | `globalImportTonnes must be a finite number` |
| `globalExportTonnes` missing | export flow: missing, null or not a finite number | `TypeError` | `globalExportTonnes must be a finite number` |
| `globalExportTonnes` = `"2260000"` | given but not a number, also in the import flow that does not read it (the same for globalImportTonnes in the export flow) | `TypeError` | `globalExportTonnes must be a finite number` |
| `producers` missing | missing or null | `TypeError` | `producers must be an array` |
| `producers` = `[{"name": "A", "productionTonnes": 3, "exportTonnes": 1},…` | fewer than four rows with production above 0 | `RangeError` | `producers must contain at least 4 countries with production > 0` |
| `producers` = `"Maren Isles"` | not an array (a string, a number, an object) | `TypeError` | `producers must be an array` |
| `producers[0].name` missing | missing, not a string, or blank | `TypeError` | `producers[0].name must be a non-empty string` |
| `producers[0].productionTonnes` missing | missing or not a finite number | `TypeError` | `producers[0].productionTonnes must be a finite number` |
| `producers[0].exportTonnes` missing | missing or not a finite number | `TypeError` | `producers[0].exportTonnes must be a finite number` |
| `exporters` missing | export flow: missing, null or not an array | `TypeError` | `exporters must be an array` |
| `exporters[0].name` missing | missing, not a string, or blank | `TypeError` | `exporters[0].name must be a non-empty string` |
| `exporters[0].valueUsd` missing | missing or not a finite number | `TypeError` | `exporters[0].valueUsd must be a finite number` |
| `exporters[0].quantityTonnes` missing | missing or not a finite number | `TypeError` | `exporters[0].quantityTonnes must be a finite number` |
| `exporters` = `[{"name": "A", "valueUsd": 2, "quantityTonnes": 1}, {"nam…` | export flow with fewer than three rows of value above 0 | `RangeError` | `exporters must contain at least 3 countries with value > 0` |
| `exporters` = `"Skerry Republic"` | given but not an array, also in the import flow that does not read it | `TypeError` | `exporters must be an array` |
| `importers` missing | import flow: missing, null or not an array | `TypeError` | `importers must be an array` |
| `importers[0].name` missing | missing, not a string, or blank | `TypeError` | `importers[0].name must be a non-empty string` |
| `importers[0].valueUsd` missing | missing or not a finite number | `TypeError` | `importers[0].valueUsd must be a finite number` |
| `importers[0].quantityTonnes` missing | missing or not a finite number | `TypeError` | `importers[0].quantityTonnes must be a finite number` |
| `importers` = `[{"name": "A", "valueUsd": 2, "quantityTonnes": 1}, {"nam…` | import flow: three rows but one has value 0 (a rule JSON Schema cannot express) | `RangeError` | `importers must contain at least 3 countries with value > 0` |
| `selectedCountry.name` missing | selectedCountry given without a name | `TypeError` | `selectedCountry.name must be a non-empty string` |
| `selectedCountry.name` = `"Ansel Quay"` | the short (alias) form of a country that is in one of the lists, when no list holds that short name itself (a rule JSON Schema cannot express) | `RangeError` | `selectedCountry.name must be the full name "Ansel Quay Free Port", not its short form "Ansel Quay"` |
| `selectedCountry.productionTonnes` missing | selectedCountry given without its production | `TypeError` | `selectedCountry.productionTonnes must be a finite number` |
| `ranking` = `"unique"` | not "source" or "distinct" | `RangeError` | `ranking must be "source" or "distinct"` |
| `sparse` = `"yes"` | not true, false or null | `TypeError` | `sparse must be true or false` |
<!-- usage:end throws -->

### What is accepted silently

<!-- usage:begin fallbacks input.schema.json -->
| Input | Result (no error) |
|---|---|
| `flow` missing | Export flow. In this example the selected country is not an exporter, so it shows $0 and no rank. |
| `selectedCountry` missing | Leader view: TOP IMPORTER and TOP 3 RANKING. |
| `selectedCountry.name` = `"Atlantis"` | A name that is in none of the lists: zero value, no rank, empty rank cell. Nothing on the tile says so; computeTowerModel(input).warnings does. |
| `selectedCountry.name` = `"Tidewater Union"` | Selecting the leader lists it twice in GLOBAL RANKING, as the source does; computeTowerModel(input).warnings says so. Add ranking: "distinct" to get ranks 1, 2, 3. |
| `ranking` = `"distinct"` | The selected country is ranked third here, so the rows are the same as without the option: itself, then ranks 1 and 2. |
| `selectedCountry.productionTonnes` = `0` | No country percentage; the explanation prints a dash. |
| `importers[2].flagUrl` missing | No flag image. |
| `importers[2].flagUrl` = `"http://example.invalid/flag.png"` | http: is rejected without an error: no flag image. |
| `aliases` missing | Names are printed in full (built-in aliases still apply). |
| `globalExportTonnes` missing | Accepted in the import flow, which does not read it. |
| `exporters` missing | Accepted in the import flow, which does not read the list. |
| `importers` missing | Accepted in the export flow (the first example), which does not read the list. |
| `globalImportTonnes` missing | Accepted in the export flow, which does not read it. |
| `sparse` = `true` | With four producers and three trading countries nothing changes. |
<!-- usage:end fallbacks -->

Not validated: negative quantities, producers whose production exceeds `globalProductionTonnes` (shares above 100 %), duplicate country names (each row is ranked separately).

## Hard-wired copy

Nothing below can be changed through the input; there is no `labels` option. Angle brackets mark inserted values.

<!-- usage:begin hard-wired -->
- `TRADE PENETRATION`
- `<traded> tonnes of <produced> tonnes produced  /  <country> exports|imports vs production`
- `<pct> of <produced> tonnes traded. <pct> consumed domestically.  /  <country> exports|imports <pct> of its production. Global avg: <pct>.`
- `UNTAPPED, PRODUCER, PROD · EXP%`
- `MARKET OPPORTUNITY`
- `Top producers and their export rate. Low % = untapped trade potential.`
- `TOP EXPORTER / TOP IMPORTER / EXPORTER / IMPORTER`
- `<value>/year`
- `<country> leads at <value> (<quantity> tonnes).  /  <country>: <value> (<quantity> tonnes), #<rank> of <n>.`
- `TOP 3 RANKING / GLOBAL RANKING`
- `$ … B, $ … M, $ … K, … M tonnes, … K tonnes (currency symbol and unit suffixes)`
- `Trade indicators (aria-label of the section)`
<!-- usage:end hard-wired -->

The UNTAPPED table always shows **export** rates, also in the import flow.

## Theming

All but `--u` are **declared on `.wtt` itself**: a value set on `:root` or a wrapper is ignored (measured). Override with a rule on `.wtt`. Two properties are re-declared for the import flow on `.wtt[data-flow="import"]`, which is more specific than `.wtt`; to change them in both flows write `.wtt, .wtt[data-flow="import"] { --wtt-accent: …; }` (measured: a plain `.wtt { --wtt-accent }` rule does not reach the import flow).

<!-- usage:begin css-vars -->
| Property | Default | Declared on | Effect |
|---|---|---|---|
| `--wtt-heading` | `#3D2F28` | `.wtt` | Large values, producer names and ranking names. |
| `--wtt-label` | `#6B5D52` | `.wtt` | The three tile headings. |
| `--wtt-muted` | `#98989D` | `.wtt` | Table header, production-share column, ranking title, ranking values and percentages. |
| `--wtt-accent` | `#C96A3A` | `.wtt`; also `#D4A86A` on `.wtt[data-flow="import"]` | Icons, the line under each large value, export-rate figures, rank numbers, explanation titles, focus outline. The import flow sets its own value, so override both selectors. |
| `--wtt-divider` | `#F0EBE4` | `.wtt` | Rules between the tiles and above the ranking. |
| `--wtt-bg-warm` | `#F5EFE6` | `.wtt`; also `#F5F0E6` on `.wtt[data-flow="import"]` | Background of the explanation overlays (the import flow sets its own value). |
| `--wtt-low` | `#C62828` | `.wtt` | Export rate below 5 %. |
| `--wtt-font` | `system-ui, 'Segoe UI', sans-serif` | `.wtt` | Font stack of the whole tower. The published report shows the system UI font; no font file is needed. |
| `--u` | `min(calc(100cqw / 198), 1.6px)` | `.wtt .wtt-tower` | Internal unit on .wtt-tower: 1 px in a 198 px host, proportional up to 1.6 px. Every length is a multiple of it. |
<!-- usage:end css-vars -->

Literals in the stylesheet: the white tower background and the explanation text colour `#6B5D52`. Matching token file: [`design-systems/peaches.css`](../design-systems/peaches.css) — `--wtt-heading` = `--peach-text-primary`, `--wtt-label` = `--peach-text-secondary`, `--wtt-muted` = `--peach-text-muted`, `--wtt-accent` = `--peach-accent` (import: `--peach-accent-import`), `--wtt-divider` = `--peach-divider`, `--wtt-bg-warm` = `--peach-surface-warm-strong`, `--wtt-low` = `--peach-negative`. The tower does not read `--peach-*` itself; map them in your own rule.

## Sizing and responsive behaviour

- The tower is exactly as wide as its host, up to 316.8 px (1.6 × 198), and its height is always width × 551 / 198: 551 px in a 198 px host, 881.6 px at the cap. In a wider host it stays 316.8 px wide, left-aligned. Give the host the width you want (`width: 198px` for the source size).
- `.wtt` is a size container: the host needs a definite width (not shrink-to-fit).
- There are no breakpoints. In a host narrower than 198 px everything shrinks in proportion, text included (10 px labels become 7.6 px at 150 px): do not go below the source width.
- Long names: one line with an ellipsis in the producer table and the ranking. In the large third tile a long name wraps; the tower height is fixed and clips what does not fit.

## Interaction and accessibility

What you can rely on:
- The three tiles are `<article tabindex="0">`, named by their heading and described by their explanation; the root is a `<section aria-label="Trade indicators">`; the ranking is an ordered list.
- The explanation shows on hover, on `:focus-visible` (2 px inset outline in `--wtt-accent`) and, after `mountTradeTower`, on touch or pen tap (tap again or tap another tile to close; Esc closes a tapped tile).
- `prefers-reduced-motion: reduce` removes the staggered 0.5 s fade-in and the overlay transition. `forced-colors: active` adds a `CanvasText` border and system-colour overlays.

Known gaps:
- Tap and Esc need `mountTradeTower`; string output alone has hover and focus only. Esc does not dismiss a hover or focus explanation, and the explanation covers the tile content.
- The ranking block has no explanation and is not focusable. The red "low export rate" figure is colour-only.
- `aria-label="Trade indicators"` is fixed English. Flags have empty `alt`.
- Not run: screen readers, Firefox, Safari, a real Windows contrast theme.

## Server-side and string rendering

`renderTradeTower` and `computeTowerModel` need no DOM. Pass `idPrefix` for stable ids. `mountTradeTower` re-renders; it does not attach to existing markup. Input values are HTML-escaped; an unsafe `idPrefix` is refused.

## Limits and deviations worth knowing

- Exactly four producers and three ranked countries are shown; longer lists only affect the percentages (the ranking percentage is a share of the whole list's value).
- With a selected country the ranking is "selected, #1, #2", as in the source: a selected #1 or #2 is listed twice, and #3 disappears. `computeTowerModel(input).warnings` reports it; `ranking: 'distinct'` lists the selected country and then the two best of the others ("1, 2, 3" for a selected leader).
- Fewer than four producers or three trading countries throw, because a half-empty tower usually means wrong data. For a year or a selection that can be thin or empty pass `sparse: true`: the rows that exist are drawn, an empty ranking shows "–" and "$0/year", and `computeTowerModel(input).warnings` counts what is missing.
- Each flow needs its own pair: `globalExportTonnes` and `exporters` for the export flow, `globalImportTonnes` and `importers` for the import flow. The other pair may be left out; if you switch the flow with `update`, pass both.
- Money and quantity scales are fixed (`$…B`, `$…M`, `K tonnes`, `M tonnes`), US number format, no locale option. A value of 999.96 million prints `$1000M`.
- Only the displayed country's flag is used; flags on other rows are ignored.
- The source's Jost font is not loaded on purpose (the published report renders the system font).
- Defects found while writing this file are listed in [`docs/handoff/usage-docs.md`](../../../docs/handoff/usage-docs.md).

## Links

[SOURCE.md](./SOURCE.md) · [demo.html](./demo.html) · [fixtures.mjs](./fixtures.mjs) · [input.schema.json](./input.schema.json) · [usage-example.html](./usage-example.html) · evidence: [`docs/evidence/vf-04-tower/`](../../../docs/evidence/vf-04-tower/), [`docs/evidence/usage-docs/report.json`](../../../docs/evidence/usage-docs/report.json) · tests: [`components/tests/usage-docs.test.mjs`](../../tests/usage-docs.test.mjs)

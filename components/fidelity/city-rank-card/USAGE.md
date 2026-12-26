# City rank card — how to use it

A white card (180 × 184 px at source size) that shows where one city stands among all cities for one scorecard dimension: a large "#3", the rank of the year before, a pill with the places gained or lost and the change of the underlying value in per cent. After mounting, the rank counts up from 0. On hover, focus or tap a blue "Rank Insights" panel slides up. It ports five Power BI measures and the rank measures they read; provenance is in [SOURCE.md](./SOURCE.md).

## When to use it, when not

Use it as a row of five cards for the dimensions of the source scorecard — livability, housing, transit, emissions, green space — when you hold this year's and last year's value of every city that is ranked.

Do not use it when
- your metric is not one of those five: the title and the Rank Insights text come from a frozen table and cannot be set through the input (see [Hard-wired copy](#hard-wired-copy)). For other metrics use the domain-neutral kit in `components/kit/`;
- you only know the rank, not the values of all cities: the card computes the rank itself and takes no ready-made rank;
- ties must be broken or skipped ranks shown ("1, 2, 2, 4"): ranking is dense ("1, 2, 2, 3");
- readers must see which city or year the card is about: neither is printed.

## Files to load

| File | Why |
|---|---|
| `components/fidelity/city-rank-card/city-rank-card.css` | All layout and colour; scoped under `.crk`. No font file (the system UI font). |
| `components/fidelity/city-rank-card/city-rank-card.mjs` | ES module. It imports `../city-shared/city-shared.mjs`, which imports `../peaches-kpi-row/peaches-kpi-row.mjs`: serve all three folders. |

The page below is [`usage-example.html`](./usage-example.html): five cards from one list of cities. It works when `city-rank-card/`, `city-shared/` and `peaches-kpi-row/` under `components/fidelity/` are served from the same site.

<!-- usage:begin example usage-example.html -->
```html
<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>City rank card - usage example (fictional data)</title>
<link rel="stylesheet" href="./city-rank-card.css">
<style>
  body { margin: 16px; background: #F3F5F8; }
  .cards { display: flex; flex-wrap: wrap; gap: 12px; }
  /* 180 x 184 is the source size. The card is 24 px taller than its host: clip it as the report does. */
  .cards > div { width: 180px; height: 184px; overflow: hidden; border-radius: 10px; }
</style>
</head>
<body>
<div class="cards" id="cards"></div>
<script type="module">
import { mountRankCard } from './city-rank-card.mjs';

// Fictional: five ports of the Harbourline Ferry Network, 2025 (current) and 2024 (previous). Lantern Rock is selected.
const input = {
  dimension: 'transit',
  city: 'Lantern Rock',
  year: 2025,
  cities: [
    { name: 'Port Maren',
      current: { livability: 63.4, affordability: 38.9, transit: 74.6, emissions: 47.2, greenSpace: 28.1 },
      previous: { livability: 63.0, affordability: 39.2, transit: 72.8, emissions: 48.1, greenSpace: 27.8 } },
    { name: 'Skerry Point',
      current: { livability: 71.8, affordability: 52.4, transit: 81.3, emissions: 39.5, greenSpace: 33.6 },
      previous: { livability: 69.9, affordability: 51.7, transit: 70.4, emissions: 41.0, greenSpace: 33.9 } },
    { name: 'Lantern Rock',
      current: { livability: 58.6, affordability: 31.5, transit: 66.9, emissions: 52.8, greenSpace: 41.2 },
      previous: { livability: 59.3, affordability: 33.0, transit: 73.5, emissions: 50.2, greenSpace: 40.4 } },
    { name: 'Ansel Quay',
      current: { livability: 66.1, affordability: 44.8, transit: 58.2, emissions: 61.4, greenSpace: 19.7 },
      previous: { livability: 64.5, affordability: 46.3, transit: 57.7, emissions: 63.9, greenSpace: 19.7 } },
    { name: 'Brightwater',
      current: { livability: 69.0, affordability: 36.2, transit: 77.0, emissions: 44.1, greenSpace: 36.8 },
      previous: { livability: 70.2, affordability: 35.1, transit: 75.1, emissions: 43.6, greenSpace: 35.5 } },
  ],
};

// One card per dimension from the same list of cities.
const views = ['transit', 'livability', 'affordability', 'emissions', 'greenSpace'].map((dimension) => {
  const host = document.querySelector('#cards').appendChild(document.createElement('div'));
  return mountRankCard(host, { ...input, dimension });
});
// views[0].update(nextInput) re-renders and counts up again; views[0].destroy() stops the count and removes the listeners.
</script>
</body>
</html>
```
<!-- usage:end example -->

<!-- usage:begin renders input.schema.json -->
Text the second example prints (asserted by the test): `4`, `Transit Rank`, `Last Year Rank`, `#2`, `↓2`, `-9.9%`, `Rank Insights`, `Shows city position in Transit Quality. Lower rank = better performance. Upward arrows indicate improved ranking.`.
<!-- usage:end renders -->

The same input is `examples[1]` of [`input.schema.json`](./input.schema.json); `examples[0]` is the first demo fixture, `BASE_RANK_CARDS[0]` from [`fixtures.mjs`](./fixtures.mjs) (livability of the fictional city Larkhaven among four cities).

## API

<!-- usage:begin api -->
| Export | Signature | `length` | Source comment |
|---|---|---|---|
| `SOURCE` | constant (object) | – |  |
| `RANK_DIMENSIONS` | constant (object) | – | Per-measure strings; `order` is the RANKX order of the rank measure (ASC: lower value ranks first). |
| `denseRank` | `denseRank(values, city, order)` | 3 | RANKX(ALL(City), value, , order, DENSE) for the city; null when the city has no value (BLANK). |
| `formatSignedPercent` | `formatSignedPercent(ratio)` | 1 | FORMAT(x, "+0.0%;-0.0%;0%"): three sections, zero prints "0%". |
| `computeRankCardModel` | `computeRankCardModel(input)` | 1 |  |
| `renderRankCard` | `renderRankCard(input, options = {})` | 1 | Static markup shows the final rank (the source shows 0 until its script runs; D2). |
| `countUp` | `countUp(el, target, { steps = 60, duration = 1200, schedule = (fn, ms) => setInterval(fn, ms), cancel = (t) => clearInterval(t) } = {})` | 2 | The source script's count-up: 60 steps over 1.2 s, value = min(ceil(target / 60 * step), target). |
| `mountRankCard` | `mountRankCard(target, input, options = {})` | 2 | Hover (as source), focus or touch tap reveal the insights; Esc dismisses; the rank counts up unless reduced motion. |
<!-- usage:end api -->

- **`renderRankCard(input, { idPrefix })`** returns one `<article class="crk" data-dimension="…">` as a string, with the final rank in it. `idPrefix` (optional) is the stem of the ids that link the card to its title, rank and insights; default `crk-<n>` from a counter that grows with every call. It must start with a letter and hold only letters, digits, `-` and `_` (at most 64 characters); anything else throws `TypeError`.
- **`mountRankCard(target, input, options)`** renders into `target` (replacing its children), starts the count-up and returns `{ update(nextInput), destroy() }`. The count-up runs unless the user prefers reduced motion; `options.animate` (`true` or `false`) overrides that, `options.idPrefix` is passed on. `update` takes a complete input and counts up again. `destroy` stops the count, removes the listeners (one of them on `document`, for Esc) and empties `target`. Throws `TypeError: target must be a DOM element` when `target` has no `replaceChildren`.
- **`computeRankCardModel(input)`** returns `CurrentRank`, `PreviousYearRank`, `RankChange` (previous minus current: positive is an improvement), `yoy` (change of the value), `tone` (`up`, `down` or `flat`) and the printed strings `rankText`, `lastText`, `changeText`, `yoyText` (null when there is no percentage), plus `CurrentYear`, and `warnings`: a list of sentences about input that is drawn as the source draws it but is probably not meant (no value for the selected city, a value below zero). It is empty for ordinary input and never printed.
- `countUp(el, target, options)`, `denseRank(values, city, order)` and `formatSignedPercent(ratio)` are the helpers behind the card: the source's counter (60 steps in 1.2 s, returns a cancel function), the dense rank of one city in a `Map` of values, and the `+0.0%` format.
- No events or callbacks.
- `RANK_DIMENSIONS` is the frozen per-dimension table (title, ranking order, insights text); `SOURCE` records the pin.

## Input

Schema: [`input.schema.json`](./input.schema.json) (JSON Schema 2020-12). The table is generated from it.

<!-- usage:begin input input.schema.json -->
| Field | Type | Required | Default | Meaning, units, formatting, behaviour when missing |
|---|---|---|---|---|
| `dimension` | "livability" \| "affordability" \| "transit" \| "emissions" \| "greenSpace" | yes | – | Selects the title, the Rank Insights text and the direction of the ranking: the highest value is #1, except affordability and emissions, where the lowest value is #1. |
| `city` | string | yes | – | The city the card is about. It must equal one `cities[].name` exactly (case and spaces included). It is not printed. Limits: not blank. |
| `year` | integer \| null | no | `null` | The selected year. Optional: it is neither printed nor used to pick data, because "this year" is `current` and "last year" is `previous` of each row. When given it is checked and returned as `CurrentYear` by the compute function. |
| `cities` | array of object | yes | – | Every city that takes part in the ranking, the selected one included, in any order. Ranks are dense: cities with the same value share a rank and the next rank is not skipped. Limits: at least 1 items. |
| `cities[].name` | string | yes | – | City name, unique in the list. Limits: not blank. |
| `cities[].current` | object | no | – | The city's values this year, keyed by dimension. Only the member named by `dimension` is read. Missing object, missing member or null: the city has no value this year. |
| `cities[].current.livability` | number \| null | no | – | livability value this year; a finite number, or null for no value. Read only when `dimension` is "livability". |
| `cities[].current.affordability` | number \| null | no | – | affordability value this year; a finite number, or null for no value. Read only when `dimension` is "affordability". |
| `cities[].current.transit` | number \| null | no | – | transit value this year; a finite number, or null for no value. Read only when `dimension` is "transit". |
| `cities[].current.emissions` | number \| null | no | – | emissions value this year; a finite number, or null for no value. Read only when `dimension` is "emissions". |
| `cities[].current.greenSpace` | number \| null | no | – | greenSpace value this year; a finite number, or null for no value. Read only when `dimension` is "greenSpace". |
| `cities[].previous` | object | no | – | The city's values the year before, keyed by dimension. Only the member named by `dimension` is read. Missing object, missing member or null: the city has no value the year before. |
| `cities[].previous.livability` | number \| null | no | – | livability value the year before; a finite number, or null for no value. Read only when `dimension` is "livability". |
| `cities[].previous.affordability` | number \| null | no | – | affordability value the year before; a finite number, or null for no value. Read only when `dimension` is "affordability". |
| `cities[].previous.transit` | number \| null | no | – | transit value the year before; a finite number, or null for no value. Read only when `dimension` is "transit". |
| `cities[].previous.emissions` | number \| null | no | – | emissions value the year before; a finite number, or null for no value. Read only when `dimension` is "emissions". |
| `cities[].previous.greenSpace` | number \| null | no | – | greenSpace value the year before; a finite number, or null for no value. Read only when `dimension` is "greenSpace". |
<!-- usage:end input -->

What the card derives:

| Printed | Rule |
|---|---|
| `#<rank>` | 1 + the number of distinct values better than the city's own, among the cities that have a value this year. |
| Last Year Rank | the same over the `previous` values. |
| pill | last year's rank minus this year's: `↑n` blue for places gained, `↓n` red for places lost, `—` grey for none, `N/A` grey when either rank is missing. |
| percentage | (this year's value − last year's value) ÷ this year's value, with a sign and one decimal; "0%" when the value did not change; left out when a value is missing or this year's value is 0. It describes the value, not the rank, and its sign is not turned for emissions or affordability. |

### What throws

<!-- usage:begin throws input.schema.json -->
| Input | Why | Error | Message |
|---|---|---|---|
| `the input` = `null` | input is not an object (null, a string, an array) | `TypeError` | `input must be an object` |
| `dimension` missing | missing or not one of the five keys | `RangeError` | `dimension must be one of livability, affordability, transit, emissions, greenSpace` |
| `dimension` = `"overall"` | unknown dimension (there is no overall rank card) | `RangeError` | `dimension must be one of livability, affordability, transit, emissions, greenSpace` |
| `city` missing | missing, null, not a string, empty or blank | `TypeError` | `city must be a non-empty string` |
| `city` = `"Nowhere"` | no row of `cities` has this name (a rule JSON Schema cannot express) | `RangeError` | `cities has no row for Nowhere` |
| `year` = `"2025"` | a year written as a string | `TypeError` | `year must be an integer year` |
| `cities` missing | missing or not an array | `TypeError` | `cities must be an array` |
| `cities` = `[]` | empty list: the selected city is not in it | `RangeError` | `cities has no row for Lantern Rock` |
| `cities[0].name` missing | missing, not a string, empty or blank | `TypeError` | `cities[0].name must be a non-empty string` |
| `cities[1].name` = `"Port Maren"` | two rows with the same name (a rule JSON Schema cannot express) | `RangeError` | `cities has two rows for Port Maren` |
| `cities[1].current.transit` = `"81.3"` | a value that is neither a finite number nor null | `TypeError` | `cities[1].current.transit must be a finite number` |
| `cities[1].previous.transit` = `"70.4"` | a previous value that is neither a finite number nor null | `TypeError` | `cities[1].previous.transit must be a finite number` |
| `cities[1].current` = `81.3` | the values of a city are not an object (a number, a string, an array) | `TypeError` | `cities[1].current must be an object of values by dimension, or null` |
| `cities[1].previous` = `[70.4]` | the same for the year before | `TypeError` | `cities[1].previous must be an object of values by dimension, or null` |
<!-- usage:end throws -->

### What is accepted silently

<!-- usage:begin fallbacks input.schema.json -->
| Input | Result (no error) |
|---|---|
| `cities[2].previous` missing | The selected city has no value for the year before: "N/A" as last year's rank and in the pill, and no percentage. |
| `cities[2].current` missing | The selected city has no value this year: the rank is empty, so the card shows a bare "#", "N/A" in the pill and no percentage. The accessible name says "Transit Rank: no value", and computeRankCardModel(input).warnings names the city. |
| `cities[2].current.transit` = `null` | null is "no value": the same bare "#". |
| `cities[0].current` missing | Another city without a value this year is left out of this year's ranking: the selected city moves up to #3. |
| `cities[0].current.transit` = `66.9` | A tie: both cities are #3 (dense ranking). |
| `cities[2].previous.transit` = `66.9` | The value did not change: the percentage reads "0%" without a sign. |
| `cities[2].current.transit` = `0` | A value of 0: the percentage (change divided by this year's value) is left out. |
| `dimension` = `"emissions"` | Lowest value first. Rank 4 in both years: a grey dash; the percentage is the change of the value, +4.9%, although the rank did not move. |
| `year` missing | The same card: the year is not used. |
| `year` = `1900` | Any integer gives the same card: the year is not used. |
| `cities[2].current.transit` = `-5` | A value below zero: the percentage divides by it, so a fall reads as a rise (source arithmetic). computeRankCardModel(input).warnings says so. |
<!-- usage:end fallbacks -->

Not refused: a value outside 0 to 100. Only one below zero changes the reading: the percentage divides by this year's value, so a fall from 72.8 to −5 prints "+1556.0%" (source arithmetic; `computeRankCardModel(input).warnings` names it). Whether `year` matches the data is not checked: the card does not use it.

## Hard-wired copy

Chosen by `dimension`, never by the input. Angle brackets mark inserted values.

<!-- usage:begin hard-wired -->
- `Livability Rank / Housing Rank / Transit Rank / Emissions Rank / Green Space Rank (title, chosen by dimension)`
- `#<rank> (the number sign before the rank and before last year's rank)`
- `Last Year Rank, YoY (row labels, shown in capitals)`
- `↑<n> / ↓<n> / — / N/A (pill: places gained, places lost, no change, no previous rank)`
- `Rank Insights, followed by one fixed sentence per dimension, e.g. Shows city position in Transit Quality. Lower rank = better performance. Upward arrows indicate improved ranking.`
- `YoY tracks year-over-year change in the score value.`
<!-- usage:end hard-wired -->

The exact strings are the `RANK_DIMENSIONS` export.

## Theming

`--crk-accent` is **declared on `.crk` itself**: a value set on `:root` or a wrapper is ignored (measured). Override it with a rule on `.crk`. `--crk-min-height` is only read, so it can be set on any ancestor (measured).

<!-- usage:begin css-vars -->
| Property | Default | Declared on | Effect |
|---|---|---|---|
| `--crk-accent` | `#0066CC` | `.crk` | The large rank, the background of Rank Insights and the focus outline. The blue of the "up" pill (#0066CC on #E6F3FF) is a literal and does not follow it. |
| `--crk-min-height` | `184px` (`var()` fallback) | not declared: set it on the root element or any ancestor | Minimum height of the card's content box (the card is 24 px taller: 12 px padding above and below). Keeps the card visible in a host without a height. |
<!-- usage:end css-vars -->

Everything else is a literal: white card, title `#666666`, labels `#999999`, rule `#f0f0f0`, pills `#0066CC` on `#E6F3FF` (up), `#C75B5B` on `#FFE6E6` (down), `#999999` on `#F5F5F5` (no change). Matching token file: [`design-systems/city.css`](../design-systems/city.css) — `--crk-accent` = `--city-accent`, the "down" text = `--city-negative`, the title = `--city-text-secondary`. The card does not read `--city-*` itself.

## Sizing and responsive behaviour

- Give the host a size and `overflow: hidden` (180 × 184 px in the source). The card is `height: 100%` plus 12 px padding above and below with `box-sizing: content-box`, so it is 24 px taller than its host (measured: 208 px in a 184 px host). Without the clip it covers what lies below it.
- In a host without a height the content box is at least 184 px (`--crk-min-height`), the card 208 px.
- From 146 px up nothing scales. In a narrower host the Rank Insights text scrolls inside its panel (with the keyboard: Tab from the open card to the text, then the arrow keys), and below 130 px the rank gets smaller and the percentage may go under the pill, so that a rank up to "#999" and the change stay readable down to 100 px (measured in Chromium at 184 px height; at 80 px the percentage of a three-digit change is cut). The "#" and the number are never separated.
- A wider host only spreads the two rows; the rank stays centred.
- `.crk` is a size container, but the stylesheet holds no container query: there are no breakpoints.

## Interaction and accessibility

What you can rely on:
- The card is an `<article tabindex="0">` named by its title and rank and described by the insights text.
- The insights slide up on hover, on `:focus-visible` (2 px inset outline) and, after `mountRankCard`, on touch or pen tap; a second tap closes them. Esc dismisses them however they were opened, until the pointer leaves or focus moves.
- `prefers-reduced-motion: reduce` removes the slide, the scale-in of the number and, when mounted, the count-up. `forced-colors: active` adds borders and system colours.
- The pill carries an arrow and a number, so the direction does not depend on its colour.

Known gaps:
- Tap, Esc and the count-up need `mountRankCard`; string output alone has hover and focus only and shows the final rank at once.
- While the count-up runs (1.2 s) the number in the card, and with it the card's accessible name, passes through lower values.
- While the insights are shown the figures are hidden. The card has `cursor: pointer` although a click does nothing. The bottom edge of the focus outline lies in the clipped 24 px.
- Contrast, computed (SOURCE.md N4): labels `#999999` 2.85:1 at 9 px, "down" pill 3.49:1, "no change" pill 2.61:1; the percentage is 8 px.
- Not run: screen readers, Firefox, Safari, a real Windows contrast theme.

## Server-side and string rendering

`renderRankCard` and `computeRankCardModel` need no DOM. Pass `idPrefix` for stable ids. `mountRankCard` re-renders; it does not attach to existing markup. City names are only compared, never printed; an unsafe `idPrefix` is refused.

## Limits and deviations worth knowing

- `year` changes nothing and may be left out: the caller decides what "current" and "previous" mean.
- A selected city without a value this year gives a card with a bare "#", as in the source (SOURCE.md N5). Its accessible name is "Transit Rank: no value", and `warnings` names the city.
- The percentage is relative to this year's value, not last year's (SOURCE.md N1): from 73.5 to 66.9 it reads −9.9%, not −9.0%.
- A missing previous rank prints "N/A" twice (SOURCE.md N2).
- The source counts up with an inline script; here that is module code started by `mountRankCard` (SOURCE.md D1, D2).
- Defects found while writing this file are listed in [`docs/handoff/usage-docs.md`](../../../docs/handoff/usage-docs.md).

## Links

[SOURCE.md](./SOURCE.md) · [demo.html](./demo.html) · [fixtures.mjs](./fixtures.mjs) · [input.schema.json](./input.schema.json) · [usage-example.html](./usage-example.html) · evidence: [`docs/evidence/vf-04-city/`](../../../docs/evidence/vf-04-city/), [`docs/evidence/usage-docs/report.json`](../../../docs/evidence/usage-docs/report.json) · tests: [`components/tests/usage-docs.test.mjs`](../../tests/usage-docs.test.mjs)

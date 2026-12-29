# City performance insight — how to use it

A short generated paragraph with a blue rule on its left (471 × 210 px at source size): a headline that grades the city ("strong", "moderate" or "developing"), then one sentence that names the strongest and the weakest of five scores, says whether the five are balanced and how many lie above their own mean. It ports one Power BI measure; provenance is in [SOURCE.md](./SOURCE.md).

## When to use it, when not

Use it next to a radar or a row of cards that shows the same five scores of the source scorecard — livability, housing affordability, transit, emissions, green space — on a 0–100 scale, when a reader wants the picture in one sentence.

Do not use it when
- your scores are not those five: the phrases ("transit infrastructure", "green space availability", …) and the whole sentence are fixed and cannot be set through the input (see [Hard-wired copy](#hard-wired-copy)). For other subjects use the domain-neutral kit in `components/kit/`;
- a lower value is better for one of your scores: the measure compares all five raw, so the highest emissions index is praised as "emissions control";
- your scale is not 0–100: every value is followed by "%" and the grading thresholds (50, 70, variance 200) are fixed;
- the text must be translated or reworded.

## Files to load

| File | Why |
|---|---|
| `components/fidelity/city-performance-insight/city-performance-insight.css` | All layout and colour; scoped under `.cpi`. No font file (Segoe UI, else the system UI font). |
| `components/fidelity/city-performance-insight/city-performance-insight.mjs` | ES module. It imports `../city-shared/city-shared.mjs`, which imports `../peaches-kpi-row/peaches-kpi-row.mjs`: serve all three folders. |

The page below is [`usage-example.html`](./usage-example.html); it works when `city-performance-insight/`, `city-shared/` and `peaches-kpi-row/` under `components/fidelity/` are served from the same site.

<!-- usage:begin example usage-example.html -->
```html
<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>City performance insight - usage example (fictional data)</title>
<link rel="stylesheet" href="./city-performance-insight.css">
<style>
  body { margin: 16px; background: #FFFFFF; }
  #insight { max-width: 471px; } /* 471 x 210 is the source size; the text sets the height */
</style>
</head>
<body>
<div id="insight"></div>
<script type="module">
import { mountPerformanceInsight } from './city-performance-insight.mjs';

// Fictional: the five scores of Port Maren, a port served by the Harbourline Ferry Network.
const input = {
  city: 'Port Maren',
  scores: { livability: 63.4, affordability: 38.9, transit: 74.6, emissions: 47.2, greenSpace: 28.1 },
};

const view = mountPerformanceInsight(document.querySelector('#insight'), input);
// view.update(nextInput) re-renders; view.destroy() empties the host.
</script>
</body>
</html>
```
<!-- usage:end example -->

<!-- usage:begin renders input.schema.json -->
Text the second example prints (asserted by the test): `Port Maren demonstrates moderate urban performance`, `Excels in transit infrastructure (74.6%), while green space availability (28.1%) presents the key development opportunity.`, `Variance suggests focused intervention potential.`, `2/5 dimensions exceed baseline.`.
<!-- usage:end renders -->

The same input is `examples[1]` of [`input.schema.json`](./input.schema.json); `examples[0]` is the demo fixture `BASE_INSIGHT` from [`fixtures.mjs`](./fixtures.mjs) (the fictional city Larkhaven, whose five scores are balanced).

## API

<!-- usage:begin api -->
| Export | Signature | `length` | Source comment |
|---|---|---|---|
| `SOURCE` | constant (object) | – |  |
| `STRONG_PHRASES` | constant (object) | – |  |
| `WEAK_PHRASES` | constant (object) | – |  |
| `computePerformanceInsightModel` | `computePerformanceInsightModel(input)` | 1 |  |
| `renderPerformanceInsight` | `renderPerformanceInsight(input)` | 1 |  |
| `mountPerformanceInsight` | `mountPerformanceInsight(target, input)` | 2 |  |
<!-- usage:end api -->

- **`renderPerformanceInsight(input)`** returns one `<section class="cpi">` with an `<h3 class="cpi-head">` and a `<p class="cpi-text">`, as a string. It takes no options and writes no ids, so several can share a page.
- **`mountPerformanceInsight(target, input)`** renders into `target` (replacing its children) and returns `{ update(nextInput), destroy() }`. `update` takes a complete input; `destroy` empties `target`. It adds no listeners. Throws `TypeError: target must be a DOM element` when `target` has no `replaceChildren`.
- **`computePerformanceInsightModel(input)`** returns the values keyed by the source DAX variable names: `SelectedCityName`, `MaxScore`, `MinScore`, `AvgScore`, `Variancee` (the source's spelling), `IsBalanced`, `OverallCategory`, `DimensionsAboveAvg`, `StrongestDimension`, `WeakestDimension`, and the formatted `maxText` and `minText`; and `warnings`, a list with one sentence when a score is outside 0 to 100 (empty for ordinary input, never printed).
- No events or callbacks; nothing reacts to the pointer or the keyboard.
- `STRONG_PHRASES` and `WEAK_PHRASES` are the two frozen phrase tables; `SOURCE` records the pin.

## Input

Schema: [`input.schema.json`](./input.schema.json) (JSON Schema 2020-12). The table is generated from it.

<!-- usage:begin input input.schema.json -->
| Field | Type | Required | Default | Meaning, units, formatting, behaviour when missing |
|---|---|---|---|---|
| `city` | string \| null | no | `null` | Name printed at the start of the headline. With null or without the member the headline starts with "No City" (the source's text for no selection). An empty or blank string throws. Limits: not blank. |
| `scores` | object | yes | – | The five scores, each a finite number. The sentence assumes a 0-100 scale (it prints "%" and its thresholds are 50 and 70 for the mean, 200 for the variance) but no range is checked; computePerformanceInsightModel(input).warnings names a score outside it. |
| `scores.livability` | number | yes | – | Livability score. Named "livability" when it is the highest of the five and "livability" when it is the lowest. Printed with one decimal and a percent sign. |
| `scores.affordability` | number | yes | – | Housing affordability score. Named "housing affordability" when it is the highest of the five and "housing affordability" when it is the lowest. Printed with one decimal and a percent sign. |
| `scores.transit` | number | yes | – | Transit score. Named "transit infrastructure" when it is the highest of the five and "transit quality" when it is the lowest. Printed with one decimal and a percent sign. |
| `scores.emissions` | number | yes | – | Emissions index. Compared raw like the other four: the highest value of the five is called the strength, so a high emissions index can be praised as "emissions control" (source behaviour). Named "emissions control" when it is the highest of the five and "emissions management" when it is the lowest. Printed with one decimal and a percent sign. |
| `scores.greenSpace` | number | yes | – | Green space share. Named "green space coverage" when it is the highest of the five and "green space availability" when it is the lowest. Printed with one decimal and a percent sign. |
<!-- usage:end input -->

How the sentence is built from the five numbers:

| Part | Rule |
|---|---|
| "strong / moderate / developing" | mean of the five ≥ 70, ≥ 50, otherwise. The unrounded mean decides: 49.99 is "developing". |
| strength, opportunity | the highest and the lowest score. On a tie the first in the order livability, housing affordability, transit, green space, emissions wins. |
| "well-balanced" or "Variance" | population variance of the five below 200 (a standard deviation of about 14.1 points), or not. |
| "n/5 dimensions exceed baseline" | how many scores are strictly above the mean of the five. The "baseline" is this mean, not a benchmark of other cities. |

### What throws

<!-- usage:begin throws input.schema.json -->
| Input | Why | Error | Message |
|---|---|---|---|
| `the input` = `null` | input is not an object (null, undefined, a string, a number, an array) | `TypeError` | `input must be an object` |
| `the input` = `[]` | an array instead of the object | `TypeError` | `input must be an object` |
| `city` = `""` | empty or blank string, or not a string (null is accepted) | `TypeError` | `city must be a non-empty string` |
| `scores` missing | scores missing or not an object: the first score is reported | `TypeError` | `scores.livability must be a finite number` |
| `scores.livability` missing | missing, null, a string, NaN or Infinity | `TypeError` | `scores.livability must be a finite number` |
| `scores.affordability` missing | missing, null, a string, NaN or Infinity | `TypeError` | `scores.affordability must be a finite number` |
| `scores.transit` missing | missing, null, a string, NaN or Infinity | `TypeError` | `scores.transit must be a finite number` |
| `scores.emissions` missing | missing, null, a string, NaN or Infinity | `TypeError` | `scores.emissions must be a finite number` |
| `scores.greenSpace` missing | missing, null, a string, NaN or Infinity | `TypeError` | `scores.greenSpace must be a finite number` |
| `scores.transit` = `"74.6"` | a number written as a string | `TypeError` | `scores.transit must be a finite number` |
<!-- usage:end throws -->

### What is accepted silently

<!-- usage:begin fallbacks input.schema.json -->
| Input | Result (no error) |
|---|---|
| `city` missing | The headline reads "No City demonstrates … urban performance". |
| `city` = `null` | Same as a missing city: "No City". |
| `scores` = `{"livability": 50, "affordability": 50, "transit": 50, "e…` | All five equal: livability is named both as the strength and as the opportunity (first match in the source order), and 0/5 exceed the mean. |
| `scores.emissions` = `91.5` | A high emissions index is praised: emissions is not inverted. |
| `scores.greenSpace` = `-12` | No range check: a negative value is printed as it is (computePerformanceInsightModel(input).warnings names it). |
| `scores.transit` = `74.65` | Rounded half away from zero to one decimal. |
<!-- usage:end fallbacks -->

Not refused: a value outside the scale. Negative numbers and values above 100 are printed as they are and move the grading; `computePerformanceInsightModel(input).warnings` names them.

## Hard-wired copy

Everything except the city name and the two figures. Angle brackets mark inserted values.

<!-- usage:begin hard-wired -->
- `<city> demonstrates strong|moderate|developing urban performance (headline)`
- `No City (headline when no city is given)`
- `Excels in <strength> (<value>%), while <opportunity> (<value>%) presents the key development opportunity.`
- `livability / housing affordability / transit infrastructure / green space coverage / emissions control (strength, chosen by the highest score)`
- `livability / housing affordability / transit quality / green space availability / emissions management (opportunity, chosen by the lowest score)`
- `Performance is well-balanced across metrics.  /  Variance suggests focused intervention potential.`
- `<n>/5 dimensions exceed baseline.`
- `% (after both figures, whatever the unit of the scores)`
<!-- usage:end hard-wired -->

The phrases are the `STRONG_PHRASES` and `WEAK_PHRASES` exports; there is no label option.

## Theming

<!-- usage:begin css-vars -->
The stylesheet declares and reads no custom properties.
<!-- usage:end css-vars -->

Colours are literals in the stylesheet: rule and emphasised phrases `#0066CC`, headline `#0A1628`, text `#475569`, "well-balanced" `#059669`, "Variance" `#DC2626`. To change one, write a rule with the same or higher specificity after the stylesheet, for example `.cpi .cpi-box { border-left-color: … }` or `.cpi .cpi-em { color: … }` (measured for the first). The component resets inherited text styles, so a colour or font set on a wrapper does not reach it (measured). The background is transparent: the text colours assume a light surface. Matching token file: [`design-systems/city.css`](../design-systems/city.css) — the rule colour is `--city-accent`, the headline `--city-heading`. The component does not read `--city-*` itself.

## Sizing and responsive behaviour

- The section is `width: 100%; height: 100%` of its host. The box inside is as tall as its text, at most the host's height; text beyond a fixed host height is cut off without a mark (`overflow: hidden`). Leave the host's height open unless you know the text fits. Measured in Chromium with the example text: the box is 108 px tall in a 471 px host, 163 px at 280 px and 241 px at 200 px; a 280 × 120 px host cuts the last lines.
- `.cpi` is a size container. Below 300 px wide the headline drops from 16 to 15 px and the text from 13 to 12.5 px. There are no other breakpoints and nothing scales.
- A long city name wraps in the headline. A single word wider than the box is cut off, not broken (measured: a 68-character name in a 280 px host).

## Interaction and accessibility

What you can rely on:
- Plain text in a `<section>` with an `<h3>` and a `<p>`; nothing is focusable and nothing moves.
- Tone is never carried by colour alone: the green and red words are the words "well-balanced" and "Variance".
- `forced-colors: active` draws the left rule in the system text colour.

Known gaps:
- The heading level is fixed at `<h3>` and the section has no accessible name of its own.
- Contrast on white, computed (SOURCE.md N3): `#059669` reaches 3.77:1 for a 13 px semibold word, below the 4.5:1 of WCAG AA; the other colours pass.
- Not run: screen readers, Firefox, Safari, a real Windows contrast theme.

## Server-side and string rendering

`renderPerformanceInsight` and `computePerformanceInsightModel` need no DOM, and the string output is complete: there is no behaviour to attach. `mountPerformanceInsight` re-renders; it does not attach to existing markup. The city name is escaped.

## Limits and deviations worth knowing

- Emissions is not inverted (SOURCE.md N1): do not pass an index where lower is better without accepting that wording.
- With five equal scores the same dimension is named as the strength and as the opportunity.
- The figures carry "%" whatever their unit, and the mean that grades the city is never printed.
- The source headline ends with a space before `</h3>`; it is kept.
- Defects found while writing this file are listed in [`docs/handoff/usage-docs.md`](../../../docs/handoff/usage-docs.md).

## Links

[SOURCE.md](./SOURCE.md) · [demo.html](./demo.html) · [fixtures.mjs](./fixtures.mjs) · [input.schema.json](./input.schema.json) · [usage-example.html](./usage-example.html) · evidence: [`docs/evidence/vf-04-city/`](../../../docs/evidence/vf-04-city/), [`docs/evidence/usage-docs/report.json`](../../../docs/evidence/usage-docs/report.json) · tests: [`components/tests/usage-docs.test.mjs`](../../tests/usage-docs.test.mjs)

# City metric image picker — how to use it

A function, not a visual: given the position of the selected metric (0 to 4) it returns the URL of the picture that belongs to it, from your own set of five or from five placeholder tiles that ship with the library. It ports the selection logic of one Power BI measure; the photographs that measure links to are not part of this repository. Provenance is in [SOURCE-metric-image.md](./SOURCE-metric-image.md).

## When to use it, when not

Use it when a page built from the City scorecard parts has a metric selector and one picture should follow the selection, in the source's order of metrics.

Do not use it when
- you want the source's photographs: they are hot-linked third-party media without a stated licence and are neither copied nor requested here;
- your metrics are not the five of the scorecard or come in another order: the mapping is a frozen list of five keys. A plain object lookup of your own is simpler;
- you need an image element: this returns a URL or null and renders nothing.

## Files to load

| File | Why |
|---|---|
| `components/fidelity/city-shared/metric-image.mjs` | ES module. It imports `./city-shared.mjs`, which imports `../peaches-kpi-row/peaches-kpi-row.mjs`: serve both folders. |

No stylesheet and no font. The page below is [`usage-example.city-metric-image.html`](./usage-example.city-metric-image.html); it links the City token sheet only to style itself.

<!-- usage:begin example usage-example.city-metric-image.html -->
```html
<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>City metric image picker - usage example (fictional data)</title>
<link rel="stylesheet" href="../design-systems/city.css"><!-- only for the colours of this page; the picker has no stylesheet -->
<style>
  body { margin: 16px; font: 13px var(--city-font); color: var(--city-text-primary); background: var(--city-canvas); }
  #tile { display: block; width: 64px; height: 64px; border-radius: var(--city-radius-md); }
  .row { display: flex; gap: 8px; margin-top: 12px; }
  .row img { width: 40px; height: 40px; border-radius: var(--city-radius-sm); }
</style>
</head>
<body>
<p id="caption"></p>
<img id="tile" alt="">
<div class="row" id="defaults" aria-label="The five placeholder tiles"></div>
<script type="module">
import { selectMetricImage, metricForParameterOrder, METRIC_PARAMETER_ORDER } from './metric-image.mjs';

// Fictional: the Harbourline Ferry Network shows its own picture for the selected metric (plain colour tiles here).
const input = {
  order: 2,
  images: {
    livability: 'data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 64 64%22%3E%3Crect width=%2264%22 height=%2264%22 fill=%22%230066CC%22/%3E%3C/svg%3E',
    affordability: 'data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 64 64%22%3E%3Crect width=%2264%22 height=%2264%22 fill=%22%231565C0%22/%3E%3C/svg%3E',
    transit: 'data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 64 64%22%3E%3Crect width=%2264%22 height=%2264%22 fill=%22%23357B7B%22/%3E%3C/svg%3E',
    greenSpace: 'data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 64 64%22%3E%3Crect width=%2264%22 height=%2264%22 fill=%22%234A9B9B%22/%3E%3C/svg%3E',
    emissions: 'data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 64 64%22%3E%3Crect width=%2264%22 height=%2264%22 fill=%22%23C62828%22/%3E%3C/svg%3E',
  },
};

// The function returns a URL or null: decide yourself what an empty selection shows.
const url = selectMetricImage(input.order, input.images);
const tile = document.querySelector('#tile');
if (url === null) tile.hidden = true; else tile.src = url; // set the property; in an HTML string, escape the URL
document.querySelector('#caption').textContent = `Selected metric: ${metricForParameterOrder(input.order) ?? 'none'}`;

// Without the second argument: the placeholder tiles that ship with the library.
METRIC_PARAMETER_ORDER.forEach((metric, order) => {
  const img = document.querySelector('#defaults').appendChild(document.createElement('img'));
  img.src = selectMetricImage(order);
  img.alt = metric;
});
</script>
</body>
</html>
```
<!-- usage:end example -->

<!-- usage:begin renders city-metric-image.input.schema.json -->
Text the second example prints (asserted by the test): `data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 64 64%22%3E%3Crect width=%2264%22 height=%2264%22 fill=%22%23357B7B%22/%3E%3C/svg%3E`.
<!-- usage:end renders -->

The same arguments are `examples[1]` of [`city-metric-image.input.schema.json`](./city-metric-image.input.schema.json); `examples[0]` is the call with the position alone (`selectMetricImage(0)`), which returns the livability placeholder. The module has no fixtures.

## API

<!-- usage:begin api -->
| Export | Signature | `length` | Source comment |
|---|---|---|---|
| `METRIC_PARAMETER_ORDER` | constant (array) | – | 'Parameter'[Parameter Order] 0-4 → metric (note: green space is 3 and emissions 4 in the field parameter). |
| `METRIC_PLACEHOLDERS` | constant (object) | – | Original placeholder art (simple glyphs on the City navy; not from the source). |
| `metricForParameterOrder` | `metricForParameterOrder(order)` | 1 | The metric key for SELECTEDVALUE('Parameter'[Parameter Order]); null (BLANK) for no single selection or another value. |
| `selectMetricImage` | `selectMetricImage(order, images = METRIC_PLACEHOLDERS)` | 1 | The image URL the measure would return, taken from `images` (default: the placeholders). |
<!-- usage:end api -->

- **`selectMetricImage(order, images)`** returns a string (the URL) or `null`. `images` is optional, and so is each metric in it: what you leave out is taken from `METRIC_PLACEHOLDERS`. It throws only when `images` is neither an object nor null.
- **`metricForParameterOrder(order)`** returns the metric key for a position (`0` → `'livability'`, … `4` → `'emissions'`) or `null` for anything that is not an integer from 0 to 4.
- `METRIC_PARAMETER_ORDER` is the frozen order `['livability', 'affordability', 'transit', 'greenSpace', 'emissions']`; `METRIC_PLACEHOLDERS` holds the five placeholder data URIs under those keys.
- No DOM, no events, no state.

## Input

The function takes two positional arguments. The schema [`city-metric-image.input.schema.json`](./city-metric-image.input.schema.json) (JSON Schema 2020-12) describes them as one object, `{ order, images }`, so that the table and the tests can name them; the tests pass the members in that order.

<!-- usage:begin input city-metric-image.input.schema.json -->
| Field | Type | Required | Default | Meaning, units, formatting, behaviour when missing |
|---|---|---|---|---|
| `order` | integer \| null | yes | – | Position of the selected metric in the source's field parameter: 0 livability, 1 affordability (housing), 2 transit, 3 greenSpace, 4 emissions. Note that green space comes before emissions here. Anything else (null, undefined, 5, -1, 1.5, the string "1") returns null, as the measure returns BLANK when not exactly one metric is selected. Limits: ≥ 0, ≤ 4. |
| `images` | object \| null | no | `null` | Your image per metric. A metric you leave out keeps the placeholder tile of this repository (64 × 64 line glyphs on dark blue, as SVG data URIs); so do all five without the argument or with null. Give null for a metric to have no picture for it. |
| `images.livability` | string \| null | no | – | Image URL for livability. Returned unchanged when it is an https URL, a relative path or a data URI of type png, jpeg, webp or svg+xml; otherwise null (http, protocol-relative //host, javascript:, other data types, a backslash or a control character, an empty string, a non-string). null: no picture for this metric. |
| `images.affordability` | string \| null | no | – | Image URL for affordability. Returned unchanged when it is an https URL, a relative path or a data URI of type png, jpeg, webp or svg+xml; otherwise null (http, protocol-relative //host, javascript:, other data types, a backslash or a control character, an empty string, a non-string). null: no picture for this metric. |
| `images.transit` | string \| null | no | – | Image URL for transit. Returned unchanged when it is an https URL, a relative path or a data URI of type png, jpeg, webp or svg+xml; otherwise null (http, protocol-relative //host, javascript:, other data types, a backslash or a control character, an empty string, a non-string). null: no picture for this metric. |
| `images.greenSpace` | string \| null | no | – | Image URL for greenSpace. Returned unchanged when it is an https URL, a relative path or a data URI of type png, jpeg, webp or svg+xml; otherwise null (http, protocol-relative //host, javascript:, other data types, a backslash or a control character, an empty string, a non-string). null: no picture for this metric. |
| `images.emissions` | string \| null | no | – | Image URL for emissions. Returned unchanged when it is an https URL, a relative path or a data URI of type png, jpeg, webp or svg+xml; otherwise null (http, protocol-relative //host, javascript:, other data types, a backslash or a control character, an empty string, a non-string). null: no picture for this metric. |
<!-- usage:end input -->

### What throws

<!-- usage:begin throws city-metric-image.input.schema.json -->
| Input | Why | Error | Message |
|---|---|---|---|
| `images` = `["/a.png"]` | images is neither an object nor null (an array, a string, a number) | `TypeError` | `images must be an object { metric: url }` |
<!-- usage:end throws -->

### What is accepted silently

`null` is the function's answer for "no picture".

<!-- usage:begin fallbacks city-metric-image.input.schema.json -->
| Input | Result (no error) |
|---|---|
| `order` missing | null: no single metric is selected. |
| `order` = `null` | null. |
| `order` = `5` | Outside 0 to 4: null. |
| `order` = `"2"` | A string is not a position: null. |
| `images` missing | The placeholder tile of the selected metric, as an SVG data URI. |
| `images.transit` missing | The placeholder tile of the metric you left out. |
| `images.transit` = `null` | null for a metric: no picture for it. |
| `images.transit` = `"http://cdn.example/transit.webp"` | Not https: null. |
| `images.transit` = `"//cdn.example/transit.webp"` | Protocol-relative: null. |
| `images.transit` = `"img/transit.webp"` | A relative path is returned unchanged. |
| `images` = `null` | null is no images: the placeholder tiles, as without the argument. |
<!-- usage:end fallbacks -->

Also tried: `https://` in capitals, `./x.jpg`, `../x.png`, `/static/x.svg`, a path with a query and fragment, and `data:image/png;base64,…` are returned unchanged; `javascript:`, `ftp:`, `blob:`, `data:text/html`, `data:image/gif`, a blank string, a number and an object return `null`. A URL may contain a space or a double quote and is returned as it is.

## Hard-wired copy

<!-- usage:begin hard-wired -->
None: every visible string comes from the input.
<!-- usage:end hard-wired -->

The function prints no text. Fixed are the five metric keys and their order.

## Theming

<!-- usage:begin css-vars -->
The stylesheet declares and reads no custom properties.
<!-- usage:end css-vars -->

There is nothing to theme. The placeholder tiles are drawn with literals: background `#0A1628` (the City navy, `--city-nav-bg` in [`design-systems/city.css`](../design-systems/city.css)) and a `#7FC8C8` line. To change them, pass your own `images`.

## Sizing and responsive behaviour

The function returns a URL; size is yours to set on the element that shows it. The placeholders are square (viewBox 64 × 64) vector images and stay sharp at any size.

## Interaction and accessibility

Nothing here is interactive. The function gives no text alternative: write the `alt` of your image yourself (the metric name, or empty when the picture is decoration beside a visible label), and decide what an empty selection shows: check for `null` before you assign the result to `img.src`.

## Server-side and string rendering

Both functions are pure and need no DOM. The returned URL is not HTML-escaped: assign it to a property (`img.src = url`), or escape it before writing it into markup, because a caller URL may contain a double quote.

## Limits and deviations worth knowing

- Green space is position 3 and emissions position 4, unlike the order used by the other City components (emissions before green space). Use `METRIC_PARAMETER_ORDER`, not your own list.
- A partial `images` object falls back to the placeholders for the metrics it leaves out, and to nothing (null) for a metric that is null or has a refused address. To show no placeholder at all, give null for every metric without a picture.
- The placeholder art is this repository's own and differs from the source's pictures (SOURCE-metric-image.md D1); unsafe URLs return `null` instead of passing through (D2).
- Defects found while writing this file are listed in [`docs/handoff/usage-docs.md`](../../../docs/handoff/usage-docs.md).

## Links

[SOURCE-metric-image.md](./SOURCE-metric-image.md) · [metric-image.mjs](./metric-image.mjs) · [city-metric-image.input.schema.json](./city-metric-image.input.schema.json) · [usage-example.city-metric-image.html](./usage-example.city-metric-image.html) · evidence: [`docs/evidence/vf-04-misc/`](../../../docs/evidence/vf-04-misc/), [`docs/evidence/usage-docs/report.json`](../../../docs/evidence/usage-docs/report.json) · tests: [`components/tests/usage-docs.test.mjs`](../../tests/usage-docs.test.mjs)

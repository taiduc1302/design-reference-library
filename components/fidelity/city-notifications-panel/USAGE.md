# City notifications panel — how to use it

A dark side panel (280 × 720 px at source size) with a heading, a count badge, up to three toned alert cards and a light summary card at the bottom. It ports three Power BI measures that differ in data and wording but share the shell; provenance is in [SOURCE.md](./SOURCE.md).

There are two ways in:
- **`renderNotificationsPanel(view)`** draws any title, cards and footer you pass. This page documents that input.
- **Three ready measures** build such a view from scorecard data: 10-year insights for one city, alerts across all cities, one-year insights for one city. Their wording is fixed; see [The three ready measures](#the-three-ready-measures).

## When to use it, when not

Use it for a short, finished list of messages next to a dashboard, one to three cards of one or two sentences each.

Do not use it when
- there can be more than three cards: the panel does not scroll, extra cards squeeze the others and cut their text;
- messages arrive while the page is open: there is no live region, no dismissing and no link inside a card;
- readers need comfortable text: the cards use 8–12 px type.

## Files to load

| File | Why |
|---|---|
| `components/fidelity/city-notifications-panel/city-notifications-panel.css` | All layout and colour; scoped under `.cnp`. No font file (system-ui). |
| `components/fidelity/city-notifications-panel/city-notifications-panel.mjs` | ES module. It imports `../city-shared/city-shared.mjs`, which imports `../peaches-kpi-row/peaches-kpi-row.mjs`: serve all three folders. |

The page below is [`usage-example.html`](./usage-example.html).

<!-- usage:begin example usage-example.html -->
```html
<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>City notifications panel - usage example (fictional data)</title>
<link rel="stylesheet" href="./city-notifications-panel.css">
<style>
  body { margin: 16px; background: #F3F5F8; }
  #panel { --cnp-height: 520px; } /* the panel is 280 x 720 px unless --cnp-width / --cnp-height say otherwise */
</style>
</head>
<body>
<div id="panel"></div>
<script type="module">
import { renderNotificationsPanel } from './city-notifications-panel.mjs';

// Fictional: service notices of the Harbourline Ferry Network. This is the panel's own "view" input:
// your titles, your text. The three source measures (10-year insights, all-city alerts, one-city
// insights) build such a view from scorecard data; see USAGE.md.
const input = {
  title: 'Service notices',
  subtitle: 'Harbourline • week 23',
  badge: { text: '2 notices', tone: 'red' },
  cards: [
    {
      tone: 'red', icon: 'alert', label: 'Cancelled', meta: 'Today',
      title: 'Skerry Point 14:10 sailing',
      body: ['Swell above ', { em: '3.5 m', tone: 'red' }, ' at the outer berth.'],
    },
    {
      tone: 'amber', icon: 'warning', label: 'Delay', meta: 'Route 4',
      title: 'Ansel Quay turnaround',
      body: ['Running ', { em: '25 min late', tone: 'amber' }, ' after a ramp fault.'],
    },
  ],
  footer: {
    icon: 'doc', label: 'Summary', title: 'On-time sailings',
    body: [{ em: '91.4 %', tone: 'brand' }, ' this week. See the ', { strong: 'timetable' }, ' for replacements.'],
  },
};

// There is no mount function for a view: the renderer returns escaped markup, assign it yourself.
document.querySelector('#panel').innerHTML = renderNotificationsPanel(input, { idPrefix: 'notices' });
</script>
</body>
</html>
```
<!-- usage:end example -->

<!-- usage:begin renders input.schema.json -->
Text the second example prints (asserted by the test): `Service notices`, `Harbourline • week 23`, `2 notices`, `Skerry Point 14:10 sailing`, `3.5 m`, `91.4 %`.
<!-- usage:end renders -->

The same input is `examples[1]` of [`input.schema.json`](./input.schema.json); `examples[0]` is the view that `computeInsightsPanelModel` builds from `INSIGHTS_STATES.base` in [`fixtures.mjs`](./fixtures.mjs).

## API

<!-- usage:begin api -->
| Export | Signature | `length` | Source comment |
|---|---|---|---|
| `SOURCE` | constant (object) | – |  |
| `TONES` | constant (object) | – | Card tones: the three alert colours of the measures (and the matching 15 % border). |
| `ICONS` | constant (object) | – | Icon bodies copied from the measures (13 px, stroke 2.5). |
| `computeInsightsPanelModel` | `computeInsightsPanelModel(input)` | 1 |  |
| `computeNotificationsModel` | `computeNotificationsModel(input)` | 1 |  |
| `computePage2NotificationsModel` | `computePage2NotificationsModel(input)` | 1 |  |
| `renderNotificationsPanel` | `renderNotificationsPanel(view, { idPrefix, label } = {})` | 1 | Render a panel view ({title, subtitle, badge, cards, footer} or {empty}). |
| `renderInsightsPanel` | `renderInsightsPanel(input, options)` | 2 |  |
| `renderNotificationsComplete` | `renderNotificationsComplete(input, options)` | 2 |  |
| `renderPage2Notifications` | `renderPage2Notifications(input, options)` | 2 |  |
| `mountInsightsPanel` | `mountInsightsPanel(…)` | 2 |  |
| `mountNotificationsComplete` | `mountNotificationsComplete(…)` | 2 |  |
| `mountPage2Notifications` | `mountPage2Notifications(…)` | 2 |  |
<!-- usage:end api -->

- **`renderNotificationsPanel(view, { idPrefix, label })`** returns one `<section class="cnp">` as a string, or `<p class="cnp-empty">` when `view.empty` is present. `idPrefix` (optional) is the stem of the heading id; default `cnp-<n>` from a counter that grows with every call. It must start with a letter and hold only letters, digits, `-` and `_`; anything else throws `TypeError`. `label` (optional string) becomes the accessible name of the section (`aria-label`) in place of its heading; use it when a page shows several panels with the same heading. Without it the section is named by its `<h2>` (`aria-labelledby`). A `label` that is not a string throws `TypeError`.
- **`renderInsightsPanel`, `renderNotificationsComplete`, `renderPage2Notifications`** take the scorecard data of one ready measure plus the same options.
- **`computeInsightsPanelModel`, `computeNotificationsModel`, `computePage2NotificationsModel`** return the view for that data, with the intermediate values under `vars`. Change its texts and pass it to `renderNotificationsPanel` when only the wording has to differ.
- **`mountInsightsPanel`, `mountNotificationsComplete`, `mountPage2Notifications`** take `(target, input, options)`, replace the children of `target` and return `{ update(nextInput), destroy() }`. They throw `TypeError: target must be a DOM element` when `target` has no `replaceChildren`.
- There is no mount function for a plain view: assign the string yourself, as the example does.
- No events or callbacks. `ICONS` and `TONES` are the frozen icon paths and card colours; `SOURCE` records the pin.

## Input

Schema: [`input.schema.json`](./input.schema.json) (JSON Schema 2020-12) for the view. The table is generated from it.

<!-- usage:begin input input.schema.json -->
| Field | Type | Required | Default | Meaning, units, formatting, behaviour when missing |
|---|---|---|---|---|
| `empty` | string | no | – | When present (even as an empty string) nothing else is read: the function returns &lt;p class="cnp-empty"&gt;text&lt;/p&gt;, a plain dark-grey 12 px line without the panel. |
| `title` | string | yes, unless empty is given | – | Panel heading (h2, 19 px bold, white). Also the accessible name of the section. |
| `subtitle` | string | yes, unless empty is given | – | Context line under the heading (11 px), left of the badge. |
| `badge` | object | yes, unless empty is given | – | Count pill right of the subtitle. |
| `badge.text` | string | yes | – | Pill text, e.g. "2 notices". No pluralisation is done for you. |
| `badge.tone` | "brand" \| "red" \| "amber" \| "blue" | yes | – | "red" gives a red pill; "brand" the default blue one. "amber" and "blue" are accepted but look like "brand" (the stylesheet has no rule for them). |
| `cards` | array of object | yes, unless empty is given | – | Dark alert cards, top to bottom, sliding in one after another. May be empty. The source shows at most three; the panel has a fixed height and no scrolling, so with more cards than fit every card is squeezed and its text cut off. |
| `cards[].tone` | "red" \| "amber" \| "blue" | yes | – | Colour of the icon, the label and the card's faint outline. ("brand" passes the code's check but leaves the card without its tone colour.) |
| `cards[].icon` | "trend" \| "star" \| "warning" \| "alert" \| "check" \| "doc" \| "help" | yes | – | Icon left of the label, 13 px. |
| `cards[].label` | string | yes | – | Category next to the icon (9 px, upper-cased by CSS), e.g. "Cancelled". |
| `cards[].meta` | string | yes | – | Small text at the top right of the card, e.g. a date or route. |
| `cards[].title` | string | yes | – | Card heading (h3, 12 px semibold, white). Wraps. |
| `cards[].body` | array of string \| object \| object | yes | – | Card text (10 px): a list of segments. |
| `cards[].body[].em` | string | yes | – | Emphasised text (semibold, coloured). |
| `cards[].body[].tone` | "red" \| "amber" \| "blue" \| "brand" | yes | – | Colour of the emphasised text. |
| `cards[].body[].strong` | string | yes | – | Semibold text in the surrounding colour. |
| `footer` | object | yes, unless empty is given | – | The light summary card pinned to the bottom of the panel. Always drawn, always in the brand tone. |
| `footer.icon` | "trend" \| "star" \| "warning" \| "alert" \| "check" \| "doc" \| "help" | yes | – | Icon left of the label, drawn in the brand blue. |
| `footer.label` | string | yes | – | Category next to the icon. |
| `footer.title` | string | yes | – | Heading of the light card (dark text). |
| `footer.body` | array of string \| object \| object | yes | – | Text of the light card. |
| `footer.body[].em` | string | yes | – | Emphasised text (semibold, coloured). |
| `footer.body[].tone` | "red" \| "amber" \| "blue" \| "brand" | yes | – | Colour of the emphasised text. |
| `footer.body[].strong` | string | yes | – | Semibold text in the surrounding colour. |
| `vars` | any | no | – | Present on views returned by the compute*Model functions (the intermediate values, named after the source DAX variables). Ignored by the renderer. |
<!-- usage:end input -->

### What throws

<!-- usage:begin throws input.schema.json -->
| Input | Why | Error | Message |
|---|---|---|---|
| `the input` = `null` | view is not an object | `TypeError` | `view must be an object` |
| `badge` missing | missing badge | `TypeError` | `badge must be an object` |
| `badge.tone` missing | missing tone | `RangeError` | `unknown tone undefined` |
| `badge.tone` = `"green"` | tone outside red, amber, blue, brand | `RangeError` | `unknown tone green` |
| `cards` missing | missing cards (pass an empty list for a panel without alert cards) | `TypeError` | `cards must be an array` |
| `cards[0].tone` missing | card without tone | `RangeError` | `unknown tone undefined` |
| `cards[0].icon` missing | card without icon | `RangeError` | `unknown icon or tone` |
| `cards[0].icon` = `"bell"` | icon outside the seven names | `RangeError` | `unknown icon or tone` |
| `cards[0].body` missing | card without body | `TypeError` | `cards[0].body must be an array` |
| `cards[0].body` = `"Swell above 3.5 m."` | body given as a string instead of a list of segments | `TypeError` | `cards[0].body must be an array` |
| `footer` missing | missing footer | `TypeError` | `footer must be an object` |
| `footer.icon` missing | footer without icon | `RangeError` | `unknown icon or tone` |
| `footer.body` missing | footer without body | `TypeError` | `footer.body must be an array` |
| `footer.body[0].tone` missing | emphasised segment without tone | `RangeError` | `unknown tone undefined` |
| `title` missing | missing text (before 2026-12-25 the panel printed the word "undefined") | `TypeError` | `title must be a string` |
| `subtitle` missing | missing text (before 2026-12-25 the panel printed the word "undefined") | `TypeError` | `subtitle must be a string` |
| `badge.text` missing | missing text (before 2026-12-25 the panel printed the word "undefined") | `TypeError` | `badge.text must be a string` |
| `cards[0].label` missing | missing text (before 2026-12-25 the panel printed the word "undefined") | `TypeError` | `cards[0].label must be a string` |
| `cards[0].meta` missing | missing text (before 2026-12-25 the panel printed the word "undefined") | `TypeError` | `cards[0].meta must be a string` |
| `cards[0].title` missing | missing text (before 2026-12-25 the panel printed the word "undefined") | `TypeError` | `cards[0].title must be a string` |
| `footer.label` missing | missing text (before 2026-12-25 the panel printed the word "undefined") | `TypeError` | `footer.label must be a string` |
| `footer.title` missing | missing text (before 2026-12-25 the panel printed the word "undefined") | `TypeError` | `footer.title must be a string` |
| `footer.body[0].em` missing | missing text (before 2026-12-25 the panel printed the word "undefined") | `TypeError` | `footer.body[0].em must be a string` |
| `title` = `23` | a text that is not a string (a number, null, an object) | `TypeError` | `title must be a string` |
| `the input` = `{"empty": 0}` | empty given but not a string | `TypeError` | `empty must be a string` |
<!-- usage:end throws -->

### What is accepted silently

<!-- usage:begin fallbacks input.schema.json -->
| Input | Result (no error) |
|---|---|
| `the input` = `{"empty": "No notices today"}` | Plain text instead of the panel. |
| `cards` = `[]` | A panel with only the light footer card. |
| `badge.tone` = `"amber"` | Accepted, but the pill keeps the brand blue (no amber rule in the stylesheet). |
<!-- usage:end fallbacks -->

A missing part or a text that is not a string throws a `TypeError` that names it (`cards[0].title must be a string`); nothing prints the word "undefined" any more. An empty string is accepted and prints nothing.

### The three ready measures

| Functions | Data | Cards |
|---|---|---|
| `…InsightsPanel` | `{ city, series, startYear, endYear }`: yearly series for all five dimensions; the years default to 2015 and 2024 | biggest ten-year change, overall change, widest range |
| `…NotificationsComplete`, `computeNotificationsModel` | `{ year, cities }`: per city `current` and `previous` values | rising emissions, falling affordability, top performer |
| `…Page2Notifications` | `{ city, year, current, previous }`: all five dimensions for two years | biggest one-year change, overall change, strongest dimension |

A card appears only when its threshold is met. With no card at all the result is the plain-text state. All rules are in [SOURCE.md](./SOURCE.md).

## Hard-wired copy

A plain view has none: every word comes from the input. The ready measures always print these:

<!-- usage:begin hard-wired -->
- `City Insights (heading; the all-city measure has its own)`
- `All Cities (context line when no city is selected)`
- `Priority, followed by Focus Area: <weakest dimension>`
- `Strength, followed by <strongest dimension> Leads`
- `Baseline, followed by Overall Performance Up|Down`
- `<n> insight(s) (badge)`
<!-- usage:end hard-wired -->

## Theming

`--cnp-red`, `--cnp-amber`, `--cnp-blue` and `--cnp-brand` are **declared on `.cnp` itself**: a value set on `:root` or a wrapper is ignored. Override them with a rule on `.cnp`. `--cnp-width` and `--cnp-height` are only read, so any ancestor can set them.

<!-- usage:begin css-vars -->
| Property | Default | Declared on | Effect |
|---|---|---|---|
| `--cnp-red` | `#FF6B6B` | `.cnp` | Red badge, label and emphasis of red cards. |
| `--cnp-amber` | `#FFB74D` | `.cnp` | Label and emphasis of amber cards. |
| `--cnp-blue` | `#66B2FF` | `.cnp` | Label and emphasis of blue cards. |
| `--cnp-brand` | `#0066CC` | `.cnp` | Default badge, label and emphasis of the light footer card. |
| `--cnp-width` | `280px` (`var()` fallback) | not declared: set it on the root element or any ancestor | Panel width; never more than the host. |
| `--cnp-height` | `720px` (`var()` fallback) | not declared: set it on the root element or any ancestor | Panel height. The content does not scroll. |
| `--cnp-tone` | `var(--cnp-red)` | `.cnp .cnp-card[data-tone="red"]`; also `var(--cnp-amber)` on `.cnp .cnp-card[data-tone="amber"]`, `var(--cnp-blue)` on `.cnp .cnp-card[data-tone="blue"]`, `var(--cnp-brand)` on `.cnp .cnp-card--light` | Internal: set per card from its tone. Do not override. |
| `--cnp-tone-15` | `rgba(255,107,107,0.15)` | `.cnp .cnp-card[data-tone="red"]`; also `rgba(255,183,77,0.15)` on `.cnp .cnp-card[data-tone="amber"]`, `rgba(102,178,255,0.15)` on `.cnp .cnp-card[data-tone="blue"]` | Internal: the faint card outline, set per card from its tone. |
<!-- usage:end css-vars -->

The icon strokes, the faint card outlines and the panel gradient are literals and do not follow the properties. Matching token file: [`design-systems/city.css`](../design-systems/city.css); the panel does not read `--city-*` itself.

## Sizing and responsive behaviour

- The panel is 280 px wide and never wider than its host; 720 px high unless `--cnp-height` says otherwise.
- `.cnp` is a size container. At 240 px and below the side padding shrinks and the badge may wrap under the context line.
- The height is fixed and overflow is cut off. Check your longest texts at your height.

## Interaction and accessibility

What you can rely on:
- A `<section>` named by its `h2`, a list of cards, one `h3` per card. Icons are hidden from assistive technology.
- `prefers-reduced-motion: reduce` removes the slide-in. `forced-colors: active` adds borders and system colours.

Known gaps:
- Nothing in the panel can receive focus; cut-off text cannot be reached.
- The heading levels are fixed at `h2` and `h3`.
- The meta text is 8 px at 40 % white.
- Not run: screen readers, Firefox, Safari, a real Windows contrast theme.

## Server-side and string rendering

All `render…` and `compute…` functions work without a DOM. Pass `idPrefix` for stable ids. The mount functions re-render; they do not attach to existing markup. Input values are escaped; an unsafe `idPrefix` is refused.

## Limits and deviations worth knowing

- Badge tones `amber` and `blue` are accepted but look like `brand`.
- The card's coloured left rule of the source never shows there either: a later border rule replaces it.
- Badge texts are not pluralised for you in a plain view.
- Defects found while writing this file are listed in [`docs/handoff/usage-docs.md`](../../../docs/handoff/usage-docs.md).

## Links

[SOURCE.md](./SOURCE.md) · [demo.html](./demo.html) · [fixtures.mjs](./fixtures.mjs) · [input.schema.json](./input.schema.json) · [usage-example.html](./usage-example.html) · evidence: [`docs/evidence/vf-04-city/`](../../../docs/evidence/vf-04-city/) · tests: [`components/tests/usage-docs.test.mjs`](../../tests/usage-docs.test.mjs)

# With / without toggle — how to use it

One panel that shows the same situation in two states, "without" and "with", and a two-option control that flips between them. Headline and summary, up to four stat tiles, a split bar and a row of dots change together with a short transition; the chosen state's surface spreads as a circle from the option the reader picked. It is an original concept of this library, not a port: design notes and provenance are in [NOTES.md](./NOTES.md).

## When to use it, when not

Use it to show the effect of one change on one situation with a handful of numbers: a process with and without a tool, a timetable with and without a measure.

Do not use it when
- there are more than two states, or the two are not "before and after" of one change: the wording of the change notes ("+53 pts vs without") assumes that;
- you have more than four metrics, a split of more than three parts, or more than 60 items to show as dots;
- a value can be negative: every number must be zero or more;
- the comparison must be readable at a glance without interaction: only one state is visible at a time. Put two static renders side by side instead (see [Server-side and string rendering](#server-side-and-string-rendering)).

## Files to load

| File | Why |
|---|---|
| `components/concepts/with-without-toggle/with-without-toggle.css` | All layout, colour and motion; scoped under `.wwt`. No font file (the system UI font). |
| `components/concepts/with-without-toggle/with-without-toggle.mjs` | ES module without imports: this one folder is enough. |

The page below is [`usage-example.html`](./usage-example.html).

<!-- usage:begin example usage-example.html -->
```html
<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>With / without toggle - usage example (fictional data)</title>
<link rel="stylesheet" href="./with-without-toggle.css">
<style>
  body { margin: 16px; background: #ffffff; }
  #compare { max-width: 1040px; margin: 0 auto; } /* the component adapts to this width, not to the viewport */
</style>
</head>
<body>
<div id="compare"></div>
<script type="module">
import { mountWithWithoutToggle } from './with-without-toggle.mjs';

// Fictional: the Friday evening sailing from Port Maren, with walk-up boarding and with timed tickets.
const input = {
  eyebrow: 'Harbourline Ferry Network, Port Maren',
  title: 'The same Friday sailing, two ways',
  intro: 'The 17:40 to Skerry Point carries the same cars and foot passengers. Compare walk-up boarding with timed tickets that spread arrivals over the hour before departure.',
  footnote: 'Invented figures for a fictional ferry operator. Not a forecast or a measured result.',
  initialState: 'with',
  labels: {
    group: 'Show the sailing',
    without: 'Walk-up boarding',
    with: 'With timed tickets',
    baseline: 'Walk-up baseline',
    deltaSuffix: 'vs walk-up',
    dotsOpen: 'Left behind',
    dotsClosed: 'On board',
    staticNote: 'This is the sailing “{state}”. The comparison switch needs JavaScript.',
  },
  states: {
    without: {
      headline: 'Everyone arrives in the last twenty minutes',
      summary: 'The queue backs up past the terminal gate, loading starts late and the last cars wait for the next sailing.',
      announce: 'Walk-up boarding: 64% of sailings leave on time, 9 cars left behind.',
    },
    with: {
      headline: 'Boarding runs to the timetable',
      summary: 'Ticket slots spread arrivals, the deck crew loads lane by lane and the ramp lifts on the minute.',
      announce: 'With timed tickets: 91% of sailings leave on time, 1 car left behind.',
    },
  },
  metrics: [
    { id: 'on-time', label: 'Sailings that leave on time', unit: '%', decimals: 0, without: 64, with: 91 },
    { id: 'queue', label: 'Longest wait at the gate', unit: 'min', decimals: 0, without: 18, with: 7 },
  ],
  split: {
    label: 'Where the 40 minutes before departure go',
    unit: 'min',
    decimals: 0,
    parts: [
      { id: 'queue', label: 'Queueing', without: 22, with: 8 },
      { id: 'loading', label: 'Loading', without: 14, with: 14 },
      { id: 'spare', label: 'Spare', without: 4, with: 18 },
    ],
  },
  dots: { label: 'Cars left on the quay at departure', without: 9, with: 1 },
};

const view = mountWithWithoutToggle(document.querySelector('#compare'), input, {
  idPrefix: 'sailing',
  onChange: (next, previous) => { document.title = `Showing: ${next}`; }, // called after every switch
});
// view.setState('without'), view.toggle(), view.getState(); view.update(nextInput) keeps the state; view.destroy() removes the listeners.
</script>
</body>
</html>
```
<!-- usage:end example -->

<!-- usage:begin renders input.schema.json -->
Text the second example prints (asserted by the test): `Harbourline Ferry Network, Port Maren`, `The same Friday sailing, two ways`, `Boarding runs to the timetable`, `91%`, `7 min`, `+27 pts vs walk-up`, `−11 min vs walk-up`, `Cars left on the quay at departure`, `This is the sailing “With timed tickets”. The comparison switch needs JavaScript.`.
<!-- usage:end renders -->

The same input is `examples[1]` of [`input.schema.json`](./input.schema.json); `examples[0]` is the demo fixture `BASE_INPUT` from [`fixtures.mjs`](./fixtures.mjs) (a fictional studio's week with and without an operator).

## API

<!-- usage:begin api -->
| Export | Signature | `length` | Source comment |
|---|---|---|---|
| `CONCEPT` | constant (object) | – |  |
| `STATES` | constant (array) | – |  |
| `LIMITS` | constant (object) | – |  |
| `MOTION` | constant (object) | – | Timing of the value tween; the CSS transitions use the custom properties on .wwt. |
| `otherState` | `otherState(state)` | 1 |  |
| `normalizeInput` | `normalizeInput(input)` | 1 | Validate and normalise the input. |
| `escapeHtml` | `escapeHtml(value)` | 1 |  |
| `formatNumber` | `formatNumber(value, decimals = 0)` | 1 | Fixed decimals, en-US grouping, never "-0". |
| `withUnit` | `withUnit(formatted, unit)` | 2 | "91%", "0.5 days", "4.5 h" |
| `formatDelta` | `formatDelta(metric, labels = DEFAULT_LABELS)` | 1 | Change from the "without" state to the "with" state, e.g. "+53 pts vs without". |
| `splitGeometry` | `splitGeometry(values, scale, width = BAR_W)` | 2 | Segment rectangles and gap positions of the split bar (viewBox units) for part values. |
| `dotDelays` | `dotDelays(from, to, total, step = MOTION.dotStep)` | 3 | Per-dot transition delays (ms) for a change from `from` to `to` open dots. |
| `washGeometry` | `washGeometry(panel, origin)` | 2 | Circle that grows from `origin` (centre of the chosen option) until it covers `panel`. |
| `nextStateForKey` | `nextStateForKey(key, current)` | 2 | Keys handled on top of native radio behaviour (arrows and Space are native). |
| `easeOutCubic` | `easeOutCubic(t)` | 1 |  |
| `valuesFor` | `valuesFor(model, state)` | 2 | Numbers shown in a state, in render order. |
| `lerpValues` | `lerpValues(a, b, t)` | 3 |  |
| `figureLabels` | `figureLabels(model, state)` | 2 | Accessible names that describe the final state of each figure. |
| `renderWithWithoutToggle` | `renderWithWithoutToggle(input, options = {})` | 1 | Render the component as an HTML string. |
| `mountWithWithoutToggle` | `mountWithWithoutToggle(target, input, options = {})` | 2 | Mount the interactive component into `target` (any static markup already in it is replaced). |
| `mount` | `mount(…)` | 2 | Re-export. |
| `render` | `render(…)` | 1 | Re-export. |
<!-- usage:end api -->

- **`renderWithWithoutToggle(input, { idPrefix, interactive, state, headingLevel })`** returns one `<section class="wwt">` as a string.
  - By default the markup is **static**: the state named by `initialState`, a capsule that is not a control, and a visible note that the switch needs JavaScript. This is what to send from a server.
  - `interactive: true` writes the radio group and the live region instead; use it only for markup that `mountWithWithoutToggle` produces itself.
  - `state` (`'without'` or `'with'`) overrides `initialState`; anything else throws `RangeError: state must be "without" or "with"`.
  - `headingLevel` (2 to 5, default 2) is the level of the title; the panel headline is one level lower. Another value throws `RangeError: headingLevel must be 2, 3, 4 or 5`.
  - `idPrefix` (optional) is the id of the section and the stem of the ids inside; default `wwt-<n>` from a counter. It must start with a letter and hold only letters, digits, `_` and `-` (at most 64 characters); anything else throws `TypeError`.
- **`mountWithWithoutToggle(target, input, options)`** renders the interactive version into `target` (replacing its children) and returns `{ setState(next, { animate, announce }), getState(), toggle(), update(nextInput), destroy() }`. Options: `idPrefix`, `initialState` (overrides the input's), `headingLevel`, `reducedMotion` (boolean; default follows the user's setting) and `onChange(next, previous)`, called after every change of state, also one made through `setState`. `update` takes a complete input and keeps the state on screen. `destroy` cancels running animations, removes the three listeners from `target` and empties it. Throws `TypeError: target must be a DOM element` when `target` has no `replaceChildren`.
- **`normalizeInput(input)`** validates the input and returns the model the renderer uses (defaults filled in, texts trimmed, not escaped).
- `render` and `mount` are aliases of the two functions above.
- Pure helpers, exported for tests and for your own figures: `formatNumber`, `withUnit`, `formatDelta`, `splitGeometry`, `dotDelays`, `washGeometry`, `nextStateForKey`, `otherState`, `valuesFor`, `lerpValues`, `figureLabels`, `easeOutCubic`, `escapeHtml`.
- Constants: `STATES`, `LIMITS` (400 characters, 4 metrics, 3 parts, 60 dots, 3 decimals), `MOTION` (timings of the value animation) and `CONCEPT` (the provenance record).

## Input

Schema: [`input.schema.json`](./input.schema.json) (JSON Schema 2020-12). The table is generated from it.

<!-- usage:begin input input.schema.json -->
| Field | Type | Required | Default | Meaning, units, formatting, behaviour when missing |
|---|---|---|---|---|
| `eyebrow` | string \| null | no | – | Small line above the title, shown in capitals. Optional. Limits: not blank. |
| `title` | string | yes | – | Heading of the component (an h2 unless the headingLevel option says otherwise). It is also the accessible name of the section. Limits: not blank. |
| `intro` | string \| null | no | – | Paragraph under the title. Optional. Limits: not blank. |
| `footnote` | string \| null | no | – | Small line under the panel, for example a source or a caveat. Optional. Limits: not blank. |
| `initialState` | "without" \| "with" \| null | no | `"with"` | The state shown first, and the only one a page without JavaScript shows. null is the same as leaving it out. |
| `labels` | object \| null | no | – | Wording of the control and of the small notes. null or left out: every default. Any member may be left out or null and keeps its default; a member that is given must be a non-blank string. |
| `labels.group` | string \| null | no | – | Name of the two-option control for assistive technology (not visible). Default "Compare". Limits: not blank. |
| `labels.without` | string \| null | no | – | Label of the first option. Default "Without". Limits: not blank. |
| `labels.with` | string \| null | no | – | Label of the second option. Default "With". Limits: not blank. |
| `labels.baseline` | string \| null | no | – | Note under each metric in the "without" state. Default "Baseline". Limits: not blank. |
| `labels.deltaSuffix` | string \| null | no | – | End of the change note in the "with" state ("+53 pts vs without"). Default "vs without". Limits: not blank. |
| `labels.noChange` | string \| null | no | – | Start of the change note when both values are equal. Default "No change". Limits: not blank. |
| `labels.dotsOpen` | string \| null | no | – | Key of the dot figure, filled dot. Default "Open". Limits: not blank. |
| `labels.dotsClosed` | string \| null | no | – | Key of the dot figure, ring. Default "Closed". Limits: not blank. |
| `labels.staticNote` | string \| null | no | – | Line under the control in static markup; "{state}" is replaced by the label of the state shown. Default "Showing: {state}. The comparison switch needs JavaScript." Limits: not blank. |
| `states` | object | yes | – | The copy of the two states. Both are required. |
| `states.without` | object | yes | – | Copy of the "without" state. |
| `states.without.headline` | string | yes | – | Headline of the panel in the "without" state (a heading one level below the title). Limits: not blank. |
| `states.without.summary` | string \| null | no | – | Paragraph under the headline. Optional. Limits: not blank. |
| `states.without.announce` | string \| null | no | – | Sentence a screen reader hears after the reader switches to this state (interactive mode only). Default: the "without" label followed by a full stop. Keep it short. Limits: not blank. |
| `states.with` | object | yes | – | Copy of the "with" state. |
| `states.with.headline` | string | yes | – | Headline of the panel in the "with" state (a heading one level below the title). Limits: not blank. |
| `states.with.summary` | string \| null | no | – | Paragraph under the headline. Optional. Limits: not blank. |
| `states.with.announce` | string \| null | no | – | Sentence a screen reader hears after the reader switches to this state (interactive mode only). Default: the "with" label followed by a full stop. Keep it short. Limits: not blank. |
| `metrics` | array of object \| null | no | – | Up to four stat tiles; none when missing, null or empty. Two columns from 420 px component width. Limits: at most 4 items. |
| `metrics[].id` | string | yes | – | Key of the tile, unique among the metrics: a lower-case letter, then lower-case letters, digits or "-", at most 32 characters. Written to the data-metric attribute. Limits: pattern `^[a-z][a-z0-9-]{0,31}$`. |
| `metrics[].label` | string | yes | – | Name of the metric. Limits: not blank. |
| `metrics[].unit` | string \| null | no | – | Unit after the value. "%" is set tight against the number, anything else after a space. Optional; an empty string throws. Limits: not blank. |
| `metrics[].deltaUnit` | string \| null | no | – | Unit of the change note. Default: "pts" when the unit is "%", otherwise the unit. Limits: not blank. |
| `metrics[].decimals` | integer \| null | no | `0` | Decimals of the value and of the change. Numbers are grouped the en-US way (1,234.5). Limits: ≥ 0, ≤ 3. |
| `metrics[].without` | number | yes | – | Value in the "without" state. Limits: ≥ 0. |
| `metrics[].with` | number | yes | – | Value in the "with" state. The change note is with minus without: "+" or "−" and the amount, or the noChange text when they are equal after rounding. Limits: ≥ 0. |
| `split` | object \| null | no | – | Optional figure: one horizontal bar split into two or three parts, with a legend that carries the values. The bar is scaled to the larger of the two totals, so the state with the smaller total leaves the end of the bar empty. |
| `split.label` | string | yes | – | Caption of the figure. Limits: not blank. |
| `split.unit` | string \| null | no | – | Unit after each legend value. Limits: not blank. |
| `split.decimals` | integer \| null | no | `0` | Decimals of the legend values. Limits: ≥ 0, ≤ 3. |
| `split.parts` | array of object | yes | – | The parts, in drawing order; the colours follow the position (amber, indigo, teal). Limits: at least 2 items, at most 3 items. |
| `split.parts[].id` | string | yes | – | Key of the part, unique among the parts; same rule as a metric id. Limits: pattern `^[a-z][a-z0-9-]{0,31}$`. |
| `split.parts[].label` | string | yes | – | Name of the part in the legend. Limits: not blank. |
| `split.parts[].without` | number | yes | – | Size of the part in the "without" state. Limits: ≥ 0. |
| `split.parts[].with` | number | yes | – | Size of the part in the "with" state. At least one state needs a total above 0. Limits: ≥ 0. |
| `dots` | object \| null | no | – | Optional figure: a row of dots, as many as the larger of the two counts. Open items are filled dots, the rest rings. |
| `dots.label` | string | yes | – | Caption of the figure. Limits: not blank. |
| `dots.without` | integer | yes | – | Open items in the "without" state. Limits: ≥ 0, ≤ 60. |
| `dots.with` | integer | yes | – | Open items in the "with" state. Limits: ≥ 0, ≤ 60. |
<!-- usage:end input -->

### What throws

<!-- usage:begin throws input.schema.json -->
| Input | Why | Error | Message |
|---|---|---|---|
| `the input` = `null` | input is not an object | `TypeError` | `input must be an object` |
| `title` missing | missing, not a string, empty or blank | `TypeError` | `title must be a non-empty string` |
| `title` = `"xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx…` | any text longer than 400 characters | `RangeError` | `title is longer than 400 characters` |
| `eyebrow` = `""` | an optional text that is given but empty (leave it out or pass null) | `TypeError` | `eyebrow must be a non-empty string` |
| `initialState` = `"on"` | not one of the two state names | `RangeError` | `initialState must be "without" or "with"` |
| `labels` = `"With"` | not an object (also an array) | `TypeError` | `labels must be an object` |
| `labels.with` = `5` | a label that is given but is not a non-blank string | `TypeError` | `labels.with must be a non-empty string` |
| `states` missing | states missing | `TypeError` | `states.without is required` |
| `states.without` missing | a state missing or not an object | `TypeError` | `states.without is required` |
| `states.with` missing | a state missing or not an object | `TypeError` | `states.with is required` |
| `states.without.headline` missing | missing or blank | `TypeError` | `states.without.headline must be a non-empty string` |
| `states.with.headline` missing | missing or blank | `TypeError` | `states.with.headline must be a non-empty string` |
| `metrics` = `[{"id": "m1", "label": "Metric", "without": 1, "with": 2}…` | more than four metrics, or not an array | `RangeError` | `metrics must be an array of at most 4` |
| `metrics[0].id` missing | missing, or not a lower-case key (also a row that is null) | `TypeError` | `metrics[0].id must match /^[a-z][a-z0-9-]{0,31}$/` |
| `metrics[1].id` = `"on-time"` | the same id twice (a rule JSON Schema cannot express) | `RangeError` | `metrics[1].id "on-time" is not unique` |
| `metrics[0].label` missing | missing or blank | `TypeError` | `metrics[0].label must be a non-empty string` |
| `metrics[0].without` missing | missing, not a number, not finite or negative | `TypeError` | `metrics[0].without must be a finite number >= 0` |
| `metrics[0].with` missing | missing, not a number, not finite or negative | `TypeError` | `metrics[0].with must be a finite number >= 0` |
| `metrics[0].with` = `-1` | a negative value | `TypeError` | `metrics[0].with must be a finite number >= 0` |
| `metrics[0].decimals` = `4` | not an integer from 0 to 3 | `RangeError` | `metrics[0].decimals must be an integer from 0 to 3` |
| `split.label` missing | missing or blank | `TypeError` | `split.label must be a non-empty string` |
| `split.parts` missing | missing, not an array, fewer than two or more than three parts | `RangeError` | `split.parts must have 2 to 3 parts` |
| `split.parts[0].id` missing | missing or not a lower-case key | `TypeError` | `split.parts[0].id must match /^[a-z][a-z0-9-]{0,31}$/` |
| `split.parts[0].label` missing | missing or blank | `TypeError` | `split.parts[0].label must be a non-empty string` |
| `split.parts[0].without` missing | missing, not a number or negative | `TypeError` | `split.parts[0].without must be a finite number >= 0` |
| `split.parts[0].with` missing | missing, not a number or negative | `TypeError` | `split.parts[0].with must be a finite number >= 0` |
| `split.parts` = `[{"id": "a", "label": "A", "without": 0, "with": 0}, {"id…` | both totals are 0 (a rule JSON Schema cannot express) | `RangeError` | `split needs a positive total in at least one state` |
| `dots.label` missing | missing or blank | `TypeError` | `dots.label must be a non-empty string` |
| `dots.without` missing | missing, not an integer, negative or above 60 | `RangeError` | `dots.without must be an integer from 0 to 60` |
| `dots.with` missing | missing, not an integer, negative or above 60 | `RangeError` | `dots.with must be an integer from 0 to 60` |
| `dots.with` = `61` | more than 60 dots | `RangeError` | `dots.with must be an integer from 0 to 60` |
<!-- usage:end throws -->

Validation stops at the first fault and names its path.

### What is accepted silently

<!-- usage:begin fallbacks input.schema.json -->
| Input | Result (no error) |
|---|---|
| `initialState` missing | The "with" state is shown first. |
| `initialState` = `null` | null is the same as leaving it out. |
| `initialState` = `"without"` | The "without" state is shown first; each metric carries the baseline note. |
| `labels` missing | Default wording: "Without", "With", "Baseline", "vs without" and the default static note. |
| `labels` = `null` | null is the same as leaving it out. |
| `metrics` missing | No stat tiles. |
| `metrics` = `null` | null is the same as leaving it out. |
| `dots` missing | No dot figure; the bar figure stays. |
| `split` = `null` | null is the same as leaving the figure out. |
| `metrics[0].with` = `64` | Equal values: the change note reads "No change" and the suffix. |
| `metrics[1].unit` missing | No unit: the number alone, and the change note without a unit. |
| `footnote` missing | No line under the panel. |
<!-- usage:end fallbacks -->

Not validated: whether the numbers of the two states belong together.

## Hard-wired copy

Every visible sentence comes from the input. Fixed are the defaults below and the signs and patterns around your numbers.

<!-- usage:begin hard-wired -->
- `Compare, Without, With, Baseline, vs without, No change, Open, Closed (defaults of labels; each can be replaced)`
- `Showing: <state>. The comparison switch needs JavaScript. (default static note; can be replaced)`
- `+ / − before a change, pts as the change unit of a % metric`
- `<count> / <total> (dot figure), <caption>: <count> of <total> and <caption>: <part> <value>, … (accessible names of the figures)`
<!-- usage:end hard-wired -->

Numbers are grouped the en-US way (`1,234.5`) whatever the page language.

## Theming

Every property is **declared on `.wwt` itself**: a value set on `:root` or a wrapper is ignored (measured). Override them with a rule on `.wwt`, or on a more specific selector that matches the section.

<!-- usage:begin css-vars -->
| Property | Default | Declared on | Effect |
|---|---|---|---|
| `--wwt-ink` | `#171a23` | `.wwt` | Title, headlines, metric values, figure captions, legend values. |
| `--wwt-ink-2` | `#454b59` | `.wwt` | Intro, summaries, metric labels and units, legend names, the unselected option label. |
| `--wwt-ink-3` | `#5a606e` | `.wwt` | Eyebrow, change notes, static note, footnote, the "/ total" of the dot count. |
| `--wwt-line` | `#d3d7df` | `.wwt` | Hairline around the control capsule and the cards. |
| `--wwt-card` | `#ffffff` | `.wwt` | Background of the control capsule, the metric tiles and the figure cards; also the gaps between bar parts. |
| `--wwt-panel-without` | `#f3f1ec` | `.wwt` | Panel surface in the "without" state. |
| `--wwt-panel-with` | `#e8ecfb` | `.wwt` | Panel surface in the "with" state. |
| `--wwt-glow` | `#dfe4ff` | `.wwt` | Lighter centre of the "with" surface, where the spreading circle started. |
| `--wwt-thumb-without` | `#3a3e4c` | `.wwt` | Sliding thumb under the "without" label. |
| `--wwt-thumb-with` | `#4338ca` | `.wwt` | Sliding thumb under the "with" label. |
| `--wwt-on-thumb` | `#ffffff` | `.wwt` | Label text on the thumb. Keep 4.5:1 against both thumb colours. |
| `--wwt-focus` | `#4338ca` | `.wwt` | Focus ring of the control. |
| `--wwt-series-1` | `#c27c0e` | `.wwt` | First part of the split bar and its legend swatch. |
| `--wwt-series-2` | `#4f46e5` | `.wwt` | Second part of the split bar. |
| `--wwt-series-3` | `#0d9488` | `.wwt` | Third part of the split bar. |
| `--wwt-track-empty` | `#eceef3` | `.wwt` | Unfilled end of the split bar. |
| `--wwt-dot` | `#4b5160` | `.wwt` | Open (filled) dots. |
| `--wwt-dot-closed` | `#8a909c` | `.wwt` | Outline of closed dots. |
| `--wwt-ease-out` | `cubic-bezier(0.16, 0.84, 0.3, 1)` | `.wwt` | Easing of the surface and copy transitions. |
| `--wwt-ease-spring` | `cubic-bezier(0.3, 1.3, 0.5, 1)` | `.wwt` | Easing of the thumb and of the dots. |
| `--wwt-dur-reveal` | `720ms` | `.wwt` | Time the "with" surface takes to spread. |
| `--wwt-dur-reveal-without` | `520ms` | `.wwt` | Time the "without" surface takes to spread. |
| `--wwt-dur-thumb` | `380ms` | `.wwt` | Time the thumb takes to slide. |
| `--wwt-wash-r` | `0px` | `.wwt .wwt-wash`; also `var(--wwt-r, 3000px)` on `.wwt[data-state='without'] .wwt-wash[data-for='without'], .wwt[data-state='with'] .wwt-wash[data-for='with']` | Internal: current radius of a surface circle. Do not override. |
| `--wwt-wash-t` | `0s linear var(--wwt-dur-reveal)` | `.wwt .wwt-wash`; also `var(--wwt-dur-reveal) var(--wwt-ease-out)` on `.wwt[data-state='without'] .wwt-wash[data-for='without'], .wwt[data-state='with'] .wwt-wash[data-for='with']`, `var(--wwt-dur-reveal-without) var(--wwt-ease-out)` on `.wwt[data-state='without'] .wwt-wash[data-for='without']` | Internal: transition of a surface circle. Do not override. |
| `--wwt-ox` | `75%` (`var()` fallback) | not declared: set it on the root element or any ancestor | Internal: x of the circle origin, set by the script from the chosen option. |
| `--wwt-oy` | `0px` (`var()` fallback) | not declared: set it on the root element or any ancestor | Internal: y of the circle origin, set by the script. |
| `--wwt-gx` | `75%` (`var()` fallback) | not declared: set it on the root element or any ancestor | Internal: x of the glow centre, set by the script. |
| `--wwt-gy` | `0px` (`var()` fallback) | not declared: set it on the root element or any ancestor | Internal: y of the glow centre, set by the script. |
| `--wwt-r` | `3000px` (`var()` fallback) | not declared: set it on the root element or any ancestor | Internal: radius that covers the panel, set by the script. |
| `--wwt-fade` | `opacity 180ms ease, transform 240ms ease, visibility 0s linear 240ms` | `.wwt .wwt-variant`; also `opacity 280ms ease 120ms, transform 420ms var(--wwt-ease-out) 120ms, visibility 0s linear 0s` on `.wwt[data-state='without'] .wwt-variant[data-for='without'], .wwt[data-state='with'] .wwt-variant[data-for='with']` | Internal: transition of the copy variants. Do not override. |
<!-- usage:end css-vars -->

The component resets inherited text styles, so a colour or font set on the page does not reach it (measured for colour). The three series colours were chosen to stay apart for colour-blind readers (NOTES.md); if you replace them, check your own. There is no dark variant: build one by overriding the surface and ink properties together.

## Sizing and responsive behaviour

- The section is as wide as its host and as tall as its content. `.wwt` is a size container: the layout follows the width of the component, not of the viewport.
- From 760 px component width the story (copy and metrics) and the figures sit side by side; below, they stack. From 420 px two metrics share a row; below, one per row.
- Title and headline scale with the component width between fixed limits (22 to 34 px and 19 to 26 px).
- Both states' copy lies in the same grid cell, so the panel has the height of the taller one and does not jump when the state flips.
- The example page shows no horizontal overflow at 1440 and 390 px (measured); the library's own evidence adds 1024, 768 and 320 px and a long-label case (`docs/evidence/concepts/with-without-toggle/`).

## Interaction and accessibility

What you can rely on (after `mountWithWithoutToggle`):
- The control is a native radio group in a `<fieldset>`: Tab reaches the chosen option, the arrow keys and Space change it, and each visible label is the name of its option. Added keys: Enter flips to the other state, Home selects "without", End "with".
- After a change a hidden status line speaks the `announce` sentence of the new state, 300 ms after the last change.
- The animated numbers are hidden from assistive technology; each has a hidden twin with the final value, and the two figures are images with names that state the final values. The hidden state's copy is `aria-hidden`.
- The dot figure tells open from closed by filled dot and ring, not by colour.
- `prefers-reduced-motion: reduce` (or `reducedMotion: true`) swaps the states at once. `forced-colors: active` uses system colours and underlines the chosen label.

Known gaps:
- Static markup has no control at all; the note says so.
- The split bar's parts are told apart by colour and position; their values are in the legend.
- Not run: screen readers, Firefox, Safari, a real Windows contrast theme.

## Server-side and string rendering

`renderWithWithoutToggle` and `normalizeInput` need no DOM. Send the static render from the server and call `mountWithWithoutToggle` on the same host in the browser: it replaces the static markup (it does not attach to it), so pass the same `idPrefix` and `headingLevel`. For a comparison without JavaScript, render twice with `state: 'without'` and `state: 'with'` and different `idPrefix` values. Every caller string is escaped; ids are checked.

## Limits and deviations worth knowing

- The change note is always "with minus without" and has no notion of good or bad: a longer wait and a shorter wait both print in the same neutral colour.
- The split bar is scaled to the larger total; the legend, not the bar, carries the values.
- `update` keeps the state but redraws at once, without animation.
- The idea was observed on a public website; nothing was copied from it (NOTES.md).
- Defects found while writing this file are listed in [`docs/handoff/usage-docs.md`](../../../docs/handoff/usage-docs.md).

## Links

[NOTES.md](./NOTES.md) · [demo.html](./demo.html) · [fixtures.mjs](./fixtures.mjs) · [input.schema.json](./input.schema.json) · [usage-example.html](./usage-example.html) · evidence: [`docs/evidence/concepts/with-without-toggle/`](../../../docs/evidence/concepts/with-without-toggle/), [`docs/evidence/usage-docs/report.json`](../../../docs/evidence/usage-docs/report.json) · tests: [`components/tests/usage-docs.test.mjs`](../../tests/usage-docs.test.mjs), [`components/tests/concept-with-without-toggle.test.mjs`](../../tests/concept-with-without-toggle.test.mjs)

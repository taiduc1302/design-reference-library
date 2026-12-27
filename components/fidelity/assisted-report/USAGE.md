# Assisted report — how to use it

One long page that presents a year of figures and can talk the reader through it: hero with KPI tiles, growth and margin, segments, regions, cash flow, a table, receivables and an outlook, with its charts drawn as SVG and a guided briefing that scrolls from chart to chart with captions. It ports Gus Bavia's Assisted Report; provenance, deviations and what was measured against the source are in [SOURCE.md](./SOURCE.md).

## When to use it, when not

Use it when you publish the results of a period once, as a page people read from top to bottom, and have about this set of figures: revenue over time, a margin, two to four business areas, three regions, a cash waterfall and receivables by age.

Do not use it when
- readers need to filter, compare or look things up: it is a linear report without any control over the data. Use the dashboard kit in `components/kit/`;
- a section does not apply to you: every section is drawn and its texts and figures are required. There is no switch to leave one out;
- you want a part of a page: it takes the whole window, with a fixed bar, a fixed round button and page-level scrolling. One report per page;
- your figures need another number format: a decimal point, one decimal for billions and no thousands separator are fixed. Another currency, other unit letters and other words are possible with `labels` (see [Hard-wired copy](#hard-wired-copy)). For single charts in this look, the chart kit has the style `assisted` ([`components/kit/charts/README.md`](../../kit/charts/README.md)).

## Files to load

| File | Why |
|---|---|
| `components/fidelity/fonts/fonts.css` | Instrument Sans (vendored, OFL). Without it the page falls back to Inter or `system-ui`. |
| `components/fidelity/assisted-report/assisted-report.css` | The page. Scoped under `.ar-root`. |
| `components/fidelity/assisted-report/assisted-report.mjs` | ES module; imports `charts.mjs`, `motion.mjs`, `voice.mjs`, `tour.mjs`, `labels.mjs`, `shaders.mjs` and `paper-warp.mjs` of the same folder. |

Keep [`LICENSE-assisted-report.txt`](./LICENSE-assisted-report.txt) with the copy. The export command copies the files, the font and the notices:

```
python scripts/export_component.py --id assisted-report --out <folder>
```

The page below is [`usage-example.html`](./usage-example.html): a fictional ferry company with three tiles, three services, eight quarters, three years and a briefing of four chapters. The author's own report ([`demo.html`](./demo.html)) is about three times as long.

<!-- usage:begin example usage-example.html -->
```html
<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Assisted Report - usage example (fictional data)</title>
<link rel="stylesheet" href="../fonts/fonts.css">
<link rel="stylesheet" href="./assisted-report.css">
<style>
  html, body { margin: 0; background: #030303; } /* the page is as wide as the window; put it in no narrower box */
</style>
</head>
<body>
<main id="report"></main>
<script type="module">
import { mountAssistedReport } from './assisted-report.mjs';

// Fictional report. Money is printed as $...B (receivables as $...M), so give billions and millions.
const input = {
  fin: {
    // Figures for the tiles, under names of your own; copy.kpis picks them.
    kpi: {
      revenue: { value: 8.4, prefix: '$', suffix: 'B', delta: '+9.1% on FY25' },
      ebitda: { value: 2.1, prefix: '$', suffix: 'B', delta: '25.0% margin' },
      onTime: { value: 96.4, suffix: '%', delta: '+1.1 points' },
    },
    revenueMonthly: [0.54, 0.55, 0.61, 0.67, 0.73, 0.80, 0.88, 0.87, 0.75, 0.70, 0.66, 0.64],
    ebitdaMonthly: [0.09, 0.10, 0.14, 0.17, 0.20, 0.23, 0.28, 0.27, 0.20, 0.16, 0.14, 0.12],
    quarters: ['Q1 25', 'Q2 25', 'Q3 25', 'Q4 25', 'Q1 26', 'Q2 26', 'Q3 26', 'Q4 26'],
    revenueByQuarter: [1.6, 2.0, 2.3, 1.8, 1.7, 2.2, 2.5, 2.0],
    years: ['FY24', 'FY25', 'FY26'],
    marginByYear: [22.2, 23.4, 25.0],
    segments: [
      { name: 'Passengers', revenue: 3.9, growth: 10.2, margin: 27.5 },
      { name: 'Vehicle decks', revenue: 2.7, growth: 6.4, margin: 26.0 },
      { name: 'Freight', revenue: 1.8, growth: 10.9, margin: 18.1 },
    ],
    regions: [{ name: 'Inner Sound', share: 48 }, { name: 'Outer Isles', share: 33 }, { name: 'Skerry Coast', share: 19 }],
    // 'total' starts or closes a running sum; every other step is added by its sign.
    waterfall: [
      { name: 'Revenue', value: 8.4, type: 'total' },
      { name: 'Crews', value: -2.9 },
      { name: 'Fuel and ports', value: -3.4 },
      { name: 'Adj. EBITDA', value: 2.1, type: 'total' },
      { name: 'New ships', value: -1.6 },
      { name: 'Free cash flow', value: 0.5, type: 'total' },
    ],
    aging: {
      buckets: ['Current', '1-30 days', '31-60 days', '61-90 days', '90+ days'],
      bands: ['> $1M', '$100K - $1M', '< $100K'],
      values: [[210, 38, 9, 3, 2], [95, 27, 8, 4, 3], [31, 12, 5, 2, 1]],
    },
  },
  copy: {
    title: 'Harbourline Ferry Network · FY2026 results',
    nav: { wordmark: 'HARBOURLINE', badge: 'FY2026', links: [['growth', 'Growth'], ['regions', 'Routes'], ['cashflow', 'Cash']] },
    hero: {
      eyebrow: 'FY2026 results', display: 'On time.',
      lead: ['Revenue of ', { strong: '$8.4B' }, ', up 9.1% on the year, and 96 of 100 departures on time.'],
      cta: 'See the results', voiceIdle: 'Guided briefing', voiceLive: 'Stop the briefing',
      tag: 'Harbourline Ferry Network', scrollCue: 'Scroll',
      cube: [ // one to four faces
        { label: 'Revenue', value: '$8.4B', note: '+9.1% on FY25' },
        { label: 'Adj. EBITDA', value: '$2.1B', note: '25.0% margin' },
        { label: 'On time', value: '96.4%', note: '+1.1 points' },
      ],
    },
    kpis: [
      { key: 'revenue', label: 'Revenue', chart: 'spark-revenue' },
      { key: 'ebitda', label: 'Adj. EBITDA', chart: 'spark-ebitda' },
      { key: 'onTime', label: 'On-time departures' }, // no sparkline
    ],
    growth: {
      divider: 'Growth', eyebrow: '01 · Revenue', headline: 'Every quarter beat the one a year before.',
      body: ['Summer carried the year: ', { hl: '$2.5B in the third quarter' }, ', the best the network has had.'],
      chart: { title: 'Quarterly revenue', unit: 'USD billions · FY25 and FY26' },
    },
    margin: {
      eyebrow: 'Margin', headline: '2.8 points in two years.',
      body: ['Longer ships and fuller decks took the margin ', { hl: 'from 22.2% to 25.0%' }, '.'],
      chart: { title: 'Adj. EBITDA margin', unit: 'Percent of revenue' },
    },
    segments: {
      divider: 'Services', eyebrow: '02 · Services', headline: 'Three services, one timetable.',
      body: ['Passengers bring in $3.9B and keep ', { hl: 'the best margin at 27.5%' }, '; freight grew fastest.'],
      chart: { title: 'FY26 revenue by service', unit: 'USD billions' },
    },
    regions: {
      eyebrow: '03 · Routes', headline: 'Almost half of revenue comes from the Inner Sound.',
      body: ['The Outer Isles follow with ', { hl: '33% of revenue' }, '; the Skerry Coast, opened in FY24, brings 19%.'],
      chart: { title: 'Revenue by region', unit: 'Share of FY26 revenue' },
    },
    cashflow: {
      eyebrow: '04 · Cash', headline: 'From fares to free cash.',
      body: ['$8.4B of revenue leaves ', { hl: '$0.5B of free cash flow' }, ' after $1.6B for new ships.'],
      chart: { title: 'FY26 financial waterfall', unit: 'USD billions' },
    },
    summary: {
      eyebrow: '05 · Three years', headline: 'The network in numbers.',
      head: ['USD billions', 'FY24', 'FY25', 'FY26', '2-year change'],
      rows: [
        ['Revenue', '7.2', '7.7', '8.4', '+16.7%'],
        ['Adj. EBITDA', '1.6', '1.8', '2.1', '+31.3%'],
        ['On-time departures', '94.1%', '95.3%', '96.4%', '+2.3 points'],
      ],
    },
    aging: {
      eyebrow: '06 · Receivables', headline: 'Customers pay on time.',
      body: ['$450M is owed to the network. ', { hl: '92% is current or less than 30 days late' }, '.'],
      chart: { title: 'Receivables by invoice size and days overdue', unit: 'USD millions' },
    },
    closing: {
      orbit: [ // one to six faces
        { label: 'Revenue', value: '$8.4B', note: '+9.1% on FY25' },
        { label: 'New ships', value: '−$1.6B', note: 'two hulls', tone: 'neg' },
        { label: 'Adj. EBITDA', value: '$2.1B', note: '25.0% margin' },
        { label: 'Free cash flow', value: '$0.5B', note: 'after new ships' },
      ],
      eyebrow: 'FY2027 outlook', headline: 'Two more ships in March.',
      body: ['Guidance for FY27: revenue of $8.9B to $9.1B and a margin of 25% or better.'],
      cta: 'Back to the top',
    },
    footer: ['Harbourline Ferry Network · FY2026 results', 'Fictional company. All figures invented.'],
  },
  briefing: {
    // Durations and sentence times in seconds: from your own recording, or a reading time of about 2.5 words a second.
    chapters: [
      {
        title: 'Overview', target: 'top', duration: 6.8, detailDuration: 8.6,
        text: 'This is the year of the Harbourline network. Revenue reached eight point four billion, up nine percent.',
        cues: [{ text: 'This is the year of the Harbourline network.', t0: 0, t1: 3 }, { text: 'Revenue reached eight point four billion, up nine percent.', t0: 3, t1: 6.6 }],
        detail: 'A quarter of revenue stayed as EBITDA. Ninety-six of a hundred ships left on time, one more than the year before.',
        detailCues: [{ text: 'A quarter of revenue stayed as EBITDA.', t0: 0, t1: 2.8 }, { text: 'Ninety-six of a hundred ships left on time, one more than the year before.', t0: 2.8, t1: 8.4 }],
      },
      {
        title: 'Growth', target: 'chart-revenue', duration: 5.4, detailDuration: 6.4,
        text: 'Every quarter beat the same quarter of the year before. Summer was the peak.',
        cues: [{ text: 'Every quarter beat the same quarter of the year before.', t0: 0, t1: 3.8 }, { text: 'Summer was the peak.', t0: 3.8, t1: 5.2 }],
        detail: 'The third quarter brought two and a half billion. The first is still the quietest, at one point seven.',
        detailCues: [{ text: 'The third quarter brought two and a half billion.', t0: 0, t1: 3 }, { text: 'The first is still the quietest, at one point seven.', t0: 3, t1: 6.2 }],
      },
      {
        title: 'Routes', target: 'chart-regions', duration: 4.6, detailDuration: 5.2,
        text: 'The Inner Sound brings in almost half of all revenue.',
        cues: [{ text: 'The Inner Sound brings in almost half of all revenue.', t0: 0, t1: 4.4 }],
        detail: 'The Outer Isles follow with a third, and the Skerry Coast with nineteen percent.',
        detailCues: [{ text: 'The Outer Isles follow with a third, and the Skerry Coast with nineteen percent.', t0: 0, t1: 5 }],
      },
      {
        title: 'Outlook', target: 'closing', duration: 5, detailDuration: 5.8,
        text: 'Two more ships join in March. That is the briefing. Thank you.',
        cues: [{ text: 'Two more ships join in March.', t0: 0, t1: 2.6 }, { text: 'That is the briefing. Thank you.', t0: 2.6, t1: 4.8 }],
        detail: 'We expect revenue of about nine billion, and a margin of twenty-five percent or better.',
        detailCues: [{ text: 'We expect revenue of about nine billion, and a margin of twenty-five percent or better.', t0: 0, t1: 5.6 }],
      },
    ],
    menuTitle: 'What would you like to hear?',
    lines: {
      greeting: { text: 'Good morning. The full briefing, or one section?', duration: 3.4, cues: [{ text: 'Good morning.', t0: 0, t1: 1 }, { text: 'The full briefing, or one section?', t0: 1, t1: 3.2 }] },
      anything: { text: 'Anything else?', duration: 1.2, cues: [{ text: 'Anything else?', t0: 0, t1: 1 }] },
    },
  },
};

document.title = input.copy.title;
const view = mountAssistedReport(document.querySelector('#report'), input, {
  storageKey: 'harbourline-captions', // where the reader's captions on/off choice is kept
  fitLabels: true, // keeps long names inside the charts on a phone
});
// view.engine.start() opens the briefing menu, view.engine.stop() ends the briefing; view.destroy() removes the page.
</script>
</body>
</html>
```
<!-- usage:end example -->

<!-- usage:begin renders input.schema.json -->
Text the second example prints (asserted by the test): `On time.`, `$8.4B`, `96.4%`, `On-time departures`, `Vehicle decks`, `+10.9% YoY`, `18.1% margin`, `2-year change`, `+2.3 points`, `Quarterly revenue, USD billions, Q1 25 $1.6B to Q4 26 $2.0B`, `FY26 revenue by segment: Passengers $3.9B, Vehicle decks $2.7B, Freight $1.8B`, `Revenue by region, share of FY26 revenue: Inner Sound 48%, Outer Isles 33%, Skerry Coast 19%`, `Two more ships join in March. That is the briefing. Thank you.`.
<!-- usage:end renders -->

The same input is `examples[1]` of [`input.schema.json`](./input.schema.json); `examples[0]` is the smallest report the page accepts. The author's report (`REPORT` of [`fixtures.mjs`](./fixtures.mjs)) is checked against the schema by the test without being copied into it.

## API

<!-- usage:begin api -->
| Export | Signature | `length` | Source comment |
|---|---|---|---|
| `LABELS` | constant (object) | – | Re-export. |
| `SOURCE` | constant (object) | – |  |
| `HERO_SHADER` | constant (object) | – |  |
| `TARGET_IDS` | constant (array) | – |  |
| `escapeHtml` | `escapeHtml(s)` | 1 |  |
| `validateReport` | `validateReport(report)` | 1 | Check every member the page reads and return the report. |
| `renderAssistedReport` | `renderAssistedReport(report, options = {})` | 1 | The whole page as an escaped HTML string; needs no DOM. |
| `mountAssistedReport` | `mountAssistedReport(host, report, options = {})` | 2 | Mount the live page into `host`. |
<!-- usage:end api -->

- **`mountAssistedReport(host, report, options)`** draws the page into `host` (replacing its content), starts the motion, the charts and the briefing controls and returns a handle. Options:
  - `idPrefix` (`'ar'`): stem of the ids. Starts with a letter, then letters, digits, `-` or `_`, at most 41 characters.
  - `fitLabels` (`false`): keeps the charts readable on a phone: the donut shrinks until its names fit, the column labels of the heatmap wrap and the waterfall bars get thinner. Off, they collide or run off the page at 390 px, as in the source.
  - `shaders` (`true`): the moving green light behind the title (WebGL2; a still gradient where that is missing).
  - `paperWarp` (`true`): the moving background of the light half (WebGL2; nothing where that is missing).
  - `reducedMotion` (default: what the reader's system asks for): `true` or `false` decides the motion made by script. See [Interaction and accessibility](#interaction-and-accessibility) for what it does not reach.
  - `repairSource` (`false`): repairs three flaws of the author's page, which the page keeps without it. The dot and the ring that replace the pointer stay away until the pointer moves, and always under reduced motion. The title, the section headlines and the closing headline show whole letters: tails (g, j, p, q, y), accents, and what reaches past the side of a word, such as the hook of a j. A large section word that is wider than its column is set smaller until it fits on one line. Nothing else moves by more than 0.1 px, measured at 1440 and 390 px; the gradient of the title and of the closing headline differs by at most 5 of 255 levels. Anything but `true` or `false` is refused.
  - `labels`: an object with your own currency sign, unit letters, fixed words, text alternatives and speech language, for a report in another currency or language. A name you leave out keeps its text. All names and what they do not reach: [Hard-wired copy](#hard-wired-copy).
  - `storageKey` (`'assisted-report-cc'`): `localStorage` key of the captions on/off choice. Storage that is blocked is ignored.

  The handle has `root`, `engine` (the briefing, below), `freezeShaders(seconds)` for screenshots, and `destroy()`, which ends the briefing, removes the window listeners and empties `host`. To show other data, call `destroy()` and mount again. `voice`, `charts` and `motion` are the parts used by this library's own checks. Throws `TypeError: assisted-report: host must be a DOM element` and everything listed under [What throws](#what-throws).
- **`renderAssistedReport(report, { idPrefix, labels, repairSource })`** returns the page as a string, with every text, the table, the final figures and the transcript, but with empty chart boxes: see [Server-side and string rendering](#server-side-and-string-rendering).
- **`validateReport(report)`** checks a report and returns it. Both functions above call it first; it does not look at options; use it in a build step to find a mistake before a reader does.
- `LABELS` holds the default texts of `labels`. `TARGET_IDS` lists what a chapter can point at. `escapeHtml`, `HERO_SHADER` and `SOURCE` are exported for tests.

### The guided briefing

The green-lit button in the hero and the round button at the lower right open a menu with "Full briefing" and one button per chapter. A full briefing plays the chapters in order: the page glides to the `target` of each, the caption shows its sentences, the ring round the button fills, and 1.05 s after the end the next one starts. A single chapter plays its longer `detail` text, then the menu opens again.

**It is silent.** The narration of the source is not part of this library. A clock runs for the `duration` you give and shows each sentence between its `t0` and `t1`. Take the times from your own recording or from a reading time of about 2.5 words a second; the page never estimates them, and it has no input for an audio file.

Two switches in the menu are off until the reader turns them on, and appear only where the browser supports them:
- *Read aloud with the browser voice* speaks the same texts with `speechSynthesis`; a chapter then waits until the voice has finished.
- *Answer by voice* listens with the browser's speech recognition while the menu is open (some browsers send the sound to a server). It understands a chapter's title, "full briefing", and the English words of the source for the part a chapter shows ("cash", "margin", "outlook").

Both use the language `labels.lang` (`en-US`). In a language other than English a spoken answer is matched with the chapter titles and `labels.full` only. A chapter title that contains the text of `labels.full` ("Annual report" and "Report") starts its chapter when the whole title is said.

From code: `engine.start()` opens the menu, `engine.pick('full')` or `engine.pick('2')` (the third chapter) chooses in it, `engine.togglePause()`, `engine.stop()`; `engine.state` is `idle`, `menu`, `live` or `paused`, `engine.index` the chapter. Nothing starts by itself when the page loads.

## Input

Schema: [`input.schema.json`](./input.schema.json) (JSON Schema 2020-12). The table is generated from it. Three parts: `fin` holds the numbers, `copy` every text, `briefing` the tour. Texts that quote a figure ("$8.4B") are yours to keep in step with the numbers: nothing is computed from `fin` into `copy`.

<!-- usage:begin input input.schema.json -->
| Field | Type | Required | Default | Meaning, units, formatting, behaviour when missing |
|---|---|---|---|---|
| `fin` | object | yes | – | The numbers. Members of the author's data.js that the page never reads (company, fiscalYear, months and the four other series by year) may stay; they are ignored. |
| `fin.kpi` | object | yes | – | The figures of the tiles, by name. `copy.kpis` says which are shown, in which order and under which label. An entry no tile names is checked but not shown. Limits: at least 1 members. |
| `fin.kpi.<key>` | object | no | – | One figure. The name is yours; the author uses revenue, ebitda, freeCashFlow and eps. |
| `fin.kpi.<key>.value` | number | yes | – | The figure. Counts up from zero when the tile comes into view. |
| `fin.kpi.<key>.prefix` | string \| null | no | `""` | Printed before the figure, without a space. |
| `fin.kpi.<key>.suffix` | string \| null | no | `""` | Printed after the figure, without a space. |
| `fin.kpi.<key>.delta` | string \| null | no | `""` | Small green line under the figure. Printed as given: there is no red version for a fall. |
| `fin.kpi.<key>.decimals` | integer \| null | no | `1` | Digits after the point. Limits: ≥ 0, ≤ 20. |
| `fin.revenueMonthly` | array of number \| null | when a tile draws `spark-revenue` | – | Sparkline of a tile with `chart: "spark-revenue"`: any number of points. Limits: at least 1 items. |
| `fin.ebitdaMonthly` | array of number \| null | when a tile draws `spark-ebitda` | – | The same for `spark-ebitda`. Limits: at least 1 items. |
| `fin.fcfMonthly` | array of number \| null | when a tile draws `spark-fcf` | – | The same for `spark-fcf`. Limits: at least 1 items. |
| `fin.epsTrailing` | array of number \| null | when a tile draws `spark-eps` | – | The same for `spark-eps`. Limits: at least 1 items. |
| `fin.quarters` | array of string \| number | yes | – | Labels of the first chart, oldest first. Up to 5 are all printed, up to 10 every second one, more one in four. Limits: at least 1 items. |
| `fin.revenueByQuarter` | array of number | yes | – | One value per entry of `quarters`, in billions: printed as "$8.4B" on the last point, in the tooltip and in the text alternative. Limits: at least 1 items. |
| `fin.years` | array of string \| number | yes | – | Labels of the margin chart, oldest first. The last one is the year of the report: "FY26 revenue by segment" in the text alternatives and tooltips. Limits: at least 1 items. |
| `fin.marginByYear` | array of number | yes | – | One percentage per entry of `years`. The axis starts at 18 % when no value is lower (as in the source), otherwise at 0. Limits: at least 1 items. |
| `fin.segments` | array of object | yes | – | One card and one bar each. Cards keep this order; the bars are sorted, and the largest is green. One to four fill a row on a wide window. Limits: at least 1 items. |
| `fin.segments[].name` | string | yes | – | Name on the card and beside the bar. It does not wrap beside the bar and takes its room from it: at 390 px a name of 25 characters leaves the bars about a third of the chart. Limits: not blank. |
| `fin.segments[].revenue` | number | yes | – | In billions, printed as "$3.9B". Limits: ≥ 0. |
| `fin.segments[].growth` | number | yes | – | Change on the year before in percent, printed as "+10.2% YoY" or with a minus sign. |
| `fin.segments[].margin` | number | yes | – | Percent, printed as "27.5% margin" in green, also when it is negative. |
| `fin.regions` | array of object | yes | – | The three slices of the donut, clockwise from the top. Limits: at least 3 items, at most 3 items. |
| `fin.regions[].name` | string | yes | – | Name beside the slice; it does not wrap. At 390 px a name of more than about 6 characters runs over the edge of the page (as in the source) unless the option `fitLabels` is on. Limits: not blank. |
| `fin.regions[].share` | number | yes | – | Size of the slice, taken as a part of the sum of the three. The label (up to two decimals), the tooltip and the text alternative print this number with "%", so give percentages that add up to 100. Limits: ≥ 0. |
| `fin.waterfall` | array of object | yes | – | The bars, left to right. A bar is 36 px wide at every size: at 390 px more than 7 overlap (as in the source) unless the option `fitLabels` is on. Limits: at least 1 items. |
| `fin.waterfall[].name` | string | yes | – | Label under the bar, set at an angle. Limits: not blank. |
| `fin.waterfall[].value` | number | yes | – | In billions. A step is added to the running sum by its sign: red down, green up. A total prints this number, but its bar is as high as the running sum: give the sum. |
| `fin.waterfall[].type` | "total" \| "pos" \| "neg" \| null | no | `null` | `total`: a dark bar from zero; the first one also starts the running sum. `pos` and `neg` are accepted from the author's data and change nothing: the sign decides. |
| `fin.aging` | object | yes | – | Receivables by size and days overdue, in millions. |
| `fin.aging.buckets` | array of string \| number | yes | – | The five columns, from no risk (green) to most (red). At 390 px labels longer than about 6 characters touch each other (as in the source) unless the option `fitLabels` is on. Limits: at least 5 items, at most 5 items. |
| `fin.aging.bands` | array of string \| number | yes | – | The rows. They share a height of 420 px. Limits: at least 1 items. |
| `fin.aging.values` | array of array of number | yes | – | One row per band, five numbers each, printed as "$210M" without rounding. The colour is as deep as the number is large within its column. Limits: at least 1 items. |
| `copy` | object | yes | – | Every text of the page. Strings are escaped. |
| `copy.title` | string \| null | no | – | Not drawn: a place for the text of your `<title>` element. |
| `copy.nav` | object | yes | – | The floating bar at the top. |
| `copy.nav.wordmark` | string | yes | – | Name at the left of the bar; a green dot follows it. The bar does not wrap: at 320 px 11 characters and a badge of 6 fit. Limits: not blank. |
| `copy.nav.badge` | string | yes | – | Text in the small pill at the right. |
| `copy.nav.links` | array of array | yes | – | `[target, label]` pairs. Targets: `growth`, `margin`, `segments`, `regions`, `cashflow`, `summary`, `aging`, `transcript`, `top`, `chart-revenue`, `chart-margin`, `chart-segbars`, `chart-regions`, `chart-waterfall`, `chart-table`, `chart-aging`, `closing`. Hidden up to 720 px wide. May be empty. |
| `copy.hero` | object | yes | – | The first screen. |
| `copy.hero.eyebrow` | string | yes | – | Label above the title, printed in brackets. Limits: not blank. |
| `copy.hero.display` | string | yes | – | The title of the page (`h1`), up to 192 px high: a few short words. The turning cube covers what reaches the right third of a wide window. Limits: not blank. |
| `copy.hero.lead` | array of string \| object \| object | yes | – | The sentence under the title: plain strings, `{ hl }` and `{ strong }` pieces. Limits: at least 1 items. |
| `copy.hero.lead[].hl` | string | yes | – | Words with the marker that sweeps across them as they come into view. |
| `copy.hero.lead[].strong` | string | yes | – | Words in bold. |
| `copy.hero.cta` | string | yes | – | Text of the green button; it always scrolls to the growth section. Limits: not blank. |
| `copy.hero.voiceIdle` | string | yes | – | Text of the briefing button. Limits: not blank. |
| `copy.hero.voiceLive` | string | yes | – | Text of the same button while the briefing runs. Limits: not blank. |
| `copy.hero.tag` | string | yes | – | Small line after the buttons. May be empty. |
| `copy.hero.scrollCue` | string | yes | – | Word at the right edge, set vertically and hidden from screen readers. May be empty. |
| `copy.hero.cube` | array of object | yes | – | The turning cube beside the title. Decoration: hidden from screen readers and up to 1180 px wide, so repeat figures of the tiles. Limits: at least 1 items, at most 4 items. |
| `copy.hero.cube[].label` | string | yes | – | Small line above the figure. Limits: not blank. |
| `copy.hero.cube[].value` | string \| number | yes | – | The figure as text. Limits: not blank. |
| `copy.hero.cube[].note` | string | yes | – | Line under the figure. May be empty. |
| `copy.hero.cube[].tone` | "pos" \| "neg" \| null | no | `"pos"` | `neg` gives the face a red edge and note. |
| `copy.kpis` | array of object | yes | – | The tiles under the title. One to four fill a row; up to 900 px wide there are two in a row. Limits: at least 1 items. |
| `copy.kpis[].key` | string | yes | – | Name of the figure in `fin.kpi`. Limits: not blank. |
| `copy.kpis[].label` | string | yes | – | Label of the tile. Limits: not blank. |
| `copy.kpis[].chart` | "spark-revenue" \| "spark-ebitda" \| "spark-fcf" \| "spark-eps" \| null | no | `null` | The sparkline in the tile, hidden from screen readers. Left out: none. |
| `copy.growth` | object | yes | – | Section with the quarterly chart. |
| `copy.growth.divider` | string | yes | – | Very large word before the section, hidden from screen readers. It does not wrap: about 8 characters fit; a longer one is cut at the right edge. May be empty. |
| `copy.growth.eyebrow` | string | yes | – | Label above the headline, printed in brackets. Limits: not blank. |
| `copy.growth.headline` | string | yes | – | Heading of the section. Limits: not blank. |
| `copy.growth.body` | array of string \| object \| object | yes | – | The paragraph: plain strings, `{ hl }` and `{ strong }` pieces, joined without spaces. Limits: at least 1 items. |
| `copy.growth.body[].hl` | string | yes | – | Words with the marker that sweeps across them as they come into view. |
| `copy.growth.body[].strong` | string | yes | – | Words in bold. |
| `copy.growth.chart` | object | yes | – | Heading of the chart panel. |
| `copy.growth.chart.title` | string | yes | – | Heading of the panel and its accessible name. Limits: not blank. |
| `copy.growth.chart.unit` | string | yes | – | Small line at the right of the heading; say here what the axis counts. May be empty. |
| `copy.margin` | object | yes | – | Text and chart of the margin, inside the growth section. |
| `copy.margin.eyebrow` | string | yes | – | Label above the headline, printed in brackets. Limits: not blank. |
| `copy.margin.headline` | string | yes | – | Heading of the section. Limits: not blank. |
| `copy.margin.body` | array of string \| object \| object | yes | – | The paragraph: plain strings, `{ hl }` and `{ strong }` pieces, joined without spaces. Limits: at least 1 items. |
| `copy.margin.body[].hl` | string | yes | – | Words with the marker that sweeps across them as they come into view. |
| `copy.margin.body[].strong` | string | yes | – | Words in bold. |
| `copy.margin.chart` | object | yes | – | Heading of the chart panel. |
| `copy.margin.chart.title` | string | yes | – | Heading of the panel and its accessible name. Limits: not blank. |
| `copy.margin.chart.unit` | string | yes | – | Small line at the right of the heading; say here what the axis counts. May be empty. |
| `copy.segments` | object | yes | – | Section with the segment cards and bars; the page turns from dark to light here. |
| `copy.segments.divider` | string | yes | – | Very large word before the section, hidden from screen readers. It does not wrap: about 8 characters fit; a longer one is cut at the right edge. May be empty. |
| `copy.segments.eyebrow` | string | yes | – | Label above the headline, printed in brackets. Limits: not blank. |
| `copy.segments.headline` | string | yes | – | Heading of the section. Limits: not blank. |
| `copy.segments.body` | array of string \| object \| object | yes | – | The paragraph: plain strings, `{ hl }` and `{ strong }` pieces, joined without spaces. Limits: at least 1 items. |
| `copy.segments.body[].hl` | string | yes | – | Words with the marker that sweeps across them as they come into view. |
| `copy.segments.body[].strong` | string | yes | – | Words in bold. |
| `copy.segments.chart` | object | yes | – | Heading of the chart panel. |
| `copy.segments.chart.title` | string | yes | – | Heading of the panel and its accessible name. Limits: not blank. |
| `copy.segments.chart.unit` | string | yes | – | Small line at the right of the heading; say here what the axis counts. May be empty. |
| `copy.regions` | object | yes | – | Section with the donut. |
| `copy.regions.eyebrow` | string | yes | – | Label above the headline, printed in brackets. Limits: not blank. |
| `copy.regions.headline` | string | yes | – | Heading of the section. Limits: not blank. |
| `copy.regions.body` | array of string \| object \| object | yes | – | The paragraph: plain strings, `{ hl }` and `{ strong }` pieces, joined without spaces. Limits: at least 1 items. |
| `copy.regions.body[].hl` | string | yes | – | Words with the marker that sweeps across them as they come into view. |
| `copy.regions.body[].strong` | string | yes | – | Words in bold. |
| `copy.regions.chart` | object | yes | – | Heading of the chart panel. |
| `copy.regions.chart.title` | string | yes | – | Heading of the panel and its accessible name. Limits: not blank. |
| `copy.regions.chart.unit` | string | yes | – | Small line at the right of the heading; say here what the axis counts. May be empty. |
| `copy.cashflow` | object | yes | – | Section with the waterfall. |
| `copy.cashflow.eyebrow` | string | yes | – | Label above the headline, printed in brackets. Limits: not blank. |
| `copy.cashflow.headline` | string | yes | – | Heading of the section. Limits: not blank. |
| `copy.cashflow.body` | array of string \| object \| object | yes | – | The paragraph: plain strings, `{ hl }` and `{ strong }` pieces, joined without spaces. Limits: at least 1 items. |
| `copy.cashflow.body[].hl` | string | yes | – | Words with the marker that sweeps across them as they come into view. |
| `copy.cashflow.body[].strong` | string | yes | – | Words in bold. |
| `copy.cashflow.chart` | object | yes | – | Heading of the chart panel. |
| `copy.cashflow.chart.title` | string | yes | – | Heading of the panel and its accessible name. Limits: not blank. |
| `copy.cashflow.chart.unit` | string | yes | – | Small line at the right of the heading; say here what the axis counts. May be empty. |
| `copy.summary` | object | yes | – | The table. It scrolls sideways when it is wider than its panel. |
| `copy.summary.eyebrow` | string | yes | – | Label above the headline; also the accessible name of the table panel. Limits: not blank. |
| `copy.summary.headline` | string | yes | – | Heading of the section. Limits: not blank. |
| `copy.summary.head` | array of string \| number | yes | – | Column labels. The first column names the rows, the last but one is the year of the report (dark and bold), the last is the change (green). Limits: at least 3 items. |
| `copy.summary.rows` | array of array of string \| number | yes | – | One array per row, as many cells as `head`. Printed as given, no number is formatted. Limits: at least 1 items. |
| `copy.aging` | object | yes | – | Section with the receivables. |
| `copy.aging.eyebrow` | string | yes | – | Label above the headline, printed in brackets. Limits: not blank. |
| `copy.aging.headline` | string | yes | – | Heading of the section. Limits: not blank. |
| `copy.aging.body` | array of string \| object \| object | yes | – | The paragraph: plain strings, `{ hl }` and `{ strong }` pieces, joined without spaces. Limits: at least 1 items. |
| `copy.aging.body[].hl` | string | yes | – | Words with the marker that sweeps across them as they come into view. |
| `copy.aging.body[].strong` | string | yes | – | Words in bold. |
| `copy.aging.chart` | object | yes | – | Heading of the chart panel. |
| `copy.aging.chart.title` | string | yes | – | Heading of the panel and its accessible name. Limits: not blank. |
| `copy.aging.chart.unit` | string | yes | – | Small line at the right of the heading; say here what the axis counts. May be empty. |
| `copy.closing` | object | yes | – | The last screen. |
| `copy.closing.eyebrow` | string | yes | – | Label above the headline, printed in brackets. Limits: not blank. |
| `copy.closing.headline` | string | yes | – | Heading of the section. Limits: not blank. |
| `copy.closing.body` | array of string \| object \| object | yes | – | The paragraph: plain strings, `{ hl }` and `{ strong }` pieces, joined without spaces. Limits: at least 1 items. |
| `copy.closing.body[].hl` | string | yes | – | Words with the marker that sweeps across them as they come into view. |
| `copy.closing.body[].strong` | string | yes | – | Words in bold. |
| `copy.closing.orbit` | array of object | yes | – | The ring of cards that turns with the scroll position. Hidden from screen readers. Limits: at least 1 items, at most 6 items. |
| `copy.closing.orbit[].label` | string | yes | – | Small line above the figure. Limits: not blank. |
| `copy.closing.orbit[].value` | string \| number | yes | – | The figure as text. Limits: not blank. |
| `copy.closing.orbit[].note` | string | yes | – | Line under the figure. May be empty. |
| `copy.closing.orbit[].tone` | "pos" \| "neg" \| null | no | `"pos"` | `neg` gives the face a red edge and note. |
| `copy.closing.cta` | string | yes | – | Text of the button; it always scrolls back to the top. Limits: not blank. |
| `copy.footer` | array of string | yes | – | Lines of the footer. May be empty. Say here that figures are invented, if they are. |
| `briefing` | object | yes | – | The guided tour. No sound is included: a silent clock shows the captions and moves the page by these times. |
| `briefing.chapters` | array of object | yes | – | The chapters, in order. The menu offers each as a button and the transcript lists them all. Limits: at least 1 items. |
| `briefing.chapters[].id` | string \| null | no | – | Not used by the page; a name for your own code. |
| `briefing.chapters[].title` | string | yes | – | Name in the menu, the status line and the transcript. Limits: not blank. |
| `briefing.chapters[].target` | "top" \| "chart-revenue" \| "chart-margin" \| "chart-segbars" \| "chart-regions" \| "chart-waterfall" \| "chart-table" \| "chart-aging" \| "closing" | yes | – | The part of the page the chapter scrolls to. |
| `briefing.chapters[].text` | string | yes | – | The narration in the full briefing. Limits: not blank. |
| `briefing.chapters[].detail` | string | yes | – | The narration when the reader picks this chapter alone. Limits: not blank. |
| `briefing.chapters[].duration` | number | yes | – | Length of `text` in seconds; the next chapter follows 1.05 s later. From your own recording, or a reading time of about 2.5 words a second. Limits: &gt; 0. |
| `briefing.chapters[].cues` | array of object | yes | – | The sentences of `text` with their times. An empty list shows no captions. |
| `briefing.chapters[].cues[].text` | string | yes | – | One sentence of the caption. |
| `briefing.chapters[].cues[].t0` | number | yes | – | Second at which the sentence starts; the caption appears 0.08 s earlier. Limits: ≥ 0. |
| `briefing.chapters[].cues[].t1` | number | yes | – | Second at which it ends, not before `t0`; the caption stays 0.22 s longer. A sentence after the end of the chapter is never shown. Limits: ≥ 0. |
| `briefing.chapters[].detailDuration` | number | yes | – | Length of `detail` in seconds. Limits: &gt; 0. |
| `briefing.chapters[].detailCues` | array of object | yes | – | The sentences of `detail` with their times. |
| `briefing.chapters[].detailCues[].text` | string | yes | – | One sentence of the caption. |
| `briefing.chapters[].detailCues[].t0` | number | yes | – | Second at which the sentence starts; the caption appears 0.08 s earlier. Limits: ≥ 0. |
| `briefing.chapters[].detailCues[].t1` | number | yes | – | Second at which it ends, not before `t0`; the caption stays 0.22 s longer. A sentence after the end of the chapter is never shown. Limits: ≥ 0. |
| `briefing.menuTitle` | string \| null | no | `"How shall I proceed, sir?"` | Heading of the briefing menu. Limits: not blank. |
| `briefing.lines` | object | yes | – | What the voice says in the menu. |
| `briefing.lines.greeting` | object | yes | – | Said when the menu opens. |
| `briefing.lines.greeting.text` | string | yes | – | The sentence, for the screen-reader status and the browser voice. |
| `briefing.lines.greeting.duration` | number | yes | – | Length in seconds. Limits: &gt; 0. |
| `briefing.lines.greeting.cues` | array of object | yes | – | The sentences with their times. An empty list shows no caption. |
| `briefing.lines.greeting.cues[].text` | string | yes | – | One sentence of the caption. |
| `briefing.lines.greeting.cues[].t0` | number | yes | – | Second at which the sentence starts; the caption appears 0.08 s earlier. Limits: ≥ 0. |
| `briefing.lines.greeting.cues[].t1` | number | yes | – | Second at which it ends, not before `t0`; the caption stays 0.22 s longer. A sentence after the end of the chapter is never shown. Limits: ≥ 0. |
| `briefing.lines.anything` | object | yes | – | Said when the menu opens again after a single chapter. |
| `briefing.lines.anything.text` | string | yes | – | The sentence, for the screen-reader status and the browser voice. |
| `briefing.lines.anything.duration` | number | yes | – | Length in seconds. Limits: &gt; 0. |
| `briefing.lines.anything.cues` | array of object | yes | – | The sentences with their times. An empty list shows no caption. |
| `briefing.lines.anything.cues[].text` | string | yes | – | One sentence of the caption. |
| `briefing.lines.anything.cues[].t0` | number | yes | – | Second at which the sentence starts; the caption appears 0.08 s earlier. Limits: ≥ 0. |
| `briefing.lines.anything.cues[].t1` | number | yes | – | Second at which it ends, not before `t0`; the caption stays 0.22 s longer. A sentence after the end of the chapter is never shown. Limits: ≥ 0. |
<!-- usage:end input -->

### What throws

Every member the page reads is checked. The message always starts with `assisted-report: ` and the path of the member.

<!-- usage:begin throws input.schema.json -->
| Input | Why | Error | Message |
|---|---|---|---|
| `the input` = `null` | no report | `TypeError` | `assisted-report: report must be an object` |
| `copy.kpis[0].key` = `"profit"` | a tile names a figure that is not in fin.kpi | `TypeError` | `assisted-report: copy.kpis[0].key must name a member of fin.kpi` |
| `fin.revenueMonthly` missing | a tile draws this series; without such a tile it may be left out | `TypeError` | `assisted-report: fin.revenueMonthly must be an array of one or more finite numbers` |
| `fin.ebitdaMonthly` missing | a tile draws this series | `TypeError` | `assisted-report: fin.ebitdaMonthly must be an array of one or more finite numbers` |
| `fin.quarters[0]` missing | as many values as labels | `TypeError` | `assisted-report: fin.revenueByQuarter must be an array of 7 finite numbers` |
| `fin.marginByYear[0]` missing | as many values as labels | `TypeError` | `assisted-report: fin.marginByYear must be an array of 3 finite numbers` |
| `fin.regions[2]` missing | the donut has three slices | `TypeError` | `assisted-report: fin.regions must hold exactly 3 regions (the donut has three slices)` |
| `fin.aging.buckets[4]` missing | one colour per bucket | `TypeError` | `assisted-report: fin.aging.buckets must hold exactly 5 labels (one colour per bucket)` |
| `fin.aging.values[0]` missing | one row of figures per band | `TypeError` | `assisted-report: fin.aging.values must be an array of 3 rows, one per band` |
| `copy.summary.rows[0][4]` missing | every row has as many cells as the head | `TypeError` | `assisted-report: copy.summary.rows[0] must be an array of 5 cells, one per column` |
| `copy.nav.links[0]` = `["grwoth", "Growth"]` | a link to a part the page does not have | `TypeError` | `assisted-report: copy.nav.links[0][0] must be one of growth, margin, segments, regions, cashflow, summary, aging, transcript, top, chart-revenue, chart-margin, chart-segbars, chart-regions, chart-waterfall, chart-table, chart-aging, closing` |
| `briefing.chapters[0].target` = `"#top"` | without the #; one of the nine parts a chapter can show | `TypeError` | `assisted-report: briefing.chapters[0].target must be one of top, chart-revenue, chart-margin, chart-segbars, chart-regions, chart-waterfall, chart-table, chart-aging, closing` |
| `briefing.chapters[0].cues[1].t1` = `2` | the sentence ends before it starts | `TypeError` | `assisted-report: briefing.chapters[0].cues[1] must be { text, t0 >= 0, t1 >= t0 }` |
| `copy.kpis[0].chart` = `"revenue-area"` | not one of the four sparklines | `TypeError` | `assisted-report: copy.kpis[0].chart must be one of spark-revenue, spark-ebitda, spark-fcf, spark-eps` |
| `copy.hero.lead` = `"Revenue rose."` | a paragraph is an array, also when it is one plain string | `TypeError` | `assisted-report: copy.hero.lead must be a rich-text array` |
| `copy.hero.cube` = `[{"label": "Side", "value": 1, "note": ""}, {"label": "Si…` | the cube has four sides, the closing ring six places | `TypeError` | `assisted-report: copy.hero.cube must be an array of 1 to 4 faces` |
| `copy.hero.cube[0].tone` = `"up"` | not a tone | `TypeError` | `assisted-report: copy.hero.cube[0].tone must be 'pos' or 'neg'` |
| `fin.waterfall[0].type` = `"Total"` | not a type | `TypeError` | `assisted-report: fin.waterfall[0].type must be 'total', 'pos' or 'neg'` |
| `fin.kpi.revenue.decimals` = `1.5` | not a whole number | `TypeError` | `assisted-report: fin.kpi.revenue.decimals must be a whole number from 0 to 20` |
| `fin.regions[0].share` = `"48"` | a number written as text | `TypeError` | `assisted-report: fin.regions[0].share must be a finite number >= 0` |
| `fin` missing and 23 more of this kind | a whole section or part is missing | `TypeError` | `assisted-report: <path> must be an object` |
| `fin.kpi.revenue` missing | the figure a tile names is missing | `TypeError` | `assisted-report: copy.kpis[0].key must name a member of fin.kpi` |
| `fin.kpi.revenue.value` missing and 5 more of this kind | a figure is missing; text, NaN and null throw the same | `TypeError` | `assisted-report: <path> must be a finite number` |
| `fin.quarters` missing and 2 more of this kind | the labels are missing or empty | `TypeError` | `assisted-report: <path> must be an array of one or more labels` |
| `fin.revenueByQuarter` missing | the whole member is missing; the same rule as for its content | `TypeError` | `assisted-report: fin.revenueByQuarter must be an array of 8 finite numbers` |
| `fin.marginByYear` missing | the whole member is missing; the same rule as for its content | `TypeError` | `assisted-report: fin.marginByYear must be an array of 3 finite numbers` |
| `fin.segments` missing and 3 more of this kind | a list is missing or empty | `TypeError` | `assisted-report: <path> must be a non-empty array` |
| `fin.segments[0].name` missing and 38 more of this kind | a text the page needs is missing; a blank one throws the same | `TypeError` | `assisted-report: <path> must be a non-empty string` |
| `fin.segments[0].revenue` missing and 1 more of this kind | a figure that cannot be negative is missing | `TypeError` | `assisted-report: <path> must be a finite number >= 0` |
| `fin.regions` missing | the whole member is missing; the same rule as for its content | `TypeError` | `assisted-report: fin.regions must hold exactly 3 regions (the donut has three slices)` |
| `fin.aging.buckets` missing | the whole member is missing; the same rule as for its content | `TypeError` | `assisted-report: fin.aging.buckets must hold exactly 5 labels (one colour per bucket)` |
| `fin.aging.values` missing | the whole member is missing; the same rule as for its content | `TypeError` | `assisted-report: fin.aging.values must be an array of 3 rows, one per band` |
| `copy.nav.badge` missing and 14 more of this kind | a secondary text is missing; pass an empty string to print nothing | `TypeError` | `assisted-report: <path> must be a string` |
| `copy.nav.links` missing | the whole member is missing; the same rule as for its content | `TypeError` | `assisted-report: copy.nav.links must be an array of [target, label]` |
| `copy.hero.lead` missing and 7 more of this kind | a paragraph is missing | `TypeError` | `assisted-report: <path> must be a rich-text array` |
| `copy.hero.cube` missing | the whole member is missing; the same rule as for its content | `TypeError` | `assisted-report: copy.hero.cube must be an array of 1 to 4 faces` |
| `copy.hero.cube[0].value` missing and 1 more of this kind | the figure of a face is missing | `TypeError` | `assisted-report: <path> must be a non-empty string or a finite number` |
| `copy.summary.head` missing | the whole member is missing; the same rule as for its content | `TypeError` | `assisted-report: copy.summary.head must be an array of 3 or more column labels` |
| `copy.summary.rows` missing | the whole member is missing; the same rule as for its content | `TypeError` | `assisted-report: copy.summary.rows must be a non-empty array of rows` |
| `copy.closing.orbit` missing | the whole member is missing; the same rule as for its content | `TypeError` | `assisted-report: copy.closing.orbit must be an array of 1 to 6 faces` |
| `copy.footer` missing | the whole member is missing; the same rule as for its content | `TypeError` | `assisted-report: copy.footer must be an array of strings` |
| `briefing.chapters[0].target` missing | the whole member is missing; the same rule as for its content | `TypeError` | `assisted-report: briefing.chapters[0].target must be one of top, chart-revenue, chart-margin, chart-segbars, chart-regions, chart-waterfall, chart-table, chart-aging, closing` |
| `briefing.chapters[0].duration` missing and 3 more of this kind | a length is missing, zero or negative | `TypeError` | `assisted-report: <path> must be a positive number of seconds` |
| `briefing.chapters[0].cues` missing and 3 more of this kind | the list of sentences is missing; an empty one is accepted | `TypeError` | `assisted-report: <path> must be an array of { text, t0, t1 }` |
| `briefing.chapters[0].cues[0].text` missing and 11 more of this kind | a part of a caption sentence is missing | `TypeError` | `assisted-report: <path> must be { text, t0 >= 0, t1 >= t0 }` |
<!-- usage:end throws -->

Also thrown: `assisted-report: options.idPrefix must start with a letter and contain only letters, digits, _ or -`.

### What is accepted silently

<!-- usage:begin fallbacks input.schema.json -->
| Input | Result (no error) |
|---|---|
| `copy.title` missing | Nothing changes: this text is not drawn. |
| `fin.kpi.onTime.suffix` missing | The bare number, "96.4". |
| `fin.kpi.revenue.prefix` missing | "8.4B" without the "$". |
| `fin.kpi.onTime.delta` missing | The line under the figure stays empty. |
| `fin.kpi.onTime.decimals` = `0` | Rounded: "96%". |
| `copy.kpis[0].chart` missing | The tile has no sparkline. |
| `copy.closing.orbit[1].tone` missing | The green look. |
| `copy.hero.cube` = `[{"label": "Revenue", "value": "$8.4B", "note": ""}]` | One face: it is hidden during half of each turn. |
| `copy.nav.links` = `[]` | A bar with the name and the badge only. |
| `copy.segments.divider` = `""` | An empty line in place of the large word. |
| `copy.hero.tag` = `""` | No line after the buttons. |
| `fin.years` = `[2024, 2025, 2026]` | Numbers are printed as they are; the last one names the year in the text alternatives. |
| `fin.waterfall[0].type` missing | The first bar becomes a step up: green, "+8.4". |
| `fin.waterfall[3].value` = `3` | A total that is not the running sum: it prints 3.0 above a bar that is 2.1 high. |
| `fin.segments[0].growth` = `-4.5` | A fall, with a minus sign. |
| `fin.regions[0].share` = `90` | Shares that do not add up to 100: the label and the text alternative print the number given; the slice takes its part of the sum (63.38%). |
| `briefing.chapters[0].cues` = `[]` | The chapter runs without captions; its text stays in the transcript. |
| `copy.hero.display` = `"<b>Results</b>"` | Markup is printed as text. |
<!-- usage:end fallbacks -->

Not checked: whether the segments add up to the revenue, whether a figure in a text is the one in `fin`, whether the sentences of a chapter are its text and end within its duration.

## Hard-wired copy

Everything in `copy` and `briefing` is yours. The rest stands in the code, as the source has it:

<!-- usage:begin hard-wired -->
- `$<n>B on the segment cards, the bars, the first chart and the waterfall axis; $<n>M in the heatmap; one decimal for billions`
- `<n>% YoY and <n>% margin (segment cards)`
- `Skip to the briefing transcript, Report sections (skip link and name of the navigation); Briefing transcript, Briefing, In detail (transcript)`
- `Text alternatives of the charts: Quarterly revenue, USD billions; Adjusted EBITDA margin by year; <last year> revenue by segment; Revenue by region, share of <last year> revenue; <last year> financial waterfall, USD billions; Receivables aging, USD millions, by invoice value band and days overdue`
- `Tooltips: Revenue, Adj. EBITDA margin, <last year> revenue`
- `Briefing menu: [ The Briefing ], Full briefing, Answer by voice, Read aloud with the browser voice`
- `Briefing states: Guided tour, At your service, Briefing · 03/09, <title> · in detail, Paused, Paused · resumes when you step away, Briefing complete; CC; the names of the round buttons and the screen-reader status sentences`
- `Language of the browser voice and of the speech recognition: en-US`
- `The order of the sections and their chart types; the hero button scrolls to the growth section, the closing button to the top`
- `Colours of the charts, of the moving background and of the pale green glow and borders (literals, not custom properties)`
<!-- usage:end hard-wired -->

The words, units and languages of this list can be replaced with the option `labels`; colours, sections and chart types cannot:

```js
mountAssistedReport(host, report, {
  labels: { currency: '', billions: ' bn €', millions: ' m €', currencyName: 'EUR', cardGrowth: '{value} on last year', lang: 'en-GB' },
});
```

This prints "8.4 bn €" and "210 m €". Give `renderAssistedReport` the same `labels`, if you use both. `{places}` are filled in by the page; a label can use the places its default has and may leave them out. Every label is printed as text, never as markup. Refused with a `TypeError` that names the label: `labels` that is no plain object (an array, a `Map`), an unknown name, anything but a string, an empty text (only `currency`, `billions`, `millions` and `percent` may be empty), a place the label does not have, a `lang` that is no language tag. `null` counts as left out.

<!-- usage:begin listing labels -->
| Name in `labels` | Default | Where it stands |
|---|---|---|
| `currency` | `$` | Before every amount the page writes. Empty where the sign belongs behind the number: put it into `billions` and `millions` then |
| `billions` | `B` | After amounts in billions: segment cards, bars, first chart, waterfall axis. A space before a unit is part of it. On a phone a long unit takes its room from the charts (see "the room" below) |
| `millions` | `M` | After amounts in millions: receivables. A cell has room for about 5 characters at 390 px; it may be empty, the panel names the unit |
| `percent` | `%` | After percentages: segment cards, margin chart, regions |
| `cardGrowth` | `{value} YoY` | Segment card, left |
| `cardMargin` | `{value} margin` | Segment card, right |
| `tipRevenue` | `Revenue` | Tooltip of the first chart |
| `tipMargin` | `Adj. EBITDA margin` | Tooltip of the margin chart |
| `tipSegment` | `{year} revenue` | Tooltip of the bars |
| `skip` | `Skip to the briefing transcript` | Skip link |
| `sections` | `Report sections` | Name of the navigation |
| `transcript` | `Briefing transcript` | Heading of the transcript |
| `transcriptText` | `Briefing` | Transcript, before the text of a chapter |
| `transcriptDetail` | `In detail` | Transcript, before its longer text |
| `currencyName` | `USD` | Fills {currency} in the three alternatives below that name a unit. Change it together with `currency` |
| `altRevenue` | `Quarterly revenue, {currency} billions, {first} to {last}` | Text alternative of the first chart |
| `altMargin` | `Adjusted EBITDA margin by year: {list}` | Text alternative of the margin chart |
| `altSegments` | `{year} revenue by segment: {list}` | Text alternative of the bars |
| `altRegions` | `Revenue by region, share of {year} revenue: {list}` | Text alternative of the ring |
| `altWaterfall` | `{year} financial waterfall, {currency} billions: {list}` | Text alternative of the waterfall |
| `altAging` | `Receivables aging, {currency} millions, by invoice value band and days overdue. {list}` | Text alternative of the receivables |
| `altSparkRevenue` | `{year} monthly revenue: {first} to {last}` | Name of the sparkline `spark-revenue` |
| `altSparkEbitda` | `{year} monthly adjusted EBITDA: {first} to {last}` | Name of the sparkline `spark-ebitda` |
| `altSparkFcf` | `{year} monthly free cash flow: {first} to {last}` | Name of the sparkline `spark-fcf` |
| `altSparkEps` | `Trailing diluted EPS: {first} to {last}` | Name of the sparkline `spark-eps` |
| `menu` | `[ The Briefing ]` | Briefing menu, above its heading |
| `full` | `Full briefing` | Briefing menu, first button; said aloud, it is understood as well |
| `answer` | `Answer by voice` | Briefing menu, switch |
| `listening` | `Listening · say {examples}…` | The same switch while it listens |
| `example` | `“{text}”` | One of its examples |
| `noMicrophone` | `No microphone available · please choose below or try again` | The same switch without a microphone |
| `readAloud` | `Read aloud with the browser voice` | Briefing menu, switch |
| `captions` | `CC` | Small button beside the round one |
| `captionsName` | `Toggle captions` | Name of that button |
| `start` | `Start the voice-guided tour` | Name of the round button |
| `stop` | `Stop the voice-guided tour` | Name of the round button while the briefing runs |
| `resume` | `Resume the voice-guided tour` | Name of the round button while it is paused |
| `pause` | `Pause the briefing` | Name of the small pause button |
| `goOn` | `Resume the briefing` | Name of the small pause button while it is paused |
| `stateIdle` | `Guided tour` | Label at the round button |
| `stateMenu` | `At your service` | The same, menu open |
| `stateChapter` | `Briefing · {n}/{count}` | The same, full briefing ("03/09") |
| `stateDetail` | `{title} · in detail` | The same, one chapter |
| `statePaused` | `Paused` | The same, paused with the button |
| `stateWaiting` | `Paused · resumes when you step away` | The same, paused by looking at a chart or by scrolling |
| `stateDone` | `Briefing complete` | The same, after the last chapter |
| `sayMenu` | `{text} Choose the full briefing or a section.` | Status line for screen readers: menu open, after its greeting |
| `sayChapter` | `Chapter {n} of {count}: {title}.` | Status line: a chapter begins |
| `sayDetail` | `{title}, in detail.` | Status line: a single chapter begins |
| `sayPaused` | `Briefing paused.` | Status line |
| `sayResumed` | `Briefing resumed.` | Status line |
| `sayDone` | `Briefing complete.` | Status line |
| `sayStopped` | `Briefing stopped.` | Status line |
| `lang` | `en-US` | Language of the browser voice and of the speech recognition. In a language other than English a spoken answer is matched with the chapter titles and `full` only |
<!-- usage:end listing -->

**Not covered by `labels`:**
- the report's own texts and figures: `copy`, `briefing` and the names in `fin` stay as you write them, chart units such as "USD billions" and amounts such as "$8.4B" included. Translate them in the report;
- the format of a number: decimal point, one decimal for billions, no thousands separator, the minus sign in front. Nothing is converted: `billions` changes the letter, not the figure;
- the marks between parts: the comma and the colon in text alternatives, the "+" before growth;
- the English topic words of a spoken answer ("cash", "margin", "outlook"): they work with an English `lang` only and have no counterpart in another language;
- the `lang` attribute of your page, which screen readers follow, and the direction of writing: right-to-left was not tried;
- the room: at 390 px a cell of the receivables holds about five characters ("$214M"). Longer amounts run into the next cell, with `fitLabels` too; use a short `millions`, or an empty one. A long `billions` takes its room from the charts. Beside the bars of the segments the names move above the bars where less than 48 px would be left; the first chart and the waterfall only get narrower: of 240 px at a 320 px window the first chart keeps 125 px with " Mrd. €", 83 px with " Milliarden €" and 6 px with a unit of 23 characters.

## Theming

The properties are **declared on `.ar-root`**, so a value on `:root` is ignored (measured); override them with a rule on `.ar-root` after the stylesheet.

<!-- usage:begin css-groups -->
| Group | Properties and defaults | Declared on | What it is for | Override |
|---|---|---|---|---|
| Dark half (7) | `--ar-bg` `#030303`, `--ar-surface-1` `#0d0d0d`, `--ar-surface-2` `#1c1c1c`, `--ar-line` `#262626`, `--ar-ink` `#f1f1f1`, `--ar-ink-soft` `#ababab`, `--ar-ink-dim` `#5e5e5e` | `.ar-root` | Background, chart panels, hairlines and three strengths of text above the seam, and in the briefing menu. `--ar-surface-2` is declared and read nowhere (as in the source). | Yes. `--ar-ink-dim` colours the small labels and is below 4.5:1 on the background (3.18:1). |
| Accent (5) | `--ar-accent` `#2BFF88`, `--ar-accent-hi` `#7dffb8`, `--ar-accent-ink` `#04180c`, `--ar-mid` `#07301b`, `--ar-accent-deep` `#12b76a` | `.ar-root` | Buttons, tile deltas, badge, focus rings, orb and arc; `--ar-accent-ink` is the text on the green button, `--ar-accent-deep` the bars of the segment cards. `--ar-mid` is declared and read nowhere. | Yes, but charts, the moving background, the glow and the translucent borders keep the source green: they are literals. |
| Up and down (2) | `--ar-pos` `#12b76a`, `--ar-neg` `#e5484d` | `.ar-root` | Margin and change columns on the light half; the note of a `neg` face. | Yes. |
| Light half (6) | `--ar-paper` `#f6f5f0`, `--ar-paper-card` `#ffffff`, `--ar-paper-line` `#e3e0d6`, `--ar-navy` `#20252E`, `--ar-navy-soft` `#5c6270`, `--ar-navy-dim` `#9a9fa9` | `.ar-root` | Background, cards, hairlines and three strengths of text below the seam. | Yes. `--ar-navy-dim` colours the small labels and is below 4.5:1 (2.43:1). |
| Type (7) | `--ar-font-sans` `"Instrument Sans", "Inter", system-ui, -apple-system, sans-serif`, `--ar-tracking-label` `0.14em`, `--ar-fs-eyebrow` `0.72rem`, `--ar-fs-body` `clamp(1rem, 0.95rem + 0.3vw, 1.18rem)`, `--ar-fs-lead` `clamp(1.4rem, 1.1rem + 1.4vw, 2.1rem)`, `--ar-fs-h2` `clamp(2rem, 1.3rem + 3vw, 4rem)`, `--ar-fs-display` `clamp(3.4rem, 1rem + 12vw, 12rem)` | `.ar-root` | Font stack, letter spacing of the bracketed labels and the fluid sizes. | Yes. The sizes follow the window width (`vw`), not the width of the element. Axis labels of the charts are placed for the default font. |
| Rhythm (3) | `--ar-section-y` `clamp(5rem, 3rem + 8vw, 11rem)`, `--ar-gutter` `clamp(1.25rem, 0.5rem + 3vw, 4rem)`, `--ar-maxw` `1280px` | `.ar-root` | Space between sections, side margin and widest text column. | Yes. |
| Motion (2) | `--ar-ease-out` `cubic-bezier(0.22, 1, 0.36, 1)`, `--ar-reveal-dur` `1.35s` | `.ar-root` | Curve and length of the reveals. | Yes. Everything timed by script (charts, counters, scrolling) keeps its own lengths. |
| Internal (4) | `--ar-mx` `50%`, `--ar-my` `50%`, `--ar-beat` `0`, `--ar-h` `0` (`var()` fallback) | `.ar-root .ar-kpi, .ar-root .ar-seg-card, .ar-root .ar-chart-panel`, `.ar-root .ar-vo-orb` | Position of the light on a card, beat of the orb and height of its bars, written by script. | No. |
<!-- usage:end css-groups -->

There is no light or dark mode: the upper half is dark and the lower half light by design. Any other accent colour leaves the charts green, so a rebrand means editing `COLORS` in `charts.mjs` and `HERO_SHADER` as well.

## Sizing and responsive behaviour

- The page is as wide as the window. Type sizes, margins and breakpoints follow the window, not `host`: do not put it into a narrower column.
- Measured without sideways scrolling at 1440, 1000, 768, 390 and 320 px with the example, about 7,900 to 8,900 px high.
- Tiles: one to four in a row; two in a row up to 900 px, where an odd last tile takes the whole row. Segment cards: one to four in a row, two up to 1000 px, one up to 560 px. With five to eight the second row starts at the left.
- The links of the bar disappear up to 720 px, the turning cube up to 1180 px. From 1181 px the cube covers what the title puts into the right third: keep the lines of the title short.
- Charts have fixed heights (420 px; 300 px for margin, segments and regions) and are drawn again when their width changes. The table scrolls sideways inside its panel.
- `fitLabels: true` for phones, as in the example.
- A large section word stays on one line. Without `repairSource` it is clipped where it is wider than the column: "Services" is 298 px wide in the 280 px of a 320 px window. With it, such a word is set smaller at the mount and after a change of the window. A string from `renderAssistedReport` alone is not fitted, because that takes a measurement.

## Interaction and accessibility

What you can rely on (after `mountAssistedReport`):
- Everything works from the keyboard: Tab reaches the skip link, the bar, the buttons and each chart panel; in the menu focus stays inside and returns to where it was; Esc ends the briefing.
- Every chart has a text alternative with all its figures, and the whole narration is in the "Briefing transcript" at the foot of the page. A status line announces chapter, pause and end; captions are not read out sentence by sentence.
- The briefing pauses when the reader points at or focuses a chart, tile or card (it goes on 1.1 s after they leave) or scrolls (1.8 s after the last movement). The small pause button holds it until it is pressed again.
- `prefers-reduced-motion: reduce`: no reveals, counters, turning cards, moving backgrounds or gliding; the briefing jumps from chapter to chapter. `forced-colors: active` is styled.

Known gaps:
- The option `reducedMotion: true` stops all motion, also on a system that does not ask for it: what the script moves and the animations of the stylesheet (class `ar-still` on the root).
- With a mouse the page replaces the pointer by a dot and a ring. Until the first movement, and always under reduced motion, both sit in the top left corner, as in the source (ARP-3); `repairSource: true` hides them there. In forced colours no pointer shows at all without that option (ARP-7). To keep the normal pointer everywhere: `.ar-root.ar-has-cursor, .ar-root.ar-has-cursor a, .ar-root.ar-has-cursor .ar-btn { cursor: revert; } .ar-cur-dot, .ar-cur-ring { display: none; }`.
- Small labels are below 4.5:1 contrast in the source's colours (see [Theming](#theming)).
- Not run: screen readers, Firefox, Safari, touch devices, audible speech, recognition with a microphone.

## Server-side and string rendering

`renderAssistedReport` and `validateReport` need no DOM. Send the string from the server and call `mountAssistedReport` with the same report on the same element in the browser: it draws the page again. A reader without JavaScript sees all texts, figures and the table, and empty panels in place of the charts, whose figures are then only in the text alternative. In a browser that runs scripts, a page that never calls the mount stays mostly empty: the texts wait for the reveal. Every string is escaped, and an unsafe `idPrefix` is refused.

## Limits and deviations worth knowing

- The number of regions (three) and receivable buckets (five) is fixed; everything else takes any length.
- A tile's delta, a segment's margin and the last column of the table are green, also for a fall. A negative growth gets a minus sign, not another colour.
- In the title and the closing headline the tails of g, j, p, q and y in the last line are trimmed, as in the source (ARP-4), and so are accents on capitals in the first line and the hook of a j at the start of a line. `repairSource: true` shows them whole.
- Billions are printed with one decimal: a quarter of 0.46 becomes "$0.5B". For a smaller company the bars are right and the labels too coarse.
- No sound, no wheel smoothing and a similar, not identical, light-half background: deviations D1 to D3 of [SOURCE.md](./SOURCE.md).
- Defects found while writing this file are listed in [`docs/handoff/usage-docs.md`](../../../docs/handoff/usage-docs.md).

## Links

[SOURCE.md](./SOURCE.md) · [demo.html](./demo.html) · [fixtures.mjs](./fixtures.mjs) · [input.schema.json](./input.schema.json) · [usage-example.html](./usage-example.html) · single charts in this look: [`components/kit/charts/`](../../kit/charts/README.md) · texts of `labels`: [labels.mjs](./labels.mjs) · evidence: [`docs/evidence/vf-06/`](../../../docs/evidence/vf-06/report.json), [`docs/evidence/usage-docs/report.json`](../../../docs/evidence/usage-docs/report.json) · tests: [`components/tests/usage-docs.test.mjs`](../../tests/usage-docs.test.mjs), [`components/tests/fidelity-assisted-report.test.mjs`](../../tests/fidelity-assisted-report.test.mjs), [`components/tests/fidelity-assisted-report-options.test.mjs`](../../tests/fidelity-assisted-report-options.test.mjs)

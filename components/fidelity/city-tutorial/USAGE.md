# City tutorial — how to use it

A guided walkthrough laid over a report page: the page is dimmed, a dark step card explains one part of it, an arrow points at that part, and Close / Next buttons lead through seven steps. It ports the 23 step cards and the bookmark sequence of the City Sustainability Scorecard report; provenance is in [SOURCE.md](./SOURCE.md).

## When to use it, when not

Use it over the City report pages of this library (`city-dashboard/`), or over a page of your own that has the same layout on a 1280 × 720 canvas, when you want the source's tutorial as it is.

Do not use it when
- you need your own steps or your own text: the cards, their wording, their positions and the arrows are fixed per page and step (see [Hard-wired copy](#hard-wired-copy)). The input only chooses a page and a step;
- your page has another layout: the cards and arrows sit at fixed canvas positions and would point at nothing;
- you need the tutorial inside a managed component tree that must own focus: it listens on `document` for keys and focus while open.

## Files to load

| File | Why |
|---|---|
| `components/fidelity/city-tutorial/city-tutorial.css` | All layout and colour, scoped under `.ctu`. No font file (Segoe UI, else the browser's sans-serif). |
| `components/fidelity/city-tutorial/city-tutorial.mjs` | ES module. It imports `../city-shared/city-shared.mjs`, which imports `../peaches-kpi-row/peaches-kpi-row.mjs`: serve all three folders. |

The page below is [`usage-example.html`](./usage-example.html): a fictional host page with one dashed box where each step points, and the Ranking tutorial opened at step 3.

<!-- usage:begin example usage-example.html -->
```html
<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>City tutorial - usage example (fictional host page)</title>
<link rel="stylesheet" href="./city-tutorial.css">
<style>
  body { margin: 16px; background: #F3F5F8; font: 14px/1.4 system-ui, sans-serif; }
  /* The host covers the page the tutorial explains. It keeps the 1280 x 720 proportion of the report canvas. */
  #page { position: relative; width: 100%; max-width: 1280px; aspect-ratio: 1280 / 720; background: #FFFFFF; border-radius: 12px; overflow: hidden; }
  .region { position: absolute; box-sizing: border-box; border: 1px dashed #8A9AB0; border-radius: 6px; padding: 4px 6px; font-size: 11px; color: #44546A; overflow: hidden; }
  .region[data-tutorial-target] { border: 2px solid #0066CC; background: #E3F2FD; }
  #open { margin-top: 12px; }
</style>
</head>
<body>
<div id="page"></div>
<button type="button" id="open">Tutorial</button>
<script type="module">
import { mountTutorial, TUTORIALS } from './city-tutorial.mjs';

// Which of the five tutorials, and the step to open at. The step cards and their text are the source's.
const input = {
  page: 'ranking',
  step: 3,
};

// Fictional host page: one box where each step of this tutorial points (positions on the 1280 x 720 canvas).
const page = document.querySelector('#page');
for (const step of TUTORIALS[input.page].steps) {
  const t = step.target;
  if (!t || page.querySelector(`[data-key="${t.key}"]`)) continue;
  const box = document.createElement('div');
  box.className = 'region';
  box.dataset.key = t.key;
  box.textContent = `Harbourline ${t.label.toLowerCase()}`;
  box.style.cssText = `left:${t.x / 12.8}%;top:${t.y / 7.2}%;width:${t.w / 12.8}%;height:${t.h / 7.2}%`;
  page.append(box);
}

let tutorial = null;
function open(trigger) {
  tutorial?.destroy();
  tutorial = mountTutorial(page, {
    ...input,
    trigger, // focus returns here when the tutorial closes
    targetsFor: (step) => (step.target ? page.querySelector(`[data-key="${step.target.key}"]`) : null),
    onStep: (step) => { document.title = `${step.kicker}: ${step.title}`; },
    onClose: ({ reason }) => { tutorial = null; console.info(`tutorial closed: ${reason}`); },
  });
}
const button = document.querySelector('#open');
button.addEventListener('click', () => open(button));
open(button); // opened at once so the example shows a step; a real page waits for the button
</script>
</body>
</html>
```
<!-- usage:end example -->

<!-- usage:begin renders input.schema.json -->
Text the second example prints (asserted by the test): `Tutorial · Step 3 of 7`, `Understanding the Rankings`, `Close tutorial`, `Next step`, `Back to previous step`.
<!-- usage:end renders -->

The same input is `examples[1]` of [`input.schema.json`](./input.schema.json).

## API

<!-- usage:begin api -->
| Export | Signature | `length` | Source comment |
|---|---|---|---|
| `CANVAS` | constant (object) | – | Canvas of every City report page (section width/height). |
| `MEASURES` | constant (object) | – | The 23 measures: source path, measure name, step label, title, plain-text body, progress width. |
| `TUTORIALS` | constant (object) | – | Per report page: its 7 steps (source measure, copy, card visual box, arrow, buttons, target box). |
| `SOURCE` | constant (object) | – |  |
| `computeTutorialStep` | `computeTutorialStep(input)` | 1 |  |
| `renderTutorialCard` | `renderTutorialCard(measureKey, options = {})` | 1 | One measure's card (the HTML Content visual's content): step label, title, lead, blocks, progress bar. |
| `arrowPoints` | `arrowPoints({ w, h, angle })` | 1 | Power BI "triangleRight": a right triangle whose right angle sits bottom-left at 0°; the rotation angle turns it clockwise and the shape is refitted to its box (MEASURED on temporal-analysis.png: at 90° the right angle is top-left, legs along the top and left edges). |
| `renderTutorialStep` | `renderTutorialStep(input, options = {})` | 1 | Static markup of one step: page dimming, the step card at its report position, arrow and buttons. |
| `mountTutorial` | `mountTutorial(target, options = {})` | 1 | Opens the tutorial of a report page over `target` (an element covering the 1280 x 720 canvas; it is made position: relative if static). |
<!-- usage:end api -->

- **`mountTutorial(target, options)`** opens the tutorial over `target` and returns a handle. `target` is the element that covers the page (it is made `position: relative` while the tutorial is open if it was static; its other children stay). Options:
  - `page`, `step`: as in the input below.
  - `targetsFor(step)`: return the element this step explains, or `null`. It gets the attribute `data-tutorial-target="<key>"` while the step is shown (style it yourself, as the example does) and is scrolled into view in the sheet layout. `step` is the model described under `computeTutorialStep`.
  - `onStep(step)`: called when a step is shown, also for the first one.
  - `onClose({ reason, page, step })`: `reason` is `close` (Close button), `finish` (the last step's button), `escape` (Esc) or `api` (your own call of `close()`).
  - `trigger`: the element that gets focus back on close. Default: the element that had focus when you called `mountTutorial`.
  - `layout`: `auto` (default), `canvas` or `sheet`; see sizing below.
  - `focus: false` leaves focus where it is on opening, and also when your code turns the steps or closes the tutorial, until the reader has entered it.
  - `idPrefix`: stem of the ids; must start with a letter and hold only letters, digits, `-` and `_` (at most 64 characters).

  The handle has `next()`, `prev()`, `goTo(n)` (each returns the new step model, or `null` when there is no such step or the tutorial is closed; `goTo` throws for a number outside 1 to 7), `close(reason)`, `destroy()`, and the read-only `step`, `isOpen`, `element`. `close` calls `onClose` and returns focus; `destroy` removes everything silently. Call one of them before you remove `target`: two listeners live on `document`.

  It throws `TypeError: target must be a DOM element`, the errors listed under [Input](#input) for `page` and `step`, and `RangeError: layout must be auto, canvas or sheet`.
- **`renderTutorialStep(input, { idPrefix, layout })`** returns the markup of one step as a string (`layout`: `canvas`, the default, or `sheet`; anything else throws `RangeError: layout must be canvas or sheet`). Without `idPrefix` the ids come from a counter that grows with every call.
- **`computeTutorialStep(input)`** returns the step model: `page`, `pageName`, `count`, `step`, `isFirst`, `isLast`, `prev`, `next`, `reachable`, the text (`kicker`, `title`, `body`, `progress`), the source (`measure`, `measureName`, `source`, `group`) and the geometry in canvas px (`visual`, `arrow` or `null`, `buttons`, `target` or `null`, `dim`).
- **`renderTutorialCard(measureKey, { idPrefix })`** returns one step card alone, without dimming, arrow or buttons. `measureKey` is a key of `MEASURES` such as `P1-02`; another value throws `RangeError: unknown measure <key>`.
- `arrowPoints({ w, h, angle })` gives the polygon points of an arrow; `angle` must be a multiple of 90.
- `TUTORIALS` (per page: steps, trigger position, dimming), `MEASURES` (the 23 cards as data), `CANVAS` (1280 × 720) and `SOURCE` are frozen tables.

## Input

Schema: [`input.schema.json`](./input.schema.json) (JSON Schema 2020-12). The table is generated from it.

<!-- usage:begin input input.schema.json -->
| Field | Type | Required | Default | Meaning, units, formatting, behaviour when missing |
|---|---|---|---|---|
| `page` | "executive-summary" \| "performance" \| "ranking" \| "temporal-analysis" \| "ten-year-overview" | yes | – | Key of the report page whose tutorial is shown (a key of TUTORIALS, not the page title). Each has seven steps. ten-year-overview repeats the temporal-analysis cards without targets and with square dimming; the source report cannot open it (TUTORIALS['ten-year-overview'].reachable is false). |
| `step` | integer \| null | no | `1` | Step to show, counted from 1. Step 1 has Close and Start Tutorial, steps 2 to 6 have Close and Next and an arrow, step 7 has Close Tutorial and Explore only. From step 2 on a Back button is added (not in the source; in the canvas layout it is visible only while it has keyboard focus). null counts as 1. Limits: ≥ 1, ≤ 7. |
<!-- usage:end input -->

The steps, read from the `TUTORIALS` export:

<!-- usage:begin listing steps -->
| `page` | `step` | Card title | Points at (`target.key`) | Buttons | Source measure |
|---|---|---|---|---|---|
| `executive-summary` | 1 | Welcome to the Urban Livability Dashboard | – | CLOSE, Start Tutorial | `P1-01` |
| `executive-summary` | 2 | Using the Filter Panel | `filter-icon` | CLOSE, NEXT | `P1-02` |
| `executive-summary` | 3 | Understanding KPI Cards | `kpi-cards` | CLOSE, NEXT | `P1-03` |
| `executive-summary` | 4 | Selecting a Metric | `metric-tiles` | CLOSE, NEXT | `P1-04` |
| `executive-summary` | 5 | Switching Visualization Modes | `view-toggle` | CLOSE, NEXT | `P1-05` |
| `executive-summary` | 6 | Page Navigation | `page-navigator` | CLOSE, NEXT | `P1-06` |
| `executive-summary` | 7 | You're Ready to Explore! | – | Close Tutorial and Explore | `P1-07` |
| `performance` | 1 | City Performance Metrics Overview | – | CLOSE, Start Tutorial | `P2-01` |
| `performance` | 2 | Using the Filter Panel | `filter-icon` | CLOSE, NEXT | `P1-02` |
| `performance` | 3 | Pentagon Radar Chart | `radar` | CLOSE, NEXT | `P2-02` |
| `performance` | 4 | Performance Analysis Insight | `insight` | CLOSE, NEXT | `P2-03` |
| `performance` | 5 | Dimension Performance Cards | `dimension-cards` | CLOSE, NEXT | `P2-04` |
| `performance` | 6 | Page Navigation | `page-navigator` | CLOSE, NEXT | `P1-06` |
| `performance` | 7 | You're Ready to Explore! | – | Close Tutorial and Explore | `P2-07` |
| `ranking` | 1 | City Rankings Dashboard | – | CLOSE, Start Tutorial | `P3-01` |
| `ranking` | 2 | Using the Filter Panel | `filter-icon` | CLOSE, NEXT | `P3-02` |
| `ranking` | 3 | Understanding the Rankings | `ranking-bars` | CLOSE, NEXT | `P3-03` |
| `ranking` | 4 | Ranking Position Details | `rank-cards` | CLOSE, NEXT | `P3-04` |
| `ranking` | 5 | Comparative Analysis | `ranking-sections` | CLOSE, NEXT | `P3-05` |
| `ranking` | 6 | Page Navigation | `page-navigator` | CLOSE, NEXT | `P1-06` |
| `ranking` | 7 | You're Ready to Compare! | – | Close Tutorial and Explore | `P3-06` |
| `temporal-analysis` | 1 | Temporal Analysis | – | CLOSE, Start Tutorial | `P4-01` |
| `temporal-analysis` | 2 | Using the Filter Panel | `filter-icon` | CLOSE, NEXT | `P1-02` |
| `temporal-analysis` | 3 | Trend Line Chart | `line-charts` | CLOSE, NEXT | `P4-02` |
| `temporal-analysis` | 4 | Trend Classification Logic | `trend-classification` | CLOSE, NEXT | `P4-03` |
| `temporal-analysis` | 5 | Overall Performance Score | `overall-performance` | CLOSE, NEXT | `P4-04` |
| `temporal-analysis` | 6 | Page Navigation | `page-navigator` | CLOSE, NEXT | `P1-06` |
| `temporal-analysis` | 7 | You're Ready to Explore! | – | Close Tutorial and Explore | `P4-07` |
| `ten-year-overview` | 1 | Temporal Analysis | – | CLOSE, Start Tutorial | `P4-01` |
| `ten-year-overview` | 2 | Using the Filter Panel | – | CLOSE, NEXT | `P1-02` |
| `ten-year-overview` | 3 | Trend Line Chart | – | CLOSE, NEXT | `P4-02` |
| `ten-year-overview` | 4 | Trend Classification Logic | – | CLOSE, NEXT | `P4-03` |
| `ten-year-overview` | 5 | Overall Performance Score | – | CLOSE, NEXT | `P4-04` |
| `ten-year-overview` | 6 | Page Navigation | – | CLOSE, NEXT | `P1-06` |
| `ten-year-overview` | 7 | You're Ready to Explore! | – | Close Tutorial and Explore | `P4-07` |
<!-- usage:end listing -->

### What throws

<!-- usage:begin throws input.schema.json -->
| Input | Why | Error | Message |
|---|---|---|---|
| `the input` = `null` | input is not an object (null, a string, no argument) | `TypeError` | `input must be an object` |
| `page` missing | missing | `RangeError` | `page must be one of executive-summary, performance, ranking, temporal-analysis, ten-year-overview` |
| `page` = `"Ranking"` | the page title instead of the key (keys are lower case with hyphens) | `RangeError` | `page must be one of executive-summary, performance, ranking, temporal-analysis, ten-year-overview` |
| `page` = `"constructor"` | any other unknown key | `RangeError` | `page must be one of executive-summary, performance, ranking, temporal-analysis, ten-year-overview` |
| `step` = `0` | below 1 | `RangeError` | `step must be an integer from 1 to 7` |
| `step` = `8` | above the last step | `RangeError` | `step must be an integer from 1 to 7` |
| `step` = `"3"` | a string | `RangeError` | `step must be an integer from 1 to 7` |
| `step` = `2.5` | a fraction | `RangeError` | `step must be an integer from 1 to 7` |
<!-- usage:end throws -->

### What is accepted silently

<!-- usage:begin fallbacks input.schema.json -->
| Input | Result (no error) |
|---|---|
| `step` missing | Step 1: the welcome card with Close and Start Tutorial, no arrow, no Back. |
| `step` = `null` | The same as a missing step. |
| `step` = `7` | The last step: one button, Close Tutorial and Explore (and the added Back). |
| `page` = `"ten-year-overview"` | The Temporal Analysis card of that step with square dimming. |
<!-- usage:end fallbacks -->

## Hard-wired copy

Nothing a reader sees comes from the input.

<!-- usage:begin hard-wired -->
- `Every step card: step label (Tutorial · Step <n> of 7), title, lead, tiles, tips and the progress bar are the text of the 23 source measures (the MEASURES export)`
- `CLOSE, NEXT, Start Tutorial, Close Tutorial and Explore (button art, drawn as images) and BACK (added)`
- `Close tutorial, Next step, Start Tutorial, Close Tutorial and Explore, Back to previous step (accessible names of the buttons)`
- `Close, Next, Back (button text in the sheet layout)`
- `Tutorial dialog. Right and left arrow keys move between steps; Escape closes the tutorial. (hidden key hint)`
- `<step label>: <title> (announced after Next or Back)`
- `Card positions, arrow positions and angles, dimming colour #002F49 at 53 % transparency`
<!-- usage:end hard-wired -->

The texts speak about the source report ("Urban Livability Dashboard", its filter panel, its five dimensions). Over another page they will be wrong.

## Theming

Two properties are meant for you, both about stacking; the rest are written by the code. Colours are literals of the source (`#0A1628` card, `#4A9B9B` accent, `#002F49` dimming) and have no custom property. Matching token file: [`design-systems/city.css`](../design-systems/city.css) (`--city-nav-bg`, `--city-positive`, `--city-nav-backdrop`); the tutorial does not read it.

<!-- usage:begin css-vars -->
| Property | Default | Declared on | Effect |
|---|---|---|---|
| `--ctu-k` | `1` | `.ctu` | Internal: scale of the overlay (target width / 1280), set by `mountTutorial` on every resize. Do not set it. |
| `--ctu-z` | `10` (`var()` fallback) | not declared: set it on the root element or any ancestor | Stacking order of the overlay inside its target in the canvas layout. Set it on the target or any ancestor. |
| `--ctu-transform` | `none` (`var()` fallback) | not declared: set it on the root element or any ancestor | Internal: the scale transform of the 1280 × 720 layer, set by `mountTutorial`. Static markup from `renderTutorialStep` has no transform and is drawn at 1280 × 720. |
| `--x` | none | not declared, read without a fallback | Internal: left edge of a card, arrow or button in canvas px, written inline by the renderer. |
| `--y` | none | not declared, read without a fallback | Internal: top edge, as above. |
| `--w` | none | not declared, read without a fallback | Internal: width, as above. |
| `--h` | none | not declared, read without a fallback | Internal: height, as above. |
| `--z` | none | not declared, read without a fallback | Internal: stacking order of the part inside the overlay, from the source report. |
| `--ctu-progress` | `0%` (`var()` fallback) | not declared: set it on the root element or any ancestor | Internal: width of the progress bar, written inline from the source measure. |
| `--ctu-sheet-z` | `1000` (`var()` fallback) | not declared: set it on the root element or any ancestor | Stacking order of the bottom sheet, which is fixed to the viewport. Raise it when your page has a header above 1000. |
<!-- usage:end css-vars -->

Measured in the example: `--ctu-z` set on the target or on `:root` reaches the overlay.

## Sizing and responsive behaviour

- **Canvas layout** (target at least 1000 px wide on screen): the overlay is a 1280 × 720 layer scaled to the width of the target (`width / 1280`), so the target should have the 16:9 proportion of the canvas. Cards, arrows and buttons sit at their report positions.
- **Sheet layout** (below 1000 px): each step is a sheet fixed to the bottom of the viewport, full width up to 560 px, with 44 px Back / Close / Next buttons and no arrow. The element from `targetsFor` is scrolled into view.
- `layout: 'auto'` switches between the two when the target is resized; `canvas` or `sheet` pins one.
- Text inside a card does not reflow in the canvas layout: it scales with the layer. At a 1000 px target the 9 to 17 px type of the cards is drawn at 78 %.

## Interaction and accessibility

What you can rely on (after `mountTutorial`):
- The step is a `role="dialog"` with `aria-modal="true"`, named by the card title and described by the step label, the lead and a hidden key hint.
- Focus moves to the dialog on opening and is kept inside it (Tab and Shift+Tab cycle through the buttons; focus that lands outside is pulled back). On close it returns to `trigger`.
- Right arrow or Page Down: next step. Left arrow or Page Up: previous step. Esc: close. After Next or Back the same button keeps focus and the new step is announced in a `role="status"` region.
- A Back button exists from step 2 on. In the canvas layout it is invisible until it has keyboard focus (the source has no Back); in the sheet it is always visible.
- Buttons have a pointer target of at least 24 × 24 CSS px at any scale. `prefers-reduced-motion: reduce` stops the bell's pulse and smooth scrolling; `forced-colors: active` is styled.
- Clicking the dimmed page does nothing, as in the source.

Known gaps:
- The page behind the dialog is not made `inert`: a screen reader's browse mode can still reach it. Set `inert` on your page content in `onStep` / `onClose` if you need that.
- In the canvas layout the button labels are images of text (the source's art); their accessible names are attributes.
- Card text is 9 to 17 px at full size and smaller when the canvas is scaled down.
- Not run: screen readers, Firefox, Safari, a real Windows contrast theme.

## Server-side and string rendering

`renderTutorialStep`, `renderTutorialCard` and `computeTutorialStep` need no DOM. A step rendered on the server is a picture of the step: its buttons do nothing until `mountTutorial` is called on the same target, which replaces a `.ctu` child it finds there. Static markup is not scaled (it has no transform): give it a 1280 × 720 box or mount it. All text is the module's own and is escaped; an unsafe `idPrefix` is refused.

## Limits and deviations worth knowing

- One tutorial per target at a time: call `destroy()` or `close()` before you mount again (the example does).
- `ten-year-overview` cannot be opened in the source report and has no targets; it is kept for completeness (SOURCE.md, D8).
- The Back button, the keyboard path, the dialog semantics and the sheet layout are additions (D4 to D6).
- Defects found while writing this file are listed in [`docs/handoff/usage-docs.md`](../../../docs/handoff/usage-docs.md).

## Links

[SOURCE.md](./SOURCE.md) · [demo.html](./demo.html) · [fixtures.mjs](./fixtures.mjs) · [input.schema.json](./input.schema.json) · [usage-example.html](./usage-example.html) · the report pages it belongs to: [`city-dashboard/`](../city-dashboard/SOURCE.md) · evidence: [`docs/evidence/usage-docs/report.json`](../../../docs/evidence/usage-docs/report.json) · tests: [`components/tests/usage-docs.test.mjs`](../../tests/usage-docs.test.mjs), [`components/tests/fidelity-city-tutorial.test.mjs`](../../tests/fidelity-city-tutorial.test.mjs)

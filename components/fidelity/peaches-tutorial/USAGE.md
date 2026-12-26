# Peaches tutorial guide — how to use it

A "How to read" guide laid over a page: either a 340 px side panel with a numbered list of explained visuals, or a card that fills its host, with sections, rich text and a status legend. A trigger button opens it; a close button or Esc closes it. It ports the four guides of The World of Peaches report and also takes a guide of your own; provenance is in [SOURCE.md](./SOURCE.md).

## When to use it, when not

Use it to explain the visuals of one page next to that page, in a handful of items, in the warm look of the Peaches report.

Do not use it when
- you need a tour with steps that point at things one after another: the guide is one static sheet (for that see [`city-tutorial`](../city-tutorial/USAGE.md));
- readers must act on the content: while the guide is open the rest of its host is inert;
- the host is small: the panel is 340 px wide and as tall as the host, and the card is drawn for a host of about 980 × 550 px.

## Files to load

| File | Why |
|---|---|
| `components/fidelity/peaches-tutorial/peaches-tutorial.css` | All layout and colour, scoped under `.wpt` (the trigger button is `.wpt-trigger`). |
| `components/fidelity/fonts/fonts.css` | Cormorant Garamond for the title of the card variant. Without it the title falls back to Georgia; the panel variant does not need the file. |
| `components/fidelity/peaches-tutorial/peaches-tutorial.mjs` | ES module. It imports `./guides.mjs` and `../peaches-kpi-row/peaches-kpi-row.mjs`: serve both folders. |

The page below is [`usage-example.html`](./usage-example.html): a panel guide of your own with fictional text, opened from the built-in trigger.

<!-- usage:begin example usage-example.html -->
```html
<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Peaches tutorial guide - usage example, side panel (fictional data)</title>
<link rel="stylesheet" href="../fonts/fonts.css">
<link rel="stylesheet" href="./peaches-tutorial.css">
<style>
  body { margin: 16px; background: #F5F5F4; font: 14px/1.4 system-ui, sans-serif; color: #3D2F28; }
  /* The guide covers this element. It needs a height: the panel is as tall as its host. */
  #page { min-height: 600px; padding: 16px; background: #FFFFFF; border-radius: 12px; }
  #how-to { width: 218px; margin-bottom: 12px; }
</style>
</head>
<body>
<nav id="how-to"></nav>
<main id="page">
  <h1>Harbourline fleet page</h1>
  <p>The visuals the guide explains would be here.</p>
</main>
<script type="module">
import { mountTutorialGuide } from './peaches-tutorial.mjs';

// Fictional guide for a fleet page of the Harbourline Ferry Network.
const input = {
  variant: 'panel',
  badge: 'HOW TO READ',
  title: 'Fleet Page Guide',
  subtitle: 'Each visual on this page explained.',
  items: [
    { icon: 'gauge', title: 'On-time sailings', description: 'Share of sailings that left within five minutes of the timetable, for the week chosen above.', tip: 'Hover the figure to see last week.' },
    { icon: 'bars', title: 'Sailings by route', description: 'One bar per route; the darker part is the cancelled sailings.' },
    { icon: 'pin', title: 'Port map', description: 'Each dot is a port. A ring marks a port with a service notice.', tip: 'Skerry Point is closed in week 23.' },
  ],
  note: 'All figures on this page are invented.',
};

const guide = mountTutorialGuide(document.querySelector('#page'), input, {
  triggerHost: document.querySelector('#how-to'), // the "How to Read" button is drawn here
  open: true, // open at once so the example shows the guide; leave it out and the reader opens it
  onToggle: (isOpen) => console.info(`guide ${isOpen ? 'opened' : 'closed'}`),
});
// guide.open(), guide.close(), guide.toggle(), guide.update(nextInput), guide.destroy()
</script>
</body>
</html>
```
<!-- usage:end example -->

<!-- usage:begin renders input.schema.json -->
Text the second example prints (asserted by the test): `HOW TO READ`, `Fleet Page Guide`, `Each visual on this page explained.`, `On-time sailings`, `Hover the figure to see last week.`, `Skerry Point is closed in week 23.`, `All figures on this page are invented.`, `Close guide`, `Guide contents`.
<!-- usage:end renders -->

The card variant, opened from a button of the page, is [`usage-example-card.html`](./usage-example-card.html):

<!-- usage:begin example usage-example-card.html -->
```html
<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Peaches tutorial guide - usage example, card (fictional data)</title>
<link rel="stylesheet" href="../fonts/fonts.css">
<link rel="stylesheet" href="./peaches-tutorial.css">
<style>
  body { margin: 16px; background: #F5F5F4; font: 14px/1.4 system-ui, sans-serif; color: #3D2F28; }
  #page { min-height: 560px; padding: 16px; background: #FFFFFF; border-radius: 12px; }
</style>
</head>
<body>
<button type="button" id="help">How to read this table</button>
<main id="page">
  <h1>Harbourline sailings table</h1>
</main>
<script type="module">
import { mountTutorialGuide } from './peaches-tutorial.mjs';

// Fictional guide in the card variant: sections of marked items, rich text, a status legend and a tip.
const input = {
  variant: 'card',
  title: 'Sailings Table Guide',
  subtitle: 'How to read the weekly sailings table',
  sections: [
    { icon: 'search', title: 'Controls', items: [
      { mark: 'S', tone: 'warm', label: 'Search', description: 'Type a route or a vessel name to filter the rows.' },
      { mark: 'G', tone: 'accentStrong', label: 'Group by', description: [{ pill: 'Route', tone: 'accent' }, ' groups by route; ', { pill: 'Vessel' }, ' by vessel.'] },
    ] },
    { icon: 'alert', title: 'Status', items: [
      { rag: [
        { tone: 'green', label: 'On time', text: '● Left within 5 minutes' },
        { tone: 'amber', label: 'Late', text: '● 5 to 30 minutes late' },
        { tone: 'red', label: 'Cancelled', text: '● Did not sail' },
      ] },
      { description: ['A ', { text: 'red', tone: 'red', weight: 600 }, ' row always has a notice in the last column.'] },
    ] },
  ],
  tip: { text: [{ strong: 'Tip:' }, ' group by ', { strong: 'Vessel' }, ' to compare crews.'] },
};

const guide = mountTutorialGuide(document.querySelector('#page'), input, {
  trigger: document.querySelector('#help'), // an existing button of yours opens and closes the guide
  open: true,
  closeOnOverlay: true,
});
</script>
</body>
</html>
```
<!-- usage:end example -->

In [`input.schema.json`](./input.schema.json), `examples[0]` is the fixture `TUTORIAL_STATES.customPanel` from [`fixtures.mjs`](./fixtures.mjs), `examples[1]` and `examples[2]` are the two inputs above, and the last two are a source guide by key and by `{ guide }`.

## API

<!-- usage:begin api -->
| Export | Signature | `length` | Source comment |
|---|---|---|---|
| `BUTTON_ART` | constant (object) | – | Re-export. |
| `CARD_PALETTE` | constant (object) | – | Re-export. |
| `GUIDE_ICONS` | constant (object) | – | Re-export. |
| `GUIDE_KEYS` | constant (array) | – | Re-export. |
| `TUTORIAL_GUIDES` | constant (object) | – | Re-export. |
| `SOURCE` | constant (object) | – |  |
| `PANEL_WIDTH` | constant (number) | – | .tg-panel width in the page 1-3 measures. |
| `DEFAULT_LABELS` | constant (object) | – |  |
| `computeTutorialModel` | `computeTutorialModel(input)` | 1 | Normalise a guide. |
| `renderTutorialGuide` | `renderTutorialGuide(input, options = {})` | 1 | HTML of the guide layer (`.wpt`), hidden unless `open: true`. |
| `renderHowToReadButton` | `renderHowToReadButton(options = {})` | 0 | The report's "How to Read" image button as a disclosure button (theme art; press = measure 003.1). |
| `mountTutorialGuide` | `mountTutorialGuide(host, input, options = {})` | 2 | Mount a guide over `host` (the area the report's guide visual covers; it is made a containing block if static). |
<!-- usage:end api -->

- **`mountTutorialGuide(host, input, options)`** puts the guide layer into `host` (the element the guide covers; it is made `position: relative` if it was static, and its other children stay) and returns a handle. The guide starts closed. Options:
  - `triggerHost`: an element; the "How to Read" button of the source is drawn into it and opens and closes the guide.
  - `trigger`: instead, a button of your own. It gets `aria-haspopup`, `aria-controls` and `aria-expanded`, and a click toggles the guide.
  - `open: true`: open at once.
  - `closeOnOverlay: true`: a click on the dimmed area beside the panel closes the guide (panel variant only; the card has no dimmed area).
  - `onToggle(isOpen)`: called after every opening and closing.
  - `labels`: `{ close, contents, trigger }` to replace the three accessible names (see [Hard-wired copy](#hard-wired-copy)). A missing or `null` entry keeps the default; anything else must be a non-empty string (`TypeError: labels.close must be a non-empty string`).
  - `idPrefix`: stem of the ids; must start with a letter and hold only letters, digits, `-` and `_` (at most 64 characters).

  The handle has `open()`, `close()`, `toggle()`, `update(nextInput)` (a complete input; the guide keeps its open or closed state), `destroy()`, and the read-only `isOpen`, `element` and `trigger`. `isOpen` is the state (`open` is the method that opens the guide); `onToggle` reports each change. Call `destroy()` when you remove the host: one listener lives on `document`. Throws `TypeError: host must be a DOM element`.
- **`renderTutorialGuide(input, { idPrefix, labels, open })`** returns the layer as a string, hidden unless `open: true`.
- **`renderHowToReadButton({ id, controls, expanded, label })`** returns the trigger button alone, for a page rendered on the server.
- **`computeTutorialModel(input)`** returns the normalised guide: `key` (`custom` for your own), `custom`, `variant`, `badge`, `title`, `subtitle`, `items` or `sections`, `note`, `tip`, and for the source guides `page`, `measure`, `path`, `report`, `close` and `referenceSize` (the geometry of the source report).
- `TUTORIAL_GUIDES`, `GUIDE_KEYS`, `GUIDE_ICONS`, `CARD_PALETTE`, `BUTTON_ART`, `DEFAULT_LABELS`, `PANEL_WIDTH` and `SOURCE` are frozen tables.

## Input

Schema: [`input.schema.json`](./input.schema.json) (JSON Schema 2020-12). The input is a string (a key of the table below), `{ guide: key }`, or a guide of your own. The table is generated from the schema.

<!-- usage:begin input input.schema.json -->
| Field | Type | Required | Default | Meaning, units, formatting, behaviour when missing |
|---|---|---|---|---|
| `guide` | "overview" \| "production" \| "trade" \| "tabular" | no | – | Key of a source guide (the same as passing the key as a string). When this member is present every other member is ignored. overview, production and trade are side panels, tabular is a card. |
| `variant` | "panel" \| "card" \| null | no | `"panel"` | panel: a 340 px side panel on the right of the host with a list of items, each an icon, a title, a description and an optional tip. card: a card that fills the host, with titled sections of short marked items, rich text and a tip box at the bottom. |
| `badge` | string \| null | no | `"HOW TO READ"` | Small upper-case label above the title. An empty string throws; leave it out for the default. Limits: not blank. |
| `title` | string | yes, for a guide of your own | – | Heading of the guide and accessible name of the dialog. Long titles wrap. Limits: not blank. |
| `subtitle` | string \| null | no | – | Line under the title; in a panel it is also the dialog's description. Left out: no line. An empty string throws. Limits: not blank. |
| `items` | array of object | yes, in a panel | – | Panel only: the explained visuals, top to bottom. The list scrolls inside the panel when it is taller than the host. Ignored in a card. Limits: at least 1 items. |
| `items[].icon` | "info" \| "book" \| "plusSquare" \| "layers" \| "arrowLeft" \| "trend" \| "pulse" \| "donut" \| "pin" \| "podium" \| "field" \| "bars" \| "tiles" \| "gauge" \| "columns" \| "sheet" \| "grid" \| "search" \| "chevron" \| "table" \| "alert" \| null | no | `"plusSquare"` | One of the 21 line icons of the source guides (the GUIDE_ICONS export). |
| `items[].title` | string | yes | – | Name of the visual. Limits: not blank. |
| `items[].description` | string | yes | – | What it shows. Plain text; long words break. Limits: not blank. |
| `items[].tip` | string \| null | no | – | Optional hint in italic accent colour under the description. An empty string throws. Limits: not blank. |
| `note` | string \| null | no | – | Panel only: closing note under the items. Ignored in a card. Limits: not blank. |
| `sections` | array of object | yes, in a card | – | Card only: titled groups of items. The card body scrolls when it is taller than the host. Ignored in a panel. Limits: at least 1 items. |
| `sections[].icon` | "info" \| "book" \| "plusSquare" \| "layers" \| "arrowLeft" \| "trend" \| "pulse" \| "donut" \| "pin" \| "podium" \| "field" \| "bars" \| "tiles" \| "gauge" \| "columns" \| "sheet" \| "grid" \| "search" \| "chevron" \| "table" \| "alert" \| null | no | `"grid"` | Icon beside the section title. |
| `sections[].title` | string | yes | – | Section heading. Limits: not blank. |
| `sections[].items` | array of object \| object | yes | – | Rows of the section. A row is either a text row (description, optionally with mark and label) or a status legend (rag). Limits: at least 1 items. |
| `sections[].items[].rag` | array of object | yes | – | A status legend: coloured chips in a row. When rag is an array the other members of the row are ignored. Limits: at least 1 items. |
| `sections[].items[].rag[].tone` | "green" \| "amber" \| "red" | yes | – | Chip colour. |
| `sections[].items[].rag[].label` | string | yes | – | Chip label. Limits: not blank. |
| `sections[].items[].rag[].text` | string | yes | – | Explanation under the label. Type the bullet yourself if you want one (the source writes "● …"). Limits: not blank. |
| `sections[].items[].mark` | string | no | – | One or two characters in a small square in front of the row. mark and label go together: one without the other throws. Limits: not blank. |
| `sections[].items[].tone` | "warm" \| "accentStrong" \| "accentSoft" \| "green" \| null | no | `"warm"` | Colour of the mark square. Used only with mark and label. |
| `sections[].items[].label` | string | no | – | Bold label after the mark. Limits: not blank. |
| `sections[].items[].description` | string \| array of string \| any \| any \| any | yes | – | Text of the row: a string, or an array of strings and marked runs ({ pill }, { strong }, { text, tone }). |
| `sections[].items[].description[].pill` | string | no | – | A small rounded label inside the sentence, e.g. the name of a button. Limits: not blank. |
| `sections[].items[].description[].strong` | string | no | – | A bold run. Limits: not blank. |
| `sections[].items[].description[].text` | string | no | – | A coloured run; needs tone. Limits: not blank. |
| `sections[].items[].description[].tone` | "accent" \| "warm" \| "ink" \| "green" \| "red" \| null | no | – | Colour. For a pill: accent, warm (default) or ink. For a coloured run: accent, green or red, and it is required there. Any other combination throws. |
| `sections[].items[].description[].weight` | 500 \| 600 \| null | no | `500` | Font weight of a coloured run. Ignored for pill and strong. |
| `tip` | object \| null | no | – | Card only: tip box at the bottom of the card. Ignored in a panel. |
| `tip.icon` | string \| null | no | `"💡"` | A character in front of the tip, normally an emoji. Limits: not blank. |
| `tip.text` | string \| array of string \| any \| any \| any | yes | – | Tip text, in the same form as a row description. |
| `tip.text[].pill` | string | no | – | A small rounded label inside the sentence, e.g. the name of a button. Limits: not blank. |
| `tip.text[].strong` | string | no | – | A bold run. Limits: not blank. |
| `tip.text[].text` | string | no | – | A coloured run; needs tone. Limits: not blank. |
| `tip.text[].tone` | "accent" \| "warm" \| "ink" \| "green" \| "red" \| null | no | – | Colour. For a pill: accent, warm (default) or ink. For a coloured run: accent, green or red, and it is required there. Any other combination throws. |
| `tip.text[].weight` | 500 \| 600 \| null | no | `500` | Font weight of a coloured run. Ignored for pill and strong. |
<!-- usage:end input -->

The four source guides, read from the `TUTORIAL_GUIDES` export:

<!-- usage:begin listing guides -->
| Key | Variant | Source page | Title | Subtitle | Items or sections | Sections | Source measure |
|---|---|---|---|---|---|---|---|
| `overview` | panel | Overview | Overview Guide | Each visual on this page explained. | 7 | 0 | `dax/Page-1---Tutorial-Guide.dax` |
| `production` | panel | Production | Production Guide | Each visual on this page explained. | 7 | 0 | `dax/Page-2---Tutorial-Guide.dax` |
| `trade` | panel | Trade | Trade Guide | Each visual on this page explained. | 5 | 0 | `dax/Page-3---Tutorial-Guide.dax` |
| `tabular` | card | Tabular View | Tabular View Guide | Interactive data explorer for peach production and trade | 0 | 5 | `dax/Page-4---Tutorial-Guide.dax` |
<!-- usage:end listing -->

### What throws

<!-- usage:begin throws input.schema.json -->
| Input | Why | Error | Message |
|---|---|---|---|
| `the input` = `null` | input is neither a string nor an object | `TypeError` | `input must be a guide key or a guide object` |
| `the input` = `"welcome"` | a string that is not one of the four keys | `RangeError` | `guide must be one of overview, production, trade, tabular` |
| `the input` = `{"guide": "cover"}` | an unknown key in { guide } | `RangeError` | `guide must be one of overview, production, trade, tabular` |
| `guide` missing | an object with neither guide nor title | `TypeError` | `title must be a non-empty string` |
| `variant` = `"modal"` | unknown variant | `RangeError` | `variant must be "panel" or "card"` |
| `variant` missing | a card without variant is read as a panel, which needs items | `TypeError` | `items must be a non-empty array` |
| `title` missing | missing, empty, blank or not a string | `TypeError` | `title must be a non-empty string` |
| `title` = `"  "` | blank | `TypeError` | `title must be a non-empty string` |
| `subtitle` = `""` | empty string (leave the member out instead) | `TypeError` | `subtitle must be a non-empty string` |
| `badge` = `""` | empty string | `TypeError` | `badge must be a non-empty string` |
| `note` = `""` | empty string | `TypeError` | `note must be a non-empty string` |
| `items` missing | a panel without items | `TypeError` | `items must be a non-empty array` |
| `items` = `[]` | empty list | `TypeError` | `items must be a non-empty array` |
| `items[0].title` missing | missing or blank | `TypeError` | `items[0].title must be a non-empty string` |
| `items[0].description` missing | missing or blank | `TypeError` | `items[0].description must be a non-empty string` |
| `items[0].icon` = `"star"` | not one of the 21 icon names | `RangeError` | `items[0].icon must be one of info, book, plusSquare, layers, arrowLeft, trend, pulse, donut, pin, podium, field, bars, tiles, gauge, columns, sheet, grid, search, chevron, table, alert` |
| `items[0].tip` = `""` | empty string | `TypeError` | `items[0].tip must be a non-empty string` |
| `sections` missing | a card without sections | `TypeError` | `sections must be a non-empty array` |
| `sections[0].title` missing | missing or blank | `TypeError` | `sections[0].title must be a non-empty string` |
| `sections[0].items` missing | missing or empty | `TypeError` | `sections[0].items must be a non-empty array` |
| `sections[0].items[0].description` missing | a text row without description | `TypeError` | `sections[0].items[0].description must be a string or a non-empty array` |
| `sections[0].items[0].mark` missing | label without mark | `TypeError` | `sections[0].items[0].mark must be a non-empty string` |
| `sections[0].items[0].label` missing | mark without label | `TypeError` | `sections[0].items[0].label must be a non-empty string` |
| `sections[0].items[0].tone` = `"blue"` | unknown mark tone | `RangeError` | `sections[0].items[0].tone must be one of warm, accentStrong, accentSoft, green` |
| `sections[0].items[1].description` = `[{"em": "route"}]` | a run that is not a string, { pill }, { strong } or { text, tone } | `TypeError` | `sections[0].items[1].description[0] must be a string, {pill}, {strong} or {text, tone}` |
| `sections[0].items[1].description` = `[{"text": "late"}]` | a coloured run without tone | `RangeError` | `sections[0].items[1].description[0].tone must be one of accent, green, red` |
| `sections[0].items[1].description` = `[{"text": "late", "tone": "red", "weight": 700}]` | a weight other than 500 or 600 | `RangeError` | `sections[0].items[1].description[0].weight must be 500 or 600` |
| `sections[0].items[1].description` = `[{"pill": "Route", "tone": "green"}]` | a pill tone other than accent, warm, ink | `RangeError` | `sections[0].items[1].description[0].tone must be one of accent, warm, ink` |
| `sections[1].items[0].rag` = `[]` | empty legend | `TypeError` | `sections[1].items[0].rag must not be empty` |
| `sections[1].items[0].rag[0].tone` = `"blue"` | unknown chip colour | `RangeError` | `sections[1].items[0].rag[0].tone must be one of green, amber, red` |
| `sections[1].items[0].rag[0].label` missing | missing or blank | `TypeError` | `sections[1].items[0].rag[0].label must be a non-empty string` |
| `tip.text` missing | a tip without text | `TypeError` | `tip.text must be a string or a non-empty array` |
| `tip` = `"Group by vessel"` | a string instead of { text } | `TypeError` | `tip.text must be a string or a non-empty array` |
| `tip.icon` = `""` | empty string | `TypeError` | `tip.icon must be a non-empty string` |
<!-- usage:end throws -->

### What is accepted silently

<!-- usage:begin fallbacks input.schema.json -->
| Input | Result (no error) |
|---|---|
| `variant` missing | A panel (the default). |
| `variant` = `null` | A panel, as above. |
| `badge` missing | The badge reads HOW TO READ. |
| `badge` = `null` | null is the same as leaving it out. |
| `subtitle` missing | No line under the title; the dialog has no description. |
| `subtitle` = `null` | No line, as above. |
| `note` missing | No closing note. |
| `note` = `null` | No closing note, as above. |
| `items[0].icon` missing | The plus-in-a-square icon. |
| `items[0].icon` = `null` | The plus-in-a-square icon, as above. |
| `items[0].tip` missing | No tip box for that item. |
| `items[0].tip` = `null` | No tip box, as above. |
| `title` = `"<b>Fleet</b> & ports"` | Markup in any text is escaped, never interpreted. |
| `the input` = `{"guide": "trade", "title": "ignored"}` | With guide, the other members are ignored: the source Trade guide is shown. |
| `sections` = `[{"title": "x", "items": [{"description": "y"}]}]` | A panel ignores sections (the schema accepts the member). |
| `tip` missing | No tip box at the bottom of the card. |
| `tip` = `null` | No tip box at the bottom, as above. |
| `tip.icon` = `"!"` | The character replaces the light bulb. |
| `sections[0].icon` missing | The grid icon. |
| `sections[0].items[0].tone` missing | A warm (cream) mark square. |
| `subtitle` missing | No line under the card title. |
| `note` = `"A note"` | A card ignores note and items. |
<!-- usage:end fallbacks -->

Not validated: the number of items (the list scrolls), the length of any text.

## Hard-wired copy

In a guide of your own every sentence is yours. These strings are not:

<!-- usage:begin hard-wired -->
- `HOW TO READ (the badge, unless you pass badge)`
- `Close guide (accessible name of the close button; option labels.close)`
- `Guide contents (accessible name of the scrolling list; option labels.contents)`
- `How to read: Learn how to use this report (accessible name of the built-in trigger; option labels.trigger)`
- `HOW TO READ / Learn how to use this report (drawn inside the trigger art; not changed by labels)`
- `The four source guides: every title, subtitle, item, tip and note of TUTORIAL_GUIDES`
<!-- usage:end hard-wired -->

## Theming

Five properties are **declared on `.wpt` itself**: a value on `:root` or on the host is ignored (measured), so override them with a rule on `.wpt`. `--wpt-z` and `--wpt-trigger-width` are only read and can be set on any ancestor.

<!-- usage:begin css-vars -->
| Property | Default | Declared on | Effect |
|---|---|---|---|
| `--wpt-container-font` | `'Segoe UI', wf_segoe-ui_normal, helvetica, arial, sans-serif` | `.wpt` | Font stack of the layer itself (the source visual's container font). |
| `--wpt-sans` | `'Helvetica Neue', sans-serif` | `.wpt` | Body font of the panel variant (titles, descriptions, tips). |
| `--wpt-serif` | `Georgia, serif` | `.wpt` | Serif of the panel variant: the title and the item numbers. |
| `--wpt-card-serif` | `'Cormorant Garamond', Georgia, serif` | `.wpt` | Serif of the card variant's title: Cormorant Garamond from `../fonts/fonts.css`, else Georgia. |
| `--wpt-focus` | `#C96A3A` | `.wpt` | Focus outline colour of the close button and of a scrolling list. The trigger button sits outside `.wpt` and reads the same property from its own ancestors (fallback `#C96A3A`). |
| `--wpt-z` | `20` (`var()` fallback) | not declared: set it on the root element or any ancestor | Stacking order of the guide layer inside its host. |
| `--wpt-trigger-width` | `217.85px` (`var()` fallback) | not declared: set it on the root element or any ancestor | Width of the built-in "How to Read" button; its height follows from the art's proportion. |
<!-- usage:end css-vars -->

Colours are literals of the source (`#3D2F28` ink, `#C96A3A` accent, `#FAF6F0` warm background) and have no custom property; the card's colours are the `CARD_PALETTE` export. Matching token file: [`design-systems/peaches.css`](../design-systems/peaches.css); the guide does not read it.

## Sizing and responsive behaviour

- The layer covers its host (`position: absolute; inset: 0`). Give the host a height: in an auto-height host with little content the panel is cut to that height and its list scrolls.
- Panel: 340 px wide on the right edge, never wider than the host; the rest of the host is dimmed. In a 358 px host (a 390 px screen) it covers nearly the whole width.
- Card: fills the host (seen in the screenshot of the card example at 1440 px: the card is as wide and as tall as the host). The source draws it in a 979 × 550 px visual, so give the host about that size; in a lower host its body scrolls.
- Nothing scales: type is 10 to 24 px at every size.
- The built-in trigger is 217.85 px wide by default (`--wpt-trigger-width`) and keeps the proportion of its art.

## Interaction and accessibility

What you can rely on (after `mountTutorialGuide`):
- The guide is a `role="dialog"` with `aria-modal="true"`, named by its title; a panel is also described by its subtitle.
- Opening moves focus to the close button and makes the other children of the host `inert`; Tab stays inside the guide. Esc or the close button closes it and returns focus to the trigger (or to the element that had focus when `open()` was called).
- The trigger carries `aria-expanded` and `aria-controls`.
- A list that is taller than the guide scrolls and becomes focusable (`tabindex="0"`), so it can be scrolled with the keyboard.
- `prefers-reduced-motion: reduce` and `forced-colors: active` are styled.

Known gaps:
- Only the host's children are made inert. Content outside the host stays reachable; choose a host that covers what must be blocked.
- The trigger's and the close button's art are images of text and shapes; their names are attributes.
- Not run: screen readers, Firefox, Safari, a real Windows contrast theme.

## Server-side and string rendering

`renderTutorialGuide`, `renderHowToReadButton` and `computeTutorialModel` need no DOM. A guide rendered into the host on the server is taken over by `mountTutorialGuide`: it replaces a `.wpt` child it finds there. Every text of the input is escaped; an unsafe `idPrefix` is refused.

## Limits and deviations worth knowing

- With `guide` or a key, the text is the source's and speaks about the peach report.
- The icons are the 21 of the source guides; you cannot pass your own.
- The members of the other variant are ignored without a word (`sections` in a panel, `items` and `note` in a card).
- Defects found while writing this file are listed in [`docs/handoff/usage-docs.md`](../../../docs/handoff/usage-docs.md).

## Links

[SOURCE.md](./SOURCE.md) · [demo.html](./demo.html) · [fixtures.mjs](./fixtures.mjs) · [guides.mjs](./guides.mjs) · [input.schema.json](./input.schema.json) · [usage-example.html](./usage-example.html) · [usage-example-card.html](./usage-example-card.html) · evidence: [`docs/evidence/usage-docs/report.json`](../../../docs/evidence/usage-docs/report.json) · tests: [`components/tests/usage-docs.test.mjs`](../../tests/usage-docs.test.mjs), [`components/tests/fidelity-misc-templates.test.mjs`](../../tests/fidelity-misc-templates.test.mjs)
